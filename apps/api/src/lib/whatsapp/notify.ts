// Avisos automáticos por WhatsApp. Solo para quien lo autorizó al comprar.
import { prisma } from '../../db';
import { primaryWebUrl } from '../../env';
import { getSetting } from '../settings';
import { wheelState } from '../wheel';
import { toWaPhone } from './client';
import { conversationFor, deliver } from './chat';

export type OrderEvent = 'created' | 'paid' | 'shipped' | 'delivered';

const money = (n: number) => '$' + n.toLocaleString('es-CO');

async function send(phone: string, name: string, key: string, text: string, template: string, language: string, params: string[]) {
  const conv = await conversationFor(toWaPhone(phone), false, name);
  await deliver(conv, { text }, { author: 'SYSTEM', dedupeKey: key, template: { name: template, language, params } });
}

/** Nunca interrumpe la venta: cualquier error solo se registra. */
export async function notifyOrder(orderId: string, event: OrderEvent) {
  try {
    const cfg = await getSetting('whatsappBot');
    const toggle = { created: cfg.notifyCreated, paid: cfg.notifyPaid, shipped: cfg.notifyShipped, delivered: cfg.notifyDelivered }[event];
    if (!cfg.notify || !toggle) return;
    const o = await prisma.order.findUnique({ where: { id: orderId } });
    if (!o?.whatsappOptIn) return;

    const first = o.name.trim().split(/\s+/)[0];
    const link = `${primaryWebUrl}/pedido/${o.publicId}`;
    const n = String(o.number);
    const tracking = o.trackingNumber ? `${o.carrier ?? 'Transportadora'} · guía ${o.trackingNumber}` : 'Sin guía';
    const spin = event === 'paid' && (await wheelState(o)).eligible ? '\n\n¡Además ganaste un giro en la ruleta!' : '';
    const text = {
      created: `Hola ${first}, recibimos tu pedido #${n} por ${money(o.total)}.\n${link}`,
      paid: `Hola ${first}, confirmamos el pago de tu pedido #${n}.${spin}\n${link}`,
      shipped: `Hola ${first}, tu pedido #${n} va en camino.\n${tracking}\n${link}`,
      delivered: `Hola ${first}, tu pedido #${n} fue entregado. ¡Que lo disfrutes! Si necesitas un cambio, puedes pedirlo aquí:\n${link}`,
    }[event];
    const template = { created: cfg.templateCreated, paid: cfg.templatePaid, shipped: cfg.templateShipped, delivered: cfg.templateDelivered }[event];
    const params = event === 'shipped' ? [first, n, tracking, link] : [first, n, link];
    await send(o.phone, o.name, `order:${o.id}:${event}`, text, template, cfg.templateLanguage, params);
  } catch (e) {
    console.error('notifyOrder', e);
  }
}

export async function notifyReturn(returnId: string) {
  try {
    const cfg = await getSetting('whatsappBot');
    if (!cfg.notify || !cfg.notifyReturns) return;
    const r = await prisma.returnRequest.findUnique({ where: { id: returnId }, include: { order: true } });
    if (!r?.order.whatsappOptIn) return;

    const o = r.order;
    const first = o.name.trim().split(/\s+/)[0];
    const link = `${primaryWebUrl}/pedido/${o.publicId}`;
    const state = { REQUESTED: 'recibida', APPROVED: 'aprobada', RECEIVED: 'con productos recibidos', RESOLVED: 'resuelta', REJECTED: 'rechazada' }[r.status];
    const credit = r.status === 'RESOLVED' && r.couponCode ? `\nTu saldo de ${money(r.amount)}: *${r.couponCode}*` : '';
    const text = `Hola ${first}, tu solicitud de devolución #${r.number} está ${state}.${credit}\n${link}`;
    await send(o.phone, o.name, `return:${r.id}:${r.status}`, text, cfg.templateReturns, cfg.templateLanguage, [first, String(r.number), state, link]);
  } catch (e) {
    console.error('notifyReturn', e);
  }
}
