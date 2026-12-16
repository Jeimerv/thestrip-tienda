import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db';
import { asyncHandler, HttpError } from '../../http';
import { audit } from '../../lib/audit';
import { adjustStock, releaseOrderStock } from '../../lib/inventory';
import { cancelOrder, sendOrderEmail } from '../../lib/orderService';
import { notifyOrder } from '../../lib/whatsapp/notify';
import { requirePermission } from '../../middleware/auth';

export const adminSalesRouter = Router();

const SOLD: ('PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED')[] = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

// ───────────── Dashboard ─────────────

adminSalesRouter.get(
  '/dashboard',
  requirePermission('dashboard.view'),
  asyncHandler(async (req, res) => {
    const days = z.coerce.number().int().min(1).max(365).default(30).parse(req.query.days);
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));

    const [sold, pending, subscribers, recent, topItems, lowStock] = await Promise.all([
      prisma.order.findMany({ where: { createdAt: { gte: since }, status: { in: SOLD } }, select: { createdAt: true, total: true } }),
      prisma.order.count({ where: { status: { in: ['PENDING', 'PAID', 'PROCESSING'] } } }),
      prisma.subscriber.count({ where: { subscribed: true } }),
      prisma.order.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, number: true, name: true, total: true, status: true, paymentMethod: true, createdAt: true } }),
      prisma.orderItem.groupBy({
        by: ['name'],
        where: { order: { createdAt: { gte: since }, status: { in: SOLD } } },
        _sum: { qty: true, unitPrice: true },
        orderBy: { _sum: { qty: 'desc' } },
        take: 5,
      }),
      prisma.$queryRaw<{ id: string; sku: string; size: string | null; color: string | null; stock: number; lowStockAt: number; name: string }[]>(
        Prisma.sql`SELECT v.id, v.sku, v.size, v.color, v.stock, v."lowStockAt", p.name FROM "Variant" v JOIN "Product" p ON p.id = v."productId" WHERE v.active = true AND p.active = true AND v.stock <= v."lowStockAt" ORDER BY v.stock ASC LIMIT 10`,
      ),
    ]);

    const byDay = new Map<string, { total: number; orders: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      byDay.set(d.toISOString().slice(0, 10), { total: 0, orders: 0 });
    }
    for (const o of sold) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const row = byDay.get(key);
      if (row) {
        row.total += o.total;
        row.orders += 1;
      }
    }
    const revenue = sold.reduce((s, o) => s + o.total, 0);
    res.json({
      days,
      revenue,
      orders: sold.length,
      avgTicket: sold.length ? Math.round(revenue / sold.length) : 0,
      pendingOrders: pending,
      subscribers,
      series: [...byDay].map(([date, v]) => ({ date, ...v })),
      topProducts: topItems.map((t) => ({ name: t.name, qty: t._sum.qty ?? 0 })),
      lowStock,
      recentOrders: recent,
    });
  }),
);

// ───────────── Pedidos ─────────────

adminSalesRouter.get(
  '/orders',
  requirePermission('orders.view'),
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        status: z.string().optional(),
        paymentMethod: z.string().optional(),
        q: z.string().trim().optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);
    const num = q.q && /^#?\d+$/.test(q.q) ? parseInt(q.q.replace('#', ''), 10) : undefined;
    const where: Prisma.OrderWhereInput = {
      ...(q.status ? { status: q.status as any } : {}),
      ...(q.paymentMethod ? { paymentMethod: q.paymentMethod as any } : {}),
      ...(q.q
        ? { OR: [...(num ? [{ number: num }] : []), { email: { contains: q.q, mode: 'insensitive' } }, { name: { contains: q.q, mode: 'insensitive' } }] }
        : {}),
    };
    const [total, items] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { items: { select: { qty: true } } } }),
    ]);
    res.json({ items: items.map(({ items: its, ...o }) => ({ ...o, itemCount: its.reduce((s, i) => s + i.qty, 0) })), total, pages: Math.max(1, Math.ceil(total / q.pageSize)) });
  }),
);

adminSalesRouter.get(
  '/orders/:id',
  requirePermission('orders.view'),
  asyncHandler(async (req, res) => {
    const o = await prisma.order.findUnique({ where: { id: String(req.params.id) }, include: { items: true, payments: { orderBy: { createdAt: 'desc' } } } });
    if (!o) throw new HttpError(404, 'Pedido no encontrado');
    res.json(o);
  }),
);

const orderUpdate = z.object({
  status: z.enum(['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']).optional(),
  paymentStatus: z.enum(['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR']).optional(),
  trackingNumber: z.string().trim().nullish(),
  carrier: z.string().trim().nullish(),
  adminNotes: z.string().trim().nullish(),
  restock: z.boolean().optional(),
});

