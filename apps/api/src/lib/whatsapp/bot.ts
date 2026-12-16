/**
 * Respuestas automáticas: menú y reglas por palabras clave, sin costos de inteligencia artificial.
 * Los datos (pedidos, envíos, pagos, cambios, ruleta) salen de la tienda, así que nunca quedan desactualizados.
 *
 * Privacidad: un pedido solo se muestra si el celular que escribe es el de la compra,
 * o si la persona da el número de pedido junto con el correo usado.
 */
import type { ChatConversation, ChatStatus, Order } from '@prisma/client';
import { prisma } from '../../db';
import { primaryWebUrl } from '../../env';
import { addiEnabled } from '../../payments/addi';
import { wompiEnabled } from '../../payments/wompi';
import { getSetting } from '../settings';
import { wheelState } from '../wheel';
import { digits, type MenuRow } from './client';

export interface Reply {
  text: string;
  menu?: MenuRow[];
}

export interface BotResult {
  replies: Reply[];
  status?: ChatStatus;
  step?: string | null;
  misses?: number;
}

const money = (n: number) => '$' + n.toLocaleString('es-CO');

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim();

export async function menuRows(): Promise<MenuRow[]> {
  const [cfg, wheel] = await Promise.all([getSetting('whatsappBot'), getSetting('wheel')]);
  return [
    { id: 'order', title: 'Mi pedido' },
    { id: 'returns', title: 'Cambios y devoluciones' },
    { id: 'shipping', title: 'Envíos y domicilios' },
    { id: 'payments', title: 'Medios de pago' },
    ...(wheel.enabled ? [{ id: 'wheel', title: 'Ruleta de premios' }] : []),
    ...cfg.faqs.slice(0, 4).map((f, i) => ({ id: `faq:${i}`, title: f.title })),
    { id: 'agent', title: 'Hablar con un asesor' },
  ];
}

export async function isOpen(now = new Date()) {
  const cfg = await getSetting('whatsappBot');
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part('weekday'));
  const time = `${part('hour')}:${part('minute')}`;
  return cfg.hoursDays.includes(day) && time >= cfg.hoursFrom && time < cfg.hoursTo;
}

/** Pedidos cuyo celular coincide con el que escribe (últimos 10 dígitos). */
export async function ordersByPhone(phone: string, take = 3) {
  const last10 = digits(phone).slice(-10);
  if (last10.length < 10) return [];
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Order"
    WHERE right(regexp_replace("phone", '[^0-9]', '', 'g'), 10) = ${last10}
    ORDER BY "createdAt" DESC LIMIT ${take}`;
  if (!rows.length) return [];
  return prisma.order.findMany({ where: { id: { in: rows.map((r) => r.id) } }, orderBy: { createdAt: 'desc' } });
}

export function orderStatusLabel(o: Pick<Order, 'status' | 'paymentMethod' | 'shipMethod'>) {
  if (o.status === 'PENDING') return o.paymentMethod === 'COD' ? 'Recibido, pagas al recibir' : 'Pendiente de pago';
  return {
    PAID: 'Pago confirmado',
    PROCESSING: o.shipMethod === 'PICKUP' ? 'Preparando para recoger' : 'En preparación',
    SHIPPED: 'En camino',
    DELIVERED: 'Entregado',
    CANCELLED: 'Cancelado',
    REFUNDED: 'Reembolsado',
  }[o.status];
}

function orderSummary(o: Order) {
  const tracking = o.status === 'SHIPPED' && o.trackingNumber ? `\nTransportadora: ${o.carrier ?? '-'}\nGuía: ${o.trackingNumber}` : '';
  return `*Pedido #${o.number}* · ${orderStatusLabel(o)}${tracking}\nTotal: ${money(o.total)}\n${primaryWebUrl}/pedido/${o.publicId}`;
}

const ASK_ORDER = 'No encuentro pedidos con este número de celular. Escríbeme el número de pedido y el correo de la compra, por ejemplo:\n12 nombre@correo.com';
const BACK = '\n\nEscribe *menu* para ver las opciones.';

async function orderReply(phone: string): Promise<BotResult> {
  const orders = await ordersByPhone(phone);
  if (!orders.length) return { replies: [{ text: ASK_ORDER }], step: 'awaiting_order', misses: 0 };
  return { replies: [{ text: orders.map(orderSummary).join('\n\n') + BACK }], step: null, misses: 0 };
}

