import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db';
import { env, primaryWebUrl } from '../../env';
import { asyncHandler, HttpError, slugify } from '../../http';
import { audit } from '../../lib/audit';
import { emailLayout, escapeHtml, sendMail } from '../../lib/mailer';
import { requirePermission } from '../../middleware/auth';
import { crudRoutes } from './crud';
import { uniqueSlug } from './catalog';

export const adminMarketingRouter = Router();

const nullableStr = z.string().trim().nullish().transform((v) => (v ? v : null));
const dateOrNull = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((v) => (v ? new Date(v) : null))
  .refine((d) => d === null || !isNaN(d.getTime()), { message: 'Fecha inválida' });
const intNullable = z.coerce.number().int().min(0).nullish().transform((v) => v ?? null);

// ───────────── Cupones ─────────────

const couponSchema = z
  .object({
    code: z.string().trim().min(3).max(40).transform((v) => v.toUpperCase().replace(/\s+/g, '')),
    description: nullableStr,
    type: z.enum(['PERCENT', 'FIXED', 'FREE_SHIPPING']),
    value: z.coerce.number().int().min(0).default(0),
    minSubtotal: z.coerce.number().int().min(0).default(0),
    maxUses: intNullable,
    email: nullableStr,
    startsAt: dateOrNull,
    endsAt: dateOrNull,
    active: z.boolean().default(true),
  })
  .refine((d) => d.type !== 'PERCENT' || (d.value >= 1 && d.value <= 100), { message: 'El porcentaje debe estar entre 1 y 100', path: ['value'] })
  .refine((d) => d.type !== 'FIXED' || d.value > 0, { message: 'Indica el valor del descuento', path: ['value'] });

crudRoutes(adminMarketingRouter, {
  path: '/coupons',
  perm: 'coupons.manage',
  entity: 'cupón',
  model: () => prisma.coupon,
  create: couponSchema,
  orderBy: { createdAt: 'desc' },
});

// ───────────── Promociones automáticas ─────────────

const promotionSchema = z
  .object({
    name: z.string().trim().min(2),
    scope: z.enum(['ALL', 'CATEGORY', 'COLLECTION']),
    targetId: nullableStr,
    percentOff: z.coerce.number().int().min(1).max(95),
    startsAt: dateOrNull,
    endsAt: dateOrNull,
    active: z.boolean().default(true),
  })
  .refine((d) => d.scope === 'ALL' || !!d.targetId, { message: 'Elige la categoría o colección', path: ['targetId'] })
  .transform((d) => ({ ...d, targetId: d.scope === 'ALL' ? null : d.targetId }));

crudRoutes(adminMarketingRouter, {
  path: '/promotions',
  perm: 'promotions.manage',
  entity: 'promoción',
  model: () => prisma.promotion,
  create: promotionSchema,
  orderBy: { name: 'asc' },
});

// ───────────── Banners ─────────────

const bannerSchema = z.object({
  title: z.string().trim().min(1),
  subtitle: nullableStr,
  image: nullableStr,
  ctaLabel: nullableStr,
  ctaUrl: nullableStr,
  placement: z.enum(['HERO', 'STRIP', 'PROMO']).default('HERO'),
  position: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
});

crudRoutes(adminMarketingRouter, {
  path: '/banners',
  perm: 'banners.manage',
  entity: 'banner',
  model: () => prisma.banner,
  create: bannerSchema,
  orderBy: [{ placement: 'asc' }, { position: 'asc' }],
});

// ───────────── Suscriptores ─────────────

const subsGuard = requirePermission('subscribers.manage');

adminMarketingRouter.get(
  '/subscribers',
  subsGuard,
  asyncHandler(async (req, res) => {
    const { q, page } = z.object({ q: z.string().optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    const where = q ? { email: { contains: q, mode: 'insensitive' as const } } : {};
    const [total, items, active] = await Promise.all([
      prisma.subscriber.count({ where }),
      prisma.subscriber.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 30, take: 30 }),
      prisma.subscriber.count({ where: { subscribed: true } }),
    ]);
    res.json({ items, total, active, pages: Math.max(1, Math.ceil(total / 30)) });
  }),
);