adminSalesRouter.patch(
  '/orders/:id',
  requirePermission('orders.manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const d = orderUpdate.parse(req.body);
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) throw new HttpError(404, 'Pedido no encontrado');

    if (d.status === 'CANCELLED' && order.status !== 'CANCELLED') {
      await cancelOrder(id, `por ${req.user!.name}`, req.user!.id);
    }

    const data: Prisma.OrderUpdateInput = {};
    if (d.trackingNumber !== undefined) data.trackingNumber = d.trackingNumber || null;
    if (d.carrier !== undefined) data.carrier = d.carrier || null;
    if (d.adminNotes !== undefined) data.adminNotes = d.adminNotes || null;
    if (d.paymentStatus) data.paymentStatus = d.paymentStatus;
    if (d.status === 'DELIVERED' && !order.deliveredAt) data.deliveredAt = new Date();

    if (d.status && d.status !== 'CANCELLED') {
      if (order.status === 'CANCELLED') throw new HttpError(400, 'Un pedido cancelado no se puede reactivar');
      data.status = d.status;
      // Contra entrega: se cobra al entregar. Transferencia: pasar a PAID confirma el pago.
      if (d.status === 'DELIVERED' && order.paymentMethod === 'COD') data.paymentStatus = 'APPROVED';
      if (['PAID', 'PROCESSING', 'SHIPPED'].includes(d.status) && order.paymentMethod === 'TRANSFER') data.paymentStatus = 'APPROVED';
      if (d.status === 'REFUNDED') data.paymentStatus = 'VOIDED';
    }

    if (Object.keys(data).length) await prisma.order.update({ where: { id }, data });

    if (d.status === 'REFUNDED' && d.restock) {
      await prisma.$transaction(async (tx) => {
        await releaseOrderStock(tx, id, req.user!.id);
      });
    }
    if (d.status === 'SHIPPED' && order.status !== 'SHIPPED') await sendOrderEmail(id, 'shipped');
    // Confirmación manual de una transferencia y entrega: aviso por WhatsApp
    if (data.paymentStatus === 'APPROVED' && order.paymentStatus !== 'APPROVED' && order.paymentMethod === 'TRANSFER') void notifyOrder(id, 'paid');
    if (d.status === 'DELIVERED' && order.status !== 'DELIVERED') void notifyOrder(id, 'delivered');

    await audit(req, 'actualizar pedido', 'pedido', id, { number: order.number, ...d } as Prisma.InputJsonValue);
    res.json(await prisma.order.findUnique({ where: { id }, include: { items: true, payments: { orderBy: { createdAt: 'desc' } } } }));
  }),
);

// ───────────── Inventario ─────────────

adminSalesRouter.get(
  '/inventory',
  requirePermission('inventory.manage'),
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        q: z.string().trim().optional(),
        low: z.enum(['1']).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(200).default(30),
      })
      .parse(req.query);

    const search = q.q ? Prisma.sql`AND (p.name ILIKE ${'%' + q.q + '%'} OR v.sku ILIKE ${'%' + q.q + '%'})` : Prisma.empty;
    const low = q.low ? Prisma.sql`AND v.stock <= v."lowStockAt"` : Prisma.empty;
    const offset = (q.page - 1) * q.pageSize;

    const [rows, count] = await Promise.all([
      prisma.$queryRaw<any[]>(Prisma.sql`SELECT v.id, v.sku, v.size, v.color, v.stock, v."lowStockAt", v.active, p.id AS "productId", p.name,
          (SELECT url FROM "ProductImage" i WHERE i."productId" = p.id ORDER BY i.position ASC LIMIT 1) AS image
        FROM "Variant" v JOIN "Product" p ON p.id = v."productId"
        WHERE 1=1 ${search} ${low}
        ORDER BY p.name ASC, v.size ASC, v.color ASC LIMIT ${q.pageSize} OFFSET ${offset}`),
      prisma.$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT COUNT(*)::bigint AS n FROM "Variant" v JOIN "Product" p ON p.id = v."productId" WHERE 1=1 ${search} ${low}`),
    ]);
    const total = Number(count[0]?.n ?? 0);
    res.json({ items: rows, total, pages: Math.max(1, Math.ceil(total / q.pageSize)) });
  }),
);

const adjustSchema = z
  .object({
    mode: z.enum(['add', 'set']),
    quantity: z.coerce.number().int(),
    reason: z.enum(['RESTOCK', 'ADJUSTMENT', 'RETURN', 'DAMAGED']).default('ADJUSTMENT'),
    note: z.string().trim().max(200).optional(),
  })
  .refine((d) => d.mode === 'add' || d.quantity >= 0, { message: 'La cantidad no puede ser negativa' });

adminSalesRouter.post(
  '/inventory/:variantId/adjust',
  requirePermission('inventory.manage'),
  asyncHandler(async (req, res) => {
    const variantId = String(req.params.variantId);
    const d = adjustSchema.parse(req.body);
    const stock = await prisma.$transaction(async (tx) => {
      const v = await tx.variant.findUnique({ where: { id: variantId }, select: { stock: true } });
      if (!v) throw new HttpError(404, 'Variante no encontrada');
      const delta = d.mode === 'add' ? d.quantity : d.quantity - v.stock;
      if (delta === 0) return v.stock;
      return adjustStock(tx, variantId, delta, d.reason, { note: d.note, userId: req.user!.id });
    });
    await audit(req, 'ajustar stock', 'variante', variantId, { ...d, stock });
    res.json({ stock });
  }),
);

adminSalesRouter.get(
  '/inventory/movements',
  requirePermission('inventory.manage'),
  asyncHandler(async (req, res) => {
    const variantId = typeof req.query.variantId === 'string' ? req.query.variantId : undefined;
    const rows = await prisma.inventoryMovement.findMany({
      where: variantId ? { variantId } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { variant: { select: { sku: true, size: true, color: true, product: { select: { name: true } } } } },
    });
    res.json(rows);
  }),
);
