// Panel: bandeja de conversaciones, respuestas del equipo y simulador del bot.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db';
import { env } from '../../env';
import { asyncHandler, HttpError } from '../../http';
import { audit } from '../../lib/audit';
import { getSetting } from '../../lib/settings';
import { ordersByPhone, orderStatusLabel } from '../../lib/whatsapp/bot';
import { conversationFor, deliver, handleInbound, windowOpen } from '../../lib/whatsapp/chat';
import { digits, fetchMedia, toWaPhone, waConfigured, waMissing } from '../../lib/whatsapp/client';
import { requirePermission } from '../../middleware/auth';

export const adminWhatsappRouter = Router();
const guard = requirePermission('support.manage');

const withMessages = (id: string) =>
  prisma.chatConversation.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { createdAt: 'desc' }, take: 100 } } });

async function detail(id: string) {
  const c = await withMessages(id);
  const orders = await ordersByPhone(c.phone, 5);
  return {
    ...c,
    messages: c.messages.reverse(),
    windowOpen: c.simulated || windowOpen(c),
    orders: orders.map((o) => ({ id: o.id, number: o.number, total: o.total, name: o.name, status: orderStatusLabel(o) })),
  };
}

adminWhatsappRouter.get(
  '/whatsapp/status',
  guard,
  asyncHandler(async (_req, res) => {
    const cfg = await getSetting('whatsappBot');
    // Render publica su propia dirección, por si falta API_URL
    const base = env.API_URL.includes('localhost') ? (process.env.RENDER_EXTERNAL_URL ?? env.API_URL) : env.API_URL.replace(/\/$/, '');
    res.json({ configured: waConfigured(), missing: waMissing(), webhookUrl: `${base}/api/whatsapp/webhook`, botEnabled: cfg.enabled, notify: cfg.notify });
  }),
);

adminWhatsappRouter.get(
  '/whatsapp/conversations',
  guard,
  asyncHandler(async (req, res) => {
    const status = z.enum(['BOT', 'HUMAN', 'CLOSED']).optional().parse(req.query.status || undefined);
    const [items, groups] = await Promise.all([
      prisma.chatConversation.findMany({
        where: { simulated: false, status },
        orderBy: { lastMessageAt: 'desc' },
        take: 100,
        include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
      }),
      prisma.chatConversation.groupBy({ by: ['status'], where: { simulated: false }, _count: true }),
    ]);
    res.json({
      items: items.map(({ messages, ...c }) => ({ ...c, preview: messages[0]?.body ?? '' })),
      counts: Object.fromEntries(groups.map((g) => [g.status, g._count])),
    });
  }),
);

adminWhatsappRouter.get(
  '/whatsapp/conversations/:id',
  guard,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const found = await prisma.chatConversation.updateMany({ where: { id }, data: { unread: 0 } });
    if (!found.count) throw new HttpError(404, 'Conversación no encontrada');
    res.json(await detail(id));
  }),
);

adminWhatsappRouter.post(
  '/whatsapp/conversations/:id/messages',
  guard,
  asyncHandler(async (req, res) => {
    const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const conv = await prisma.chatConversation.findUnique({ where: { id: String(req.params.id) } });
    if (!conv) throw new HttpError(404, 'Conversación no encontrada');
    if (!conv.simulated && !windowOpen(conv)) throw new HttpError(400, 'WhatsApp solo permite escribir libre durante las 24 h siguientes a un mensaje del cliente.');
    // Al responder una persona, el bot se calla en este chat
    const human = await prisma.chatConversation.update({ where: { id: conv.id }, data: { status: 'HUMAN', step: null } });
    await deliver(human, { text }, { author: 'AGENT' });
    await audit(req, 'responder', 'conversación de WhatsApp', conv.id);
    res.json(await detail(conv.id));
  }),
);

adminWhatsappRouter.patch(
  '/whatsapp/conversations/:id',
  guard,
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(['BOT', 'HUMAN', 'CLOSED']) }).parse(req.body);
    const id = String(req.params.id);
    const done = await prisma.chatConversation.updateMany({ where: { id }, data: { status, step: null, misses: 0 } });
    if (!done.count) throw new HttpError(404, 'Conversación no encontrada');
    res.json(await detail(id));
  }),
);

// Foto, audio o documento que envió el cliente
adminWhatsappRouter.get(
  '/whatsapp/media/:mediaId',
  guard,
  asyncHandler(async (req, res) => {
    const mediaId = z.string().regex(/^\d{5,40}$/).parse(req.params.mediaId);
    const file = waConfigured() ? await fetchMedia(mediaId) : null;
    if (!file) throw new HttpError(404, 'El archivo ya no está disponible en WhatsApp');
    // Solo se abren en el navegador los formatos que no pueden ejecutar código
    const inline = /^(image\/(jpeg|png|webp)|audio\/|video\/mp4|application\/pdf)/.test(file.mime);
    res.setHeader('Content-Type', inline ? file.mime : 'application/octet-stream');
    res.setHeader('Content-Disposition', inline ? 'inline' : 'attachment');
    res.send(file.data);
  }),
);

// ───────────── Simulador ─────────────

const phoneSchema = z.string().transform(toWaPhone).refine((p) => p.length >= 10 && p.length <= 15, 'Escribe un celular válido');

adminWhatsappRouter.post(
  '/whatsapp/simulate',
  guard,
  asyncHandler(async (req, res) => {
    const d = z.object({ phone: phoneSchema, text: z.string().trim().min(1).max(1000), display: z.string().max(100).optional() }).parse(req.body);
    const conv = await handleInbound({ phone: d.phone, text: d.text, display: d.display, simulated: true });
    res.json(await detail(conv.id));
  }),
);

// Borra la conversación de prueba de ese número
adminWhatsappRouter.delete(
  '/whatsapp/simulate/:phone',
  guard,
  asyncHandler(async (req, res) => {
    const phone = toWaPhone(digits(String(req.params.phone)));
    await prisma.chatConversation.deleteMany({ where: { phone, simulated: true } });
    await conversationFor(phone, true);
    res.json({ ok: true });
  }),
);
