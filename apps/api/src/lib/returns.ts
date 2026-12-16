/**
 * Devoluciones, cambios y reembolsos.
 * Flujo: SOLICITADA → APROBADA → RECIBIDA → RESUELTA (o RECHAZADA).
 * El panel puede saltarse pasos para resolver en un clic cuando no hace falta.
 */
import crypto from 'crypto';
import { Prisma, type Order, type OrderItem, type ReturnRequest, type ReturnResolution } from '@prisma/client';
import { prisma, type Db } from '../db';
import { primaryWebUrl } from '../env';
import { HttpError } from '../http';
import { adjustStock } from './inventory';
import { notifyReturn } from './whatsapp/notify';
import { emailLayout, escapeHtml, sendMail } from './mailer';
import { getSetting } from './settings';
import { goodsValue, revokeWheelCoupon } from './wheel';

export interface ReturnItem {
  orderItemId: string;
  variantId: string | null;
  name: string;
  size: string | null;
  color: string | null;
  qty: number;
  unitPrice: number;
}

export const REASONS = ['No me quedó la talla', 'Quiero otro color', 'Llegó con defecto', 'Me enviaron otro producto', 'No era lo que esperaba', 'Otro'];

const money = (n: number) => '$' + n.toLocaleString('es-CO');
export const itemsOf = (r: Pick<ReturnRequest, 'items'>) => r.items as unknown as ReturnItem[];

type OrderWithItems = Order & { items: OrderItem[]; returns: ReturnRequest[] };

export const loadOrder = (db: Db, where: Prisma.OrderWhereUniqueInput) =>
  db.order.findUnique({ where, include: { items: true, returns: { orderBy: { createdAt: 'desc' } } } });

/** Unidades de cada línea que todavía se pueden devolver. */
export function returnable(order: OrderWithItems) {
  const used = new Map<string, number>();
  for (const r of order.returns) {
    if (r.status === 'REJECTED') continue;
    for (const i of itemsOf(r)) used.set(i.orderItemId, (used.get(i.orderItemId) ?? 0) + i.qty);
  }
  return order.items.map((i) => ({ ...i, available: Math.max(0, i.qty - (used.get(i.id) ?? 0)) }));
}

/** Valor a devolver: precio pagado, repartiendo el descuento del cupón entre las prendas. */
export function refundValue(order: Pick<Order, 'subtotal' | 'discount'>, items: { unitPrice: number; qty: number }[]) {
  const gross = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  if (!order.subtotal) return 0;
  return Math.round((gross * goodsValue(order)) / order.subtotal);
}

export async function customerEligibility(order: OrderWithItems) {
  const cfg = await getSetting('returns');
  const base = {
    windowDays: cfg.windowDays,
    policy: cfg.policy,
    reasons: REASONS,
    resolutions: [cfg.allowExchange && 'EXCHANGE', cfg.allowCredit && 'CREDIT', cfg.allowMoney && 'MONEY'].filter(Boolean) as ReturnResolution[],
  };
  const no = (reason: string) => ({ ...base, eligible: false, reason });
  if (!cfg.enabled) return no('Las devoluciones en línea no están activas. Escríbenos por WhatsApp.');
  if (order.status !== 'DELIVERED') return no('Podrás solicitarla cuando tu pedido esté entregado.');
  const delivered = order.deliveredAt ?? order.updatedAt;
  if (Date.now() - delivered.getTime() > cfg.windowDays * 86400000) return no(`El plazo de ${cfg.windowDays} días ya terminó.`);
  if (!returnable(order).some((i) => i.available > 0)) return no('Ya solicitaste la devolución de todos los productos.');
  return { ...base, eligible: true, reason: null };
}

