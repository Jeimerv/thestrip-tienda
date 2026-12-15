import crypto from 'crypto';
import type { PaymentStatus } from '@prisma/client';
import { env, primaryWebUrl } from '../env';
import { HttpError } from '../http';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export const wompiEnabled = () => !!(env.WOMPI_PUBLIC_KEY && env.WOMPI_INTEGRITY_SECRET);

const apiBase = () => (env.WOMPI_ENV === 'production' ? 'https://production.wompi.co/v1' : 'https://sandbox.wompi.co/v1');

/**
 * URL del Web Checkout de Wompi (redirección). Incluye la firma de integridad:
 * SHA256(referencia + montoEnCentavos + moneda + secretoIntegridad)
 */
export function wompiCheckoutUrl(order: {
  paymentRef: string;
  total: number;
  publicId: string;
  email: string;
  name: string;
  phone: string;
}) {
  if (!wompiEnabled()) throw new HttpError(503, 'Wompi no está configurado');
  const amountInCents = order.total * 100;
  const currency = 'COP';
  const signature = sha256(`${order.paymentRef}${amountInCents}${currency}${env.WOMPI_INTEGRITY_SECRET}`);
  const params = new URLSearchParams({
    'public-key': env.WOMPI_PUBLIC_KEY!,
    currency,
    'amount-in-cents': String(amountInCents),
    reference: order.paymentRef,
    'signature:integrity': signature,
    'redirect-url': `${primaryWebUrl}/pago/resultado?pedido=${order.publicId}`,
    'customer-data:email': order.email,
    'customer-data:full-name': order.name,
    'customer-data:phone-number': order.phone.replace(/\D/g, '').replace(/^57/, ''),
    'customer-data:phone-number-prefix': '+57',
  });
  return `https://checkout.wompi.co/p/?${params.toString()}`;
}

export function mapWompiStatus(s: string): PaymentStatus {
  switch (s) {
    case 'APPROVED':
      return 'APPROVED';
    case 'DECLINED':
      return 'DECLINED';
    case 'VOIDED':
      return 'VOIDED';
    case 'ERROR':
      return 'ERROR';
    default:
      return 'PENDING';
  }
}

interface WompiEvent {
  event: string;
  data: Record<string, any>;
  timestamp: number;
  signature?: { checksum: string; properties: string[] };
}

/** Valida el checksum de un evento (webhook) de Wompi. */
export function verifyWompiEvent(body: WompiEvent, headerChecksum?: string): boolean {
  if (!env.WOMPI_EVENTS_SECRET) return false;
  const checksum = body.signature?.checksum ?? headerChecksum;
  const props = body.signature?.properties;
  if (!checksum || !props || body.timestamp == null) return false;
  const values = props.map((path) => path.split('.').reduce<any>((acc, k) => (acc == null ? acc : acc[k]), body.data));
  if (values.some((v) => v === undefined || v === null)) return false;
  const expected = sha256(values.join('') + body.timestamp + env.WOMPI_EVENTS_SECRET);
  const a = Buffer.from(expected);
  const b = Buffer.from(String(checksum).toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface WompiTransaction {
  id: string;
  status: string;
  reference: string;
  amount_in_cents: number;
  payment_method_type?: string;
}

/** Consulta una transacción directamente a Wompi (fuente de verdad al volver del checkout). */
export async function fetchWompiTransaction(id: string): Promise<WompiTransaction> {
  const res = await fetch(`${apiBase()}/transactions/${encodeURIComponent(id)}`);
  if (!res.ok) throw new HttpError(502, 'No se pudo consultar la transacción en Wompi');
  const json = (await res.json()) as { data: WompiTransaction };
  return json.data;
}
