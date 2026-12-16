// Panel: premios de la ruleta, giros entregados y devoluciones.
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db';
import { asyncHandler, HttpError } from '../../http';
import { audit } from '../../lib/audit';
import { applyReturnAction, createReturn, itemsOf, loadOrder, REASONS, returnable } from '../../lib/returns';
import { requirePermission } from '../../middleware/auth';
import { crudRoutes } from './crud';

export const adminExtrasRouter = Router();

// ───────────── Ruleta ─────────────

const prizeSchema = z
  .object({
    label: z.string().trim().min(1, 'Escribe el nombre del premio').max(24, 'Máximo 24 letras para que quepa en la ruleta'),
    type: z.enum(['PERCENT', 'FIXED', 'FREE_SHIPPING', 'GIFT', 'NONE']),
    value: z.coerce.number().int().min(0).default(0),
    weight: z.coerce.number().int().min(0).max(1000).default(10),
    minSubtotal: z.coerce.number().int().min(0).default(0),
    maxWins: z.coerce.number().int().min(1).nullish().transform((v) => v ?? null),
    position: z.coerce.number().int().default(0),
    active: z.boolean().default(true),
  })
  .refine((d) => d.type !== 'PERCENT' || (d.value >= 1 && d.value <= 100), { message: 'El porcentaje va de 1 a 100', path: ['value'] })
  .refine((d) => d.type !== 'FIXED' || d.value > 0, { message: 'Indica el valor del cupón', path: ['value'] });

crudRoutes(adminExtrasRouter, {
  path: '/wheel/prizes',
  perm: 'coupons.manage',
  entity: 'premio de ruleta',
  model: () => prisma.wheelPrize,
  create: prizeSchema,
  orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
});

adminExtrasRouter.get(
  '/wheel/spins',
  requirePermission('coupons.manage', 'orders.view'),
  asyncHandler(async (_req, res) => {
    const spins = await prisma.wheelSpin.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { order: { select: { id: true, number: true, name: true, email: true } } },
    });
    const codes = spins.map((s) => s.couponCode).filter((c): c is string => !!c);
    const coupons = await prisma.coupon.findMany({ where: { code: { in: codes } }, select: { code: true, usedCount: true, active: true } });
    res.json(spins.map((s) => ({ ...s, coupon: coupons.find((c) => c.code === s.couponCode) ?? null })));
  }),
);

adminExtrasRouter.patch(
  '/wheel/spins/:id',
  requirePermission('coupons.manage', 'orders.manage'),
  asyncHandler(async (req, res) => {
    const { redeemed } = z.object({ redeemed: z.boolean() }).parse(req.body);
    const s = await prisma.wheelSpin.update({ where: { id: String(req.params.id) }, data: { redeemed } });
    await audit(req, redeemed ? 'entregar premio' : 'revertir entrega', 'ruleta', s.id, { premio: s.label });
    res.json(s);
  }),
);

// ───────────── Devoluciones ─────────────

const orderSummary = { select: { id: true, number: true, publicId: true, name: true, email: true, phone: true, total: true, paymentMethod: true, paymentRef: true } };

adminExtrasRouter.get(
  '/returns',
  requirePermission('orders.view'),
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' && req.query.status ? (req.query.status as Prisma.ReturnRequestWhereInput['status']) : undefined;
    const [items, counts] = await Promise.all([
      prisma.returnRequest.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 100, include: { order: orderSummary } }),
      prisma.returnRequest.groupBy({ by: ['status'], _count: true }),
    ]);
    // Para los cambios: tallas/colores disponibles de cada producto devuelto
    const variantIds = items.flatMap((r) => (r.resolution === 'EXCHANGE' ? itemsOf(r).map((i) => i.variantId) : [])).filter((v): v is string => !!v);
    const own = await prisma.variant.findMany({
      where: { id: { in: variantIds } },
      select: { id: true, product: { select: { variants: { where: { active: true }, select: { id: true, size: true, color: true, stock: true } } } } },
    });
    const options = Object.fromEntries(own.map((v) => [v.id, v.product.variants]));
    res.json({ items, options, counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) });
  }),
);

// Datos de un pedido para registrar una devolución que llegó por WhatsApp o en la tienda
adminExtrasRouter.get(
  '/returns/order/:number',
  requirePermission('orders.manage'),
  asyncHandler(async (req, res) => {
    const number = z.coerce.number().int().parse(req.params.number);
    const order = await loadOrder(prisma, { number });
    if (!order) throw new HttpError(404, `No existe el pedido #${number}`);
    if (order.status === 'PENDING' || order.status === 'CANCELLED') throw new HttpError(400, 'Ese pedido no está pagado ni entregado');
    res.json({
      orderId: order.id,
      name: order.name,
      reasons: REASONS,
      items: returnable(order).map((i) => ({ id: i.id, name: i.name, size: i.size, color: i.color, unitPrice: i.unitPrice, available: i.available })),
    });
  }),
);

adminExtrasRouter.post(
  '/returns',
  requirePermission('orders.manage'),
  asyncHandler(async (req, res) => {
    const d = z
      .object({
        orderId: z.string(),
        items: z.array(z.object({ orderItemId: z.string(), qty: z.coerce.number().int().min(0) })).min(1),
        resolution: z.enum(['CREDIT', 'MONEY', 'EXCHANGE']),
        reason: z.string().min(1),
        comment: z.string().optional(),
      })
      .parse(req.body);
    const r = await createReturn(d.orderId, d);
    await audit(req, 'crear', 'devolución', r.id, { number: r.number });
    res.status(201).json(r);
  }),
);

adminExtrasRouter.patch(
  '/returns/:id',
  requirePermission('orders.manage'),
  asyncHandler(async (req, res) => {
    const d = z
      .object({
        action: z.enum(['approve', 'reject', 'receive', 'resolve']),
        restock: z.boolean().optional(),
        refundReference: z.string().max(200).optional(),
        adminNotes: z.string().max(500).optional(),
        replacements: z.array(z.object({ orderItemId: z.string(), variantId: z.string() })).optional(),
      })
      .parse(req.body);
    const r = await applyReturnAction(String(req.params.id), d, req.user!.id);
    await audit(req, `devolución: ${d.action}`, 'devolución', r.id, { number: r.number });
    res.json(r);
  }),
);
