/**
 * Cliente de la API oficial de WhatsApp (Cloud API de Meta).
 * Sin las variables de entorno no se envía nada; el resto de la tienda funciona igual.
 */
import { env } from '../../env';

export const waConfigured = () => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID);

export const waMissing = () =>
  (['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'] as const).filter((k) => !env[k]);

export const digits = (phone: string) => phone.replace(/\D/g, '');

/** Celulares colombianos de 10 dígitos reciben el indicativo 57. */
export function toWaPhone(phone: string) {
  const d = digits(phone);
  return d.length === 10 && d.startsWith('3') ? `57${d}` : d;
}

export interface MenuRow {
  id: string;
  title: string;
}

const graph = () => `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}`;
const auth = () => ({ Authorization: `Bearer ${env.WHATSAPP_TOKEN}` });

async function post(to: string, message: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${graph()}/${env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...message }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  const id = json.messages?.[0]?.id;
  if (!res.ok || !id) throw new Error(json.error?.message ?? `WhatsApp respondió ${res.status}`);
  return id;
}

export const sendText = (to: string, body: string) => post(to, { type: 'text', text: { body: body.slice(0, 4096), preview_url: true } });

/** Mensaje con botón "Ver opciones" que abre una lista. */
export const sendMenu = (to: string, body: string, rows: MenuRow[]) =>
  post(to, {
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: body.slice(0, 1024) },
      action: { button: 'Ver opciones', sections: [{ title: 'Opciones', rows: rows.slice(0, 10).map((r) => ({ id: r.id, title: r.title.slice(0, 24) })) }] },
    },
  });

/** Plantilla aprobada en Meta; los parámetros reemplazan {{1}}, {{2}}… en orden. */
export const sendTemplate = (to: string, name: string, language: string, params: string[]) =>
  post(to, {
    type: 'template',
    template: {
      name,
      language: { code: language },
      components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: text.replace(/\s+/g, ' ').trim() || '-' })) }],
    },
  });

/** Descarga una foto, audio o documento que envió el cliente. */
export async function fetchMedia(mediaId: string) {
  const meta = await fetch(`${graph()}/${mediaId}`, { headers: auth(), signal: AbortSignal.timeout(10_000) });
  const info = (await meta.json().catch(() => ({}))) as { url?: string; mime_type?: string };
  if (!meta.ok || !info.url) return null;
  const file = await fetch(info.url, { headers: auth(), signal: AbortSignal.timeout(20_000) });
  if (!file.ok) return null;
  return { mime: info.mime_type ?? 'application/octet-stream', data: Buffer.from(await file.arrayBuffer()) };
}