async function returnsReply(phone: string): Promise<string> {
  const cfg = await getSetting('returns');
  if (!cfg.enabled) return 'Para cambios o devoluciones escribe *asesor* y te ayudamos.';
  const options = [cfg.allowExchange && 'cambio de talla o color', cfg.allowCredit && 'saldo a favor', cfg.allowMoney && 'reembolso'].filter(Boolean).join(', ');
  const orders = await ordersByPhone(phone, 10);
  const requests = orders.length
    ? await prisma.returnRequest.findMany({ where: { orderId: { in: orders.map((o) => o.id) } }, orderBy: { createdAt: 'desc' }, take: 3 })
    : [];
  const labels = { REQUESTED: 'en revisión', APPROVED: 'aprobada', RECEIVED: 'productos recibidos', RESOLVED: 'resuelta', REJECTED: 'rechazada' };
  const open = requests.map((r) => `Solicitud #${r.number}: ${labels[r.status]}${r.couponCode ? ` (saldo: ${r.couponCode})` : ''}`);
  const limit = Date.now() - cfg.windowDays * 86400000;
  const eligible = orders.filter((o) => o.status === 'DELIVERED' && (o.deliveredAt ?? o.updatedAt).getTime() >= limit).slice(0, 3);
  const how = eligible.length
    ? 'Pídelo aquí:\n' + eligible.map((o) => `Pedido #${o.number}: ${primaryWebUrl}/pedido/${o.publicId}`).join('\n')
    : `Entra con tu número de pedido y correo en:\n${primaryWebUrl}/seguimiento`;
  return [`Tienes ${cfg.windowDays} días desde la entrega para pedir ${options}.`, cfg.policy, open.join('\n'), how].filter(Boolean).join('\n\n');
}

async function shippingReply(): Promise<string> {
  const [zones, store] = await Promise.all([prisma.shippingZone.findMany({ where: { active: true }, orderBy: { price: 'asc' } }), getSetting('store')]);
  const lines = zones.map((z) => `• *${z.name}*: ${money(z.price)}${z.freeOver ? `, gratis desde ${money(z.freeOver)}` : ''} (${z.etaDays})`);
  const pickup = store.pickupEnabled ? '\n\nTambién puedes recoger en la tienda sin costo.' : '';
  return (lines.length ? `Estos son los domicilios:\n${lines.join('\n')}` : 'Hacemos envíos. Escribe *asesor* para cotizar.') + pickup;
}

async function paymentsReply(): Promise<string> {
  const p = await getSetting('payments');
  const methods = [
    p.wompi && wompiEnabled() && '• Tarjeta, PSE o Nequi (Wompi)',
    p.addi && addiEnabled() && '• Addi, en cuotas',
    p.cod && `• Contra entrega${p.codMax ? ` (hasta ${money(p.codMax)})` : ''}`,
    p.transfer && '• Transferencia bancaria',
  ].filter(Boolean);
  return methods.length ? `Puedes pagar así:\n${methods.join('\n')}` : 'Escribe *asesor* y te contamos cómo pagar.';
}

async function wheelReply(phone: string): Promise<string> {
  const cfg = await getSetting('wheel');
  if (!cfg.enabled) return 'La ruleta de premios no está activa en este momento.';
  const intro = `Con compras desde ${money(cfg.minPurchase)} (sin domicilio) tienes un giro en la ruleta cuando confirmamos el pago.`;
  const ready: string[] = [];
  for (const o of await ordersByPhone(phone, 5)) {
    if ((await wheelState(o)).eligible) ready.push(`Pedido #${o.number}: ${primaryWebUrl}/pedido/${o.publicId}`);
  }
  return ready.length ? `${intro}\n\n¡Tienes giros pendientes!\n${ready.join('\n')}` : intro;
}

async function handoff(): Promise<BotResult> {
  const cfg = await getSetting('whatsappBot');
  const late = (await isOpen()) || !cfg.offHoursMessage ? '' : `\n\n${cfg.offHoursMessage}`;
  return { replies: [{ text: cfg.handoffMessage + late }], status: 'HUMAN', step: null, misses: 0 };
}

async function welcome(): Promise<BotResult> {
  const cfg = await getSetting('whatsappBot');
  return { replies: [{ text: cfg.greeting, menu: await menuRows() }], step: null, misses: 0 };
}

async function unknown(conv: ChatConversation): Promise<BotResult> {
  const misses = conv.misses + 1;
  if (misses >= 3) return handoff();
  return { replies: [{ text: 'No te entendí bien. Elige una opción, o escribe *asesor* para hablar con una persona.', menu: await menuRows() }], misses };
}