adminMarketingRouter.get(
  '/subscribers/export',
  subsGuard,
  asyncHandler(async (_req, res) => {
    const rows = await prisma.subscriber.findMany({ where: { subscribed: true }, orderBy: { createdAt: 'desc' } });
    const csv = ['email,nombre,cupon,fecha', ...rows.map((r) => [r.email, r.name ?? '', r.couponCode ?? '', r.createdAt.toISOString()].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="suscriptores.csv"');
    res.send('﻿' + csv);
  }),
);

adminMarketingRouter.delete(
  '/subscribers/:id',
  subsGuard,
  asyncHandler(async (req, res) => {
    const s = await prisma.subscriber.delete({ where: { id: String(req.params.id) } });
    await audit(req, 'eliminar', 'suscriptor', s.id, { email: s.email });
    res.json({ ok: true });
  }),
);

// ───────────── Campañas ─────────────

const campaignSchema = z.object({
  name: z.string().trim().min(2),
  slug: z.string().trim().optional(),
  kind: z.enum(['WEB', 'EMAIL']).default('WEB'),
  title: z.string().trim().min(2),
  subject: nullableStr,
  body: z.string().default(''),
  image: nullableStr,
  ctaLabel: nullableStr,
  ctaUrl: nullableStr,
  couponCode: nullableStr.transform((v) => (v ? v.toUpperCase() : null)),
  collectionId: nullableStr,
  startsAt: dateOrNull,
  endsAt: dateOrNull,
  active: z.boolean().default(true),
});

const campaignGuard = requirePermission('campaigns.manage');

adminMarketingRouter.get(
  '/campaigns',
  campaignGuard,
  asyncHandler(async (_req, res) => {
    res.json(await prisma.campaign.findMany({ orderBy: { createdAt: 'desc' }, include: { collection: { select: { id: true, name: true } } } }));
  }),
);

adminMarketingRouter.post(
  '/campaigns',
  campaignGuard,
  asyncHandler(async (req, res) => {
    const { slug, ...d } = campaignSchema.parse(req.body);
    const row = await prisma.campaign.create({ data: { ...d, slug: slug ? slugify(slug) : await uniqueSlug('campaign', d.name) } });
    await audit(req, 'crear', 'campaña', row.id, { name: row.name });
    res.status(201).json(row);
  }),
);

adminMarketingRouter.put(
  '/campaigns/:id',
  campaignGuard,
  asyncHandler(async (req, res) => {
    const { slug, ...d } = campaignSchema.parse(req.body);
    const row = await prisma.campaign.update({ where: { id: String(req.params.id) }, data: { ...d, slug: slug ? slugify(slug) : undefined } });
    await audit(req, 'editar', 'campaña', row.id, { name: row.name });
    res.json(row);
  }),
);

adminMarketingRouter.delete(
  '/campaigns/:id',
  campaignGuard,
  asyncHandler(async (req, res) => {
    const row = await prisma.campaign.delete({ where: { id: String(req.params.id) } });
    await audit(req, 'eliminar', 'campaña', row.id, { name: row.name });
    res.json({ ok: true });
  }),
);

function campaignHtml(c: { title: string; body: string; ctaLabel: string | null; ctaUrl: string | null; couponCode: string | null; image: string | null; slug: string }, unsubToken?: string) {
  const paragraphs = c.body
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  const img = c.image ? `<img src="${escapeHtml(c.image)}" alt="" style="width:100%;border-radius:14px;margin-bottom:16px">` : '';
  const coupon = c.couponCode
    ? `<p style="font-size:22px;font-weight:900;letter-spacing:.08em;background:#0b0b0c;color:#ffffff;padding:12px 16px;border-radius:12px;display:inline-block">${escapeHtml(c.couponCode)}</p>`
    : '';
  const url = c.ctaUrl ? (c.ctaUrl.startsWith('http') ? c.ctaUrl : `${primaryWebUrl}${c.ctaUrl}`) : `${primaryWebUrl}/campana/${c.slug}`;
  return emailLayout({
    title: c.title,
    bodyHtml: img + paragraphs + coupon,
    ctaLabel: c.ctaLabel ?? 'Ver más',
    ctaUrl: url,
    footer: unsubToken ? `<a href="${env.API_URL}/api/newsletter/unsubscribe?token=${unsubToken}">Cancelar suscripción</a>` : '',
  });
}

adminMarketingRouter.post(
  '/campaigns/:id/test',
  campaignGuard,
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const c = await prisma.campaign.findUnique({ where: { id: String(req.params.id) } });
    if (!c) throw new HttpError(404, 'Campaña no encontrada');
    const sent = await sendMail({ to: email, subject: `[PRUEBA] ${c.subject || c.title}`, html: campaignHtml(c) });
    res.json({ sent, note: sent ? undefined : 'No hay RESEND_API_KEY configurada: el correo solo se registró en la consola del servidor.' });
  }),
);

const sending = new Set<string>();

adminMarketingRouter.post(
  '/campaigns/:id/send',
  campaignGuard,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const c = await prisma.campaign.findUnique({ where: { id } });
    if (!c) throw new HttpError(404, 'Campaña no encontrada');
    if (c.kind !== 'EMAIL') throw new HttpError(400, 'Solo las campañas de tipo correo se pueden enviar');
    if (c.status === 'SENT' || sending.has(id)) throw new HttpError(400, 'Esta campaña ya fue enviada');
    if (!env.RESEND_API_KEY) throw new HttpError(400, 'Configura RESEND_API_KEY para enviar correos masivos');

    const total = await prisma.subscriber.count({ where: { subscribed: true } });
    if (!total) throw new HttpError(400, 'No hay suscriptores activos');
    sending.add(id);
    await prisma.campaign.update({ where: { id }, data: { status: 'SCHEDULED' } });
    await audit(req, 'enviar', 'campaña', id, { name: c.name, recipients: total });
    res.status(202).json({ queued: total });

    // Envío en segundo plano, a ritmo moderado para respetar los límites del proveedor
    void (async () => {
      let sent = 0;
      try {
        let cursor: string | undefined;
        for (;;) {
          const batch = await prisma.subscriber.findMany({ where: { subscribed: true }, orderBy: { id: 'asc' }, take: 50, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
          if (!batch.length) break;
          for (const s of batch) {
            if (await sendMail({ to: s.email, subject: c.subject || c.title, html: campaignHtml(c, s.unsubToken) })) sent++;
            await new Promise((r) => setTimeout(r, 600));
          }
          cursor = batch[batch.length - 1].id;
        }
      } catch (e) {
        console.error('campaign send error', e);
      } finally {
        sending.delete(id);
        await prisma.campaign.update({ where: { id }, data: { status: 'SENT', sentAt: new Date(), sentCount: sent } });
      }
    })();
  }),
);
