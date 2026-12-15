import type { MovementReason } from '@prisma/client';
import type { Db } from '../db';
import { HttpError } from '../http';

/**
 * Cambia el stock de una variante y deja el movimiento registrado.
 * Los descuentos son atómicos: nunca deja el stock en negativo.
 */
export async function adjustStock(
  db: Db,
  variantId: string,
  delta: number,
  reason: MovementReason,
  opts: { note?: string; userId?: string; orderId?: string } = {},
) {
  if (delta === 0) throw new HttpError(400, 'El ajuste no puede ser 0');
  if (delta < 0) {
    const r = await db.variant.updateMany({
      where: { id: variantId, stock: { gte: -delta } },
      data: { stock: { decrement: -delta } },
    });
    if (r.count === 0) throw new HttpError(409, 'Stock insuficiente');
  } else {
    await db.variant.update({ where: { id: variantId }, data: { stock: { increment: delta } } });
  }
  const v = await db.variant.findUniqueOrThrow({ where: { id: variantId }, select: { stock: true } });
  await db.inventoryMovement.create({
    data: {
      variantId,
      delta,
      stockAfter: v.stock,
      reason,
      note: opts.note,
      userId: opts.userId,
      orderId: opts.orderId,
    },
  });
  return v.stock;
}

/** Devuelve el stock reservado por un pedido (una sola vez) y libera el uso del cupón. */
export async function releaseOrderStock(db: Db, orderId: string, userId?: string) {
  const claim = await db.order.updateMany({ where: { id: orderId, stockReleased: false }, data: { stockReleased: true } });
  if (claim.count === 0) return;
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  for (const item of order.items) {
    if (item.variantId) {
      await adjustStock(db, item.variantId, item.qty, 'CANCELLATION', {
        orderId,
        userId,
        note: `Pedido #${order.number} cancelado`,
      });
    }
  }
  if (order.couponCode) {
    await db.coupon.updateMany({ where: { code: order.couponCode, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  }
}