async function intentOf(text: string): Promise<string | null> {
  const t = normalize(text);
  const rows = await menuRows();
  if (rows.some((r) => r.id === text)) return text;
  // En texto plano también se puede responder con el número de la opción
  if (/^\d{1,2}$/.test(t)) {
    if (t === '0') return 'menu';
    return rows[Number(t) - 1]?.id ?? null;
  }
  const byTitle = rows.find((r) => normalize(r.title) === t);
  if (byTitle) return byTitle.id;

  if (/\b(asesor|asesora|humano|persona|agente|reclamo|queja)\b/.test(t)) return 'agent';
  if (/\b(menu|inicio|opciones)\b/.test(t)) return 'menu';
  if (/(cambio|cambiar|devol|reembols|garantia|defecto|danad|mal estado|no me quedo)/.test(t)) return 'returns';
  if (/(ruleta|premio|girar|giro)/.test(t)) return 'wheel';
  const cfg = await getSetting('whatsappBot');
  const faq = cfg.faqs.findIndex((f) => f.keywords.split(',').map(normalize).some((k) => k && t.includes(k)));
  if (faq >= 0) return `faq:${faq}`;
  if (/(pedido|orden|rastre|seguimiento|guia|paquete|mi compra|donde va|cuando llega)/.test(t)) return 'order';
  if (/(envio|domicilio|envian|enviar|entrega a|flete|cuanto demora)/.test(t) && !/contra ?entrega/.test(t)) return 'shipping';
  if (/(pago|pagar|addi|cuota|tarjeta|pse|nequi|transferencia|contra ?entrega)/.test(t)) return 'payments';
  if (/^(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|hey|saludos)/.test(t)) return 'menu';
  if (/^(gracias|muchas gracias|listo|ok|vale|perfecto|super)\b/.test(t)) return 'thanks';
  return null;
}

/** Decide qué responder. No envía nada: eso lo hace chat.ts. */
export async function reply(conv: ChatConversation, text: string): Promise<BotResult> {
  // Esperando "número de pedido + correo"
  if (conv.step === 'awaiting_order') {
    const email = text.match(/[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}/i)?.[0].toLowerCase();
    const number = Number(text.replace(email ?? '', '').match(/\d{1,9}/)?.[0]);
    if (email && number) {
      const order = await prisma.order.findFirst({ where: { number, email: { equals: email, mode: 'insensitive' } } });
      if (order) return { replies: [{ text: orderSummary(order) + BACK }], step: null, misses: 0 };
      // Después de 3 intentos fallidos pasa a una persona: así no se puede adivinar pedidos
      if (conv.misses >= 2) return handoff();
      return { replies: [{ text: 'No encontré un pedido con ese número y correo. Revísalos e inténtalo otra vez, o escribe *menu*.' }], misses: conv.misses + 1 };
    }
    const intent = await intentOf(text);
    if (!intent || intent.startsWith('faq:') || intent === 'order') {
      if (conv.misses >= 2) return handoff();
      return { replies: [{ text: 'Necesito los dos datos, por ejemplo:\n12 nombre@correo.com\n\nO escribe *menu* para volver.' }], misses: conv.misses + 1 };
    }
  }

  const intent = await intentOf(text);
  switch (intent) {
    case null:
      return unknown(conv);
    case 'menu':
      return welcome();
    case 'agent':
      return handoff();
    case 'thanks':
      return { replies: [{ text: '¡Con gusto! Escribe *menu* si necesitas algo más.' }], step: null, misses: 0 };
    case 'order':
      return orderReply(conv.phone);
    case 'returns':
      return { replies: [{ text: (await returnsReply(conv.phone)) + BACK }], step: null, misses: 0 };
    case 'shipping':
      return { replies: [{ text: (await shippingReply()) + BACK }], step: null, misses: 0 };
    case 'payments':
      return { replies: [{ text: (await paymentsReply()) + BACK }], step: null, misses: 0 };
    case 'wheel':
      return { replies: [{ text: (await wheelReply(conv.phone)) + BACK }], step: null, misses: 0 };
    default: {
      const faq = (await getSetting('whatsappBot')).faqs[Number(intent.slice(4))];
      return faq ? { replies: [{ text: faq.answer + BACK }], step: null, misses: 0 } : welcome();
    }
  }
}
