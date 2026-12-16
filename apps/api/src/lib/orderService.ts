import type { PaymentMethod, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../db';
import { primaryWebUrl } from '../env';
import { releaseOrderStock } from './inventory';
import { emailLayout, escapeHtml, sendMail } from './mailer';
import { revokeWheelCoupon, wheelState } from './wheel';
import { notifyOrder } from './whatsapp/notify';

export const money = (n: number) => '$' + n.toLocaleString('es-CO');

export async function cancelOrder(orderId: string, reason: string, userId?: string) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === 'CANCELLED') return;
    await releaseOrderStock(tx, orderId, userId);
    await revokeWheelCoupon(tx, orderId);
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: 'CANCELLED',
        paymentStatus: order.paymentStatus === 'APPROVED' ? order.paymentStatus : 'VOIDED',
        adminNotes: [order.adminNotes, `Cancelado: ${reason}`].filter(Boolean).join('\n'),
      },
    });
  });
}

/**
 * Aplica el resultado de un pago (webhook o confirmación). Es idempotente:
 * puede llamarse varias veces con el mismo resultado sin duplicar efectos.
 */
export async function applyPaymentResult(
  orderId: string,
  provider: PaymentMethod,
  status: PaymentStatus,
  info: { providerRef?: string; amount: number; raw?: Prisma.InputJsonValue },
) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    // No degradar un pago ya aprobado
    if (order.paymentStatus === 'APPROVED') return { order, changed: false };

    const already = info.providerRef
      ? await tx.payment.findFirst({ where: { orderId, providerRef: info.providerRef, status } })
      : null;
    if (!already) {
      await tx.payment.create({
        data: { orderId, provider, providerRef: info.providerRef, status, amount: info.amount, raw: info.raw },
      });
    }

    if (status === 'APPROVED') {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: { paymentStatus: 'APPROVED', status: order.status === 'PENDING' ? 'PAID' : order.status },
      });
      return { order: updated, changed: true };
    }
    const updated = await tx.order.update({ where: { id: orderId }, data: { paymentStatus: status } });
    return { order: updated, changed: false };
  });

  if (result.changed && status === 'APPROVED') await sendOrderEmail(orderId, 'paid');
  return result.order;
}

export async function sendOrderEmail(orderId: string, kind: 'created' | 'paid' | 'shipped') {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return;
  // Sin esperar: WhatsApp no debe demorar la compra
  void notifyOrder(orderId, kind);
  const link = `${primaryWebUrl}/pedido/${order.publicId}`;
  const items = order.items
    .map((i) => `<li>${escapeHtml(i.name)}${i.size ? ' · ' + escapeHtml(i.size) : ''} × ${i.qty} — ${money(i.unitPrice * i.qty)}</li>`)
    .join('');
  const titles = {
    created: `Recibimos tu pedido #${order.number}`,
    paid: `¡Pago confirmado! Pedido #${order.number}`,
    shipped: `Tu pedido #${order.number} va en camino`,
  };
  const extra =
    kind === 'shipped' && order.trackingNumber
      ? `<p>Transportadora: <b>${escapeHtml(order.carrier ?? '')}</b><br>Guía: <b>${escapeHtml(order.trackingNumber)}</b></p>`
      : '';
  // Invitación a girar la ruleta cuando el pago queda confirmado
  const wheel = kind === 'paid' ? await wheelState(order) : null;
  const spinInvite = wheel?.eligible ? '<p><b>¡Ganaste un giro en la ruleta!</b> Entra a tu pedido y prueba tu suerte.</p>' : '';
  await sendMail({
    to: order.email,
    subject: `${titles[kind]} · THE STRIP`,
    html: emailLayout({
      title: titles[kind],
      bodyHtml: `<p>Hola ${escapeHtml(order.name.split(' ')[0])},</p><ul>${items}</ul><p>Total: <b>${money(order.total)}</b></p>${extra}${spinInvite}`,
      ctaLabel: wheel?.eligible ? 'Girar la ruleta' : 'Ver mi pedido',
      ctaUrl: link,
    }),
  });
}
