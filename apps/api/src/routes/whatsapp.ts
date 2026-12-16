// Webhook de Meta: aquí llegan los mensajes de los clientes y los estados de entrega.
import crypto from 'crypto';
import express, { Router } from 'express';
import { prisma } from '../db';
import { env } from '../env';
import { handleInbound, type Inbound } from '../lib/whatsapp/chat';

export const whatsappRouter = Router();

const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Verificación inicial que hace Meta al registrar la URL
whatsappRouter.get('/webhook', (req, res) => {
  const token = String(req.query['hub.verify_token'] ?? '');
  if (req.query['hub.mode'] !== 'subscribe' || !env.WHATSAPP_VERIFY_TOKEN || !same(token, env.WHATSAPP_VERIFY_TOKEN)) return res.sendStatus(403);
  res.type('text/plain').send(String(req.query['hub.challenge'] ?? ''));
});

// Procesa en orden los mensajes de cada persona
const queues = new Map<string, Promise<unknown>>();
function enqueue(key: string, job: () => Promise<unknown>) {
  const next = (queues.get(key) ?? Promise.resolve()).then(job).catch((e) => console.error('WhatsApp webhook', e));
  queues.set(key, next);
  next.finally(() => queues.get(key) === next && queues.delete(key));
}

const MEDIA: Record<string, string> = { image: 'Foto', audio: 'Audio', video: 'Video', document: 'Documento', sticker: 'Sticker', location: 'Ubicación' };

function toInbound(m: any, name?: string): Inbound | null {
  if (!m?.from || !m.id) return null;
  const base = { phone: String(m.from), name, externalId: String(m.id) };
  if (m.type === 'text') return { ...base, text: String(m.text?.body ?? '').slice(0, 2000) };
  if (m.type === 'interactive') {
    const pick = m.interactive?.list_reply ?? m.interactive?.button_reply;
    return pick ? { ...base, text: String(pick.id), display: String(pick.title) } : null;
  }
  if (m.type === 'button') return { ...base, text: String(m.button?.text ?? '') };
  if (MEDIA[m.type]) {
    const file = m[m.type] ?? {};
    const caption = file.caption ? ` ${String(file.caption).slice(0, 500)}` : '';
    // El id permite verlo después desde el panel
    const ref = file.id ? ` [media:${file.id}]` : '';
    return { ...base, text: '', display: `[${MEDIA[m.type]}]${caption}${ref}`, media: true };
  }
  return null; // reacciones y avisos del sistema no necesitan respuesta
}

async function applyStatus(s: any) {
  if (!s?.id || !s.status) return;
  const order = ['sent', 'delivered', 'read'];
  const current = await prisma.chatMessage.findUnique({ where: { externalId: String(s.id) } });
  // Los avisos pueden llegar desordenados: no retroceder de "leído" a "entregado"
  if (!current || (s.status !== 'failed' && order.indexOf(s.status) < order.indexOf(current.status ?? ''))) return;
  await prisma.chatMessage.update({
    where: { id: current.id },
    data: { status: String(s.status), error: s.errors?.[0]?.title ? String(s.errors[0].title).slice(0, 300) : null },
  });
}

whatsappRouter.post('/webhook', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  if (!env.WHATSAPP_APP_SECRET) return res.sendStatus(503);
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  // Solo se aceptan mensajes firmados por Meta
  const expected = 'sha256=' + crypto.createHmac('sha256', env.WHATSAPP_APP_SECRET).update(raw).digest('hex');
  if (!same(String(req.get('x-hub-signature-256') ?? ''), expected)) return res.sendStatus(401);

  let body: any;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.sendStatus(400);
  }
  // Meta espera respuesta rápida; el trabajo sigue después
  res.sendStatus(200);

  for (const change of (body.entry ?? []).flatMap((e: any) => e?.changes ?? [])) {
    const value = change?.value;
    if (!value || (env.WHATSAPP_PHONE_ID && value.metadata?.phone_number_id !== env.WHATSAPP_PHONE_ID)) continue;
    for (const m of value.messages ?? []) {
      const msg = toInbound(m, value.contacts?.find((c: any) => c.wa_id === m.from)?.profile?.name);
      if (msg) enqueue(msg.phone, () => handleInbound(msg));
    }
    for (const s of value.statuses ?? []) enqueue(`status:${s?.id}`, () => applyStatus(s));
  }
});
