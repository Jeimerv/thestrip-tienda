/**
 * Ruleta de premios: un giro por pedido pagado que supere la compra mínima.
 * El premio lo decide SIEMPRE el servidor (el navegador solo anima el resultado).
 */
import crypto from 'crypto';
import type { Order, WheelPrize, WheelSpin } from '@prisma/client';
import { prisma, type Db } from '../db';
import { HttpError } from '../http';
import { getSetting } from './settings';

type OrderForWheel = Pick<Order, 'id' | 'status' | 'paymentStatus' | 'subtotal' | 'discount' | 'email'>;

/** Valor de la mercancía (sin domicilio) que cuenta para la ruleta. */
export const goodsValue = (o: Pick<Order, 'subtotal' | 'discount'>) => o.subtotal - o.discount;

const available = (p: WheelPrize) => p.active && p.weight > 0 && (p.maxWins == null || p.wins < p.maxWins);

async function activePrizes(db: Db) {
  const all = await db.wheelPrize.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
  return all.filter(available);
}

const publicPrize = (p: WheelPrize) => ({ id: p.id, label: p.label, type: p.type });

async function describeSpin(spin: WheelSpin) {
  const coupon = spin.couponCode ? await prisma.coupon.findUnique({ where: { code: spin.couponCode } }) : null;
  return {
    label: spin.label,
    type: spin.type,
    couponCode: spin.couponCode,
    redeemed: spin.redeemed,
    expiresAt: coupon?.endsAt ?? null,
    minSubtotal: coupon?.minSubtotal ?? 0,
    active: coupon ? coupon.active && coupon.usedCount === 0 : true,
    createdAt: spin.createdAt,
  };
}

/** Por qué no puede girar (o null si puede). */
function blockReason(o: OrderForWheel, minPurchase: number): string | null {
  if (o.status === 'CANCELLED' || o.status === 'REFUNDED') return 'Este pedido fue cancelado o reembolsado';
  if (goodsValue(o) < minPurchase) return `La ruleta aplica para compras desde $${minPurchase.toLocaleString('es-CO')}`;
  if (o.paymentStatus !== 'APPROVED') return 'Tu giro se activa cuando confirmemos el pago';
  return null;
}

export async function wheelState(order: OrderForWheel) {
  const cfg = await getSetting('wheel');
  const spin = await prisma.wheelSpin.findUnique({ where: { orderId: order.id } });
  if (spin) return { show: true, title: cfg.title, subtitle: cfg.subtitle, eligible: false, spin: await describeSpin(spin), prizes: [] };
  const prizes = cfg.enabled ? await activePrizes(prisma) : [];
  // Solo se muestra si la compra alcanza el mínimo y la ruleta está encendida
  const show = cfg.enabled && prizes.length > 1 && goodsValue(order) >= cfg.minPurchase && !['CANCELLED', 'REFUNDED'].includes(order.status);
  const reason = blockReason(order, cfg.minPurchase);
  return { show, title: cfg.title, subtitle: cfg.subtitle, eligible: show && !reason, reason, spin: null, prizes: prizes.map(publicPrize) };
}

function pick(prizes: WheelPrize[]) {
  const total = prizes.reduce((s, p) => s + p.weight, 0);
  let n = crypto.randomInt(total);
  for (const p of prizes) {
    n -= p.weight;
    if (n < 0) return p;
  }
  return prizes[prizes.length - 1];
}

export async function spinWheel(orderId: string) {
  const cfg = await getSetting('wheel');
  if (!cfg.enabled) throw new HttpError(400, 'La ruleta no está activa en este momento');

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const reason = blockReason(order, cfg.minPurchase);
    if (reason) throw new HttpError(400, reason);
    if (await tx.wheelSpin.findUnique({ where: { orderId } })) throw new HttpError(409, 'Este pedido ya usó su giro');

    const prizes = await activePrizes(tx);
    if (!prizes.length) throw new HttpError(400, 'No hay premios disponibles');
    const prize = pick(prizes);

    // Reserva el premio de forma atómica (respeta el cupo máximo)
    const claimed = await tx.wheelPrize.updateMany({
      where: { id: prize.id, ...(prize.maxWins != null ? { wins: { lt: prize.maxWins } } : {}) },
      data: { wins: { increment: 1 } },
    });
    if (claimed.count === 0) throw new HttpError(409, 'Ese premio se acaba de agotar, gira de nuevo');

    let couponCode: string | null = null;
    if (prize.type === 'PERCENT' || prize.type === 'FIXED' || prize.type === 'FREE_SHIPPING') {
      couponCode = 'RULETA-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      await tx.coupon.create({
        data: {
          code: couponCode,
          description: `Premio de la ruleta (${prize.label})`,
          type: prize.type,
          value: prize.value,
          minSubtotal: prize.minSubtotal,
          maxUses: 1,
          email: order.email,
          endsAt: new Date(Date.now() + cfg.validDays * 86400000),
        },
      });
    }
    // La restricción única por pedido impide dos giros aunque lleguen a la vez
    const spin = await tx.wheelSpin.create({ data: { orderId, prizeId: prize.id, label: prize.label, type: prize.type, couponCode } });
    return { prizes: prizes.map(publicPrize), winnerId: prize.id, spin };
  });

  return { prizes: result.prizes, winnerId: result.winnerId, spin: await describeSpin(result.spin) };
}

/** Si el pedido se cancela o se devuelve y ya no alcanza el mínimo, se anula el cupón no usado. */
export async function revokeWheelCoupon(db: Db, orderId: string, remainingGoods = 0) {
  const spin = await db.wheelSpin.findUnique({ where: { orderId } });
  if (!spin?.couponCode) return;
  const cfg = await getSetting('wheel');
  if (remainingGoods >= cfg.minPurchase) return;
  await db.coupon.updateMany({ where: { code: spin.couponCode, usedCount: 0 }, data: { active: false } });
}
