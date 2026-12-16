// Guarda cada conversación, decide si responde el bot y envía los mensajes.
import { Prisma, type ChatConversation } from '@prisma/client';
import { prisma } from '../../db';
import { getSetting } from '../settings';
import { isOpen, reply, type Reply } from './bot';
import { sendMenu, sendTemplate, sendText, waConfigured } from './client';

export const WINDOW_MS = 24 * 60 * 60 * 1000;

/** WhatsApp solo deja escribir libremente durante las 24 h siguientes al último mensaje del cliente. */
export const windowOpen = (c: Pick<ChatConversation, 'lastInboundAt'>) => !!c.lastInboundAt && Date.now() - c.lastInboundAt.getTime() < WINDOW_MS;

const isDuplicate = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export async function conversationFor(phone: string, simulated: boolean, name?: string) {
  return prisma.chatConversation.upsert({
    where: { phone_simulated: { phone, simulated } },
    create: { phone, simulated, name },
    update: name ? { name } : {},
  });
}

interface DeliverOptions {
  author: 'BOT' | 'AGENT' | 'SYSTEM';
  dedupeKey?: string;
  template?: { name: string; language: string; params: string[] };
}

/** Registra el mensaje y lo envía. Nunca lanza por un fallo de WhatsApp: queda anotado en el chat. */
export async function deliver(conv: ChatConversation, message: Reply, opts: DeliverOptions) {
  const body = message.menu ? `${message.text}\n\n${message.menu.map((r, i) => `${i + 1}. ${r.title}`).join('\n')}` : message.text;
  let row;
  try {
    row = await prisma.chatMessage.create({ data: { conversationId: conv.id, direction: 'OUT', author: opts.author, body, dedupeKey: opts.dedupeKey } });
  } catch (e) {
    if (isDuplicate(e)) return null; // ese aviso ya se había enviado
    throw e;
  }
  await prisma.chatConversation.update({ where: { id: conv.id }, data: { lastMessageAt: row.createdAt } });

  const update = async (data: Prisma.ChatMessageUpdateInput) => prisma.chatMessage.update({ where: { id: row.id }, data });
  if (conv.simulated) return update({ status: 'simulado' });
  if (!waConfigured()) return update({ status: 'failed', error: 'WhatsApp no está conectado todavía' });

  try {
    let externalId: string;
    if (windowOpen(conv)) externalId = message.menu ? await sendMenu(conv.phone, message.text, message.menu) : await sendText(conv.phone, message.text);
    else if (opts.template?.name) externalId = await sendTemplate(conv.phone, opts.template.name, opts.template.language, opts.template.params);
    else return update({ status: 'failed', error: 'Pasaron más de 24 h y no hay plantilla aprobada para este aviso' });
    return update({ externalId, status: 'sent' });
  } catch (e) {
    console.error('WhatsApp', e);
    return update({ status: 'failed', error: (e as Error).message.slice(0, 300) });
  }
}

export interface Inbound {
  phone: string;
  name?: string;
  /** Texto escrito o id de la opción tocada en la lista */
  text: string;
  /** Cómo se muestra en el panel (título de la opción, [Foto], etc.) */
  display?: string;
  externalId?: string;
  media?: boolean;
  simulated?: boolean;
}

// Tope de respuestas automáticas por conversación: evita bucles con otros bots y costos inesperados
const BOT_LIMIT = 25;

export async function handleInbound(msg: Inbound) {
  const simulated = !!msg.simulated;
  const before = await conversationFor(msg.phone, simulated, msg.name);
  try {
    await prisma.chatMessage.create({ data: { conversationId: before.id, direction: 'IN', author: 'CUSTOMER', body: msg.display ?? msg.text, externalId: msg.externalId } });
  } catch (e) {
    if (isDuplicate(e)) return before; // Meta reintentó un mensaje ya atendido
    throw e;
  }

  // Si la atención humana quedó quieta más de 24 h, o se había cerrado, vuelve a atender el bot
  const idle = !before.lastInboundAt || Date.now() - before.lastInboundAt.getTime() > WINDOW_MS;
  let status = before.status === 'CLOSED' || (before.status === 'HUMAN' && idle) ? 'BOT' : before.status;
  const wantsMenu = status === 'HUMAN' && /^\s*men[uú]\s*$/i.test(msg.text);
  if (wantsMenu) status = 'BOT';

  const conv = await prisma.chatConversation.update({
    where: { id: before.id },
    data: {
      status,
      lastInboundAt: new Date(),
      lastMessageAt: new Date(),
      unread: { increment: 1 },
      ...(before.status === 'CLOSED' ? { step: null, misses: 0 } : {}),
    },
  });

  const cfg = await getSetting('whatsappBot');
  // El simulador responde aunque el bot esté apagado, para poder probarlo antes
  if (status !== 'BOT' || (!cfg.enabled && !simulated)) return conv;

  const recent = await prisma.chatMessage.count({ where: { conversationId: conv.id, author: 'BOT', createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } } });
  if (recent >= BOT_LIMIT) return conv;

  const result = msg.media
    ? {
        replies: [{ text: 'Recibimos tu archivo. Un asesor lo revisa y te escribe por este chat.' + ((await isOpen()) || !cfg.offHoursMessage ? '' : `\n\n${cfg.offHoursMessage}`) }],
        status: 'HUMAN' as const,
        step: null,
        misses: 0,
      }
    : await reply(conv, msg.text);

  const after = await prisma.chatConversation.update({
    where: { id: conv.id },
    data: { status: result.status, step: result.step, misses: result.misses },
  });
  for (const r of result.replies) await deliver(after, r, { author: 'BOT' });
  return after;
}