export async function createReturn(
  orderId: string,
  input: { items: { orderItemId: string; qty: number }[]; resolution: ReturnResolution; reason: string; comment?: string; exchangeNote?: string },
) {
  const created = await prisma.$transaction(
    async (tx) => {
      const order = await loadOrder(tx, { id: orderId });
      if (!order) throw new HttpError(404, 'Pedido no encontrado');
      const lines = returnable(order);
      const items: ReturnItem[] = input.items
        .filter((i) => i.qty > 0)
        .map((i) => {
          const line = lines.find((l) => l.id === i.orderItemId);
          if (!line) throw new HttpError(400, 'Ese producto no pertenece al pedido');
          if (i.qty > line.available) throw new HttpError(400, `Solo quedan ${line.available} unidades de ${line.name} por devolver`);
          return { orderItemId: line.id, variantId: line.variantId, name: line.name, size: line.size, color: line.color, qty: i.qty, unitPrice: line.unitPrice };
        });
      if (!items.length) throw new HttpError(400, 'Elige al menos un producto');
      return tx.returnRequest.create({
        data: {
          orderId,
          resolution: input.resolution,
          reason: input.reason,
          comment: input.comment,
          exchangeNote: input.exchangeNote,
          items: items as unknown as Prisma.InputJsonValue,
          amount: refundValue(order, items),
        },
      });
    },
    // Evita que dos solicitudes simultáneas devuelvan las mismas unidades
    { isolationLevel: 'Serializable' },
  );
  await notify(created.id, 'requested');
  return created;
}

export interface ReturnAction {
  action: 'approve' | 'reject' | 'receive' | 'resolve';
  restock?: boolean;
  refundReference?: string;
  adminNotes?: string;
  replacements?: { orderItemId: string; variantId: string }[];
}

export async function applyReturnAction(id: string, input: ReturnAction, userId: string) {
  const cfg = await getSetting('returns');
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.returnRequest.findUnique({ where: { id }, include: { order: true } });
    if (!r) throw new HttpError(404, 'Solicitud no encontrada');
    if (r.status === 'RESOLVED' || r.status === 'REJECTED') throw new HttpError(400, 'Esta solicitud ya está cerrada');
    // Bloquea contra dobles clics: solo avanza si sigue en el estado que se leyó
    const lock = await tx.returnRequest.updateMany({ where: { id, status: r.status }, data: { updatedAt: new Date() } });
    if (!lock.count) throw new HttpError(409, 'La solicitud cambió, recarga la página');

    const data: Prisma.ReturnRequestUpdateInput = {};
    if (input.adminNotes !== undefined) data.adminNotes = input.adminNotes;

    const restock = async () => {
      if (r.restocked) return;
      for (const i of itemsOf(r)) {
        if (i.variantId && (await tx.variant.findUnique({ where: { id: i.variantId } }))) {
          await adjustStock(tx, i.variantId, i.qty, 'RETURN', { orderId: r.orderId, userId, note: `Devolución #${r.number}` });
        }
      }
      data.restocked = true;
    };

    if (input.action === 'approve') {
      if (r.status !== 'REQUESTED') throw new HttpError(400, 'Solo se aprueban solicitudes nuevas');
      data.status = 'APPROVED';
    } else if (input.action === 'reject') {
      data.status = 'REJECTED';
    } else if (input.action === 'receive') {
      if (r.status === 'RECEIVED') throw new HttpError(400, 'Ya está marcada como recibida');
      data.status = 'RECEIVED';
      if (input.restock) await restock();
    } else {
      if (input.restock) await restock();
      data.status = 'RESOLVED';
      if (r.resolution === 'CREDIT') {
        // Saldo a favor: cupón de un solo uso por el valor devuelto, atado al correo
        const code = 'SALDO-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        await tx.coupon.create({
          data: {
            code,
            description: `Saldo a favor · devolución #${r.number}`,
            type: 'FIXED',
            value: r.amount,
            // Para no perder saldo, se usa en compras iguales o mayores a su valor
            minSubtotal: r.amount,
            maxUses: 1,
            email: r.order.email,
            endsAt: new Date(Date.now() + cfg.creditDays * 86400000),
          },
        });
        data.couponCode = code;
      } else if (r.resolution === 'MONEY') {
        if (!input.refundReference?.trim()) throw new HttpError(400, 'Anota cómo devolviste el dinero (medio y número de comprobante)');
        data.refundReference = input.refundReference.trim();
      } else {
        const items = itemsOf(r);
        const chosen = input.replacements ?? [];
        if (chosen.length !== items.length) throw new HttpError(400, 'Elige la talla/color de reemplazo para cada producto');
        const notes: string[] = [];
        for (const i of items) {
          const rep = chosen.find((c) => c.orderItemId === i.orderItemId);
          const v = rep && (await tx.variant.findUnique({ where: { id: rep.variantId }, include: { product: true } }));
          if (!v) throw new HttpError(400, `Falta el reemplazo de ${i.name}`);
          await adjustStock(tx, v.id, -i.qty, 'SALE', { orderId: r.orderId, userId, note: `Cambio de devolución #${r.number}` });
          notes.push(`${i.qty} × ${v.product.name} ${[v.size, v.color].filter(Boolean).join(' · ')}`);
        }
        data.exchangeNote = [r.exchangeNote, `Se envía: ${notes.join(', ')}`].filter(Boolean).join(' · ');
      }
    }

    const saved = await tx.returnRequest.update({ where: { id }, data });

    if (saved.status === 'RESOLVED' && saved.resolution !== 'EXCHANGE') {
      const order = await loadOrder(tx, { id: r.orderId });
      const closed = order!.returns.filter((x) => x.status === 'RESOLVED' && x.resolution !== 'EXCHANGE');
      const refunded = closed.reduce((s, x) => s + x.amount, 0);
      await revokeWheelCoupon(tx, r.orderId, goodsValue(order!) - refunded);
      // Si se devolvió todo el dinero del pedido, queda como reembolsado
      const moneyBack = closed.filter((x) => x.resolution === 'MONEY').reduce((s, x) => s + x.amount, 0);
      if (moneyBack >= goodsValue(order!)) await tx.order.update({ where: { id: r.orderId }, data: { status: 'REFUNDED', paymentStatus: 'VOIDED' } });
    }
    return saved;
  });

  const kind = { approve: 'approved', reject: 'rejected', receive: 'received', resolve: 'resolved' } as const;
  await notify(updated.id, kind[input.action]);
  return updated;
}

