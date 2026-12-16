// Rutas del cliente: ruleta de premios, devoluciones y rastreo de pedidos.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError } from '../http';
import { createReturn, customerEligibility, itemsOf, loadOrder, returnable, REASONS } from '../lib/returns';
import { spinWheel, wheelState } from '../lib/wheel';

export const extrasRouter = Router();

async function orderByPublicId(publicId: string) {
  const order = await loadOrder(prisma, { publicId });
  if (!order) throw new HttpError(404, 'Pedido no encontrado');
  return order;
}

// Rastrear un pedido con su número y el correo (útil si no tienes cuenta)
const lookupLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
extrasRouter.post(
  '/orders/lookup',
  lookupLimiter,
  asyncHandler(async (req, res) => {
    const { number, email } = z.object({ number: z.coerce.number().int().positive(), email: z.string().trim().toLowerCase().email() }).parse(req.body);
    const o = await prisma.order.findFirst({ where: { number, email }, select: { publicId: true } });
    if (!o) throw new HttpError(404, 'No encontramos un pedido con ese número y correo');
    res.json(o);
  }),
);

extrasRouter.get(
  '/orders/:publicId/wheel',
  asyncHandler(async (req, res) => {
    res.json(await wheelState(await orderByPublicId(String(req.params.publicId))));
  }),
);

extrasRouter.post(
  '/orders/:publicId/spin',
  asyncHandler(async (req, res) => {
    const order = await orderByPublicId(String(req.params.publicId));
    res.json(await spinWheel(order.id));
  }),
);

extrasRouter.get(
  '/orders/:publicId/returns',
  asyncHandler(async (req, res) => {
    const order = await orderByPublicId(String(req.params.publicId));
    res.json({
      ...(await customerEligibility(order)),
      items: returnable(order).map((i) => ({ id: i.id, name: i.name, size: i.size, color: i.color, unitPrice: i.unitPrice, qty: i.qty, available: i.available })),
      requests: order.returns.map((r) => ({
        number: r.number,
        status: r.status,
        resolution: r.resolution,
        amount: r.amount,
        couponCode: r.couponCode,
        createdAt: r.createdAt,
        items: itemsOf(r).map((i) => ({ name: i.name, qty: i.qty })),
      })),
    });
  }),
);

extrasRouter.post(
  '/orders/:publicId/returns',
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        items: z.array(z.object({ orderItemId: z.string(), qty: z.coerce.number().int().min(0).max(10) })).min(1),
        resolution: z.enum(['CREDIT', 'MONEY', 'EXCHANGE']),
        reason: z.string().refine((r) => REASONS.includes(r), 'Elige un motivo'),
        comment: z.string().trim().max(400).optional(),
        exchangeNote: z.string().trim().max(200).optional(),
      })
      .parse(req.body);
    const order = await orderByPublicId(String(req.params.publicId));
    const can = await customerEligibility(order);
    if (!can.eligible) throw new HttpError(400, can.reason ?? 'No aplica devolución');
    if (!can.resolutions.includes(data.resolution)) throw new HttpError(400, 'Esa opción no está disponible');
    const r = await createReturn(order.id, data);
    res.status(201).json({ number: r.number });
  }),
);