async function notify(returnId: string, kind: 'requested' | 'approved' | 'rejected' | 'received' | 'resolved') {
  void notifyReturn(returnId);
  const r = await prisma.returnRequest.findUnique({ where: { id: returnId }, include: { order: true } });
  if (!r) return;
  const title = {
    requested: `Recibimos tu solicitud de devolución #${r.number}`,
    approved: `Devolución #${r.number} aprobada`,
    rejected: `Sobre tu devolución #${r.number}`,
    received: `Recibimos tus productos (devolución #${r.number})`,
    resolved: `Devolución #${r.number} resuelta`,
  }[kind];
  const detail =
    kind === 'approved'
      ? '<p>Envíanos o trae a la tienda los productos, sin usar y con etiquetas. Te contactamos para coordinar.</p>'
      : kind === 'resolved'
        ? r.couponCode
          ? `<p>Tienes un saldo a favor de <b>${money(r.amount)}</b>. Usa este código: <b>${escapeHtml(r.couponCode)}</b></p>`
          : r.resolution === 'MONEY'
            ? `<p>Devolvimos <b>${money(r.amount)}</b>. Comprobante: ${escapeHtml(r.refundReference ?? '')}</p>`
            : `<p>Preparamos tu cambio. ${escapeHtml(r.exchangeNote ?? '')}</p>`
        : kind === 'rejected'
          ? `<p>No pudimos aprobarla. ${escapeHtml(r.adminNotes ?? 'Escríbenos y revisamos tu caso.')}</p>`
          : '<p>Te avisaremos el siguiente paso.</p>';
  await sendMail({
    to: r.order.email,
    subject: `${title} · THE STRIP`,
    html: emailLayout({ title, bodyHtml: detail, ctaLabel: 'Ver mi pedido', ctaUrl: `${primaryWebUrl}/pedido/${r.order.publicId}` }),
  });
}
