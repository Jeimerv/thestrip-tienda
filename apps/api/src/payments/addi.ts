/**
 * Integración con Addi (compra ahora, paga después).
 *
 * ⚠️ IMPORTANTE: Addi entrega su documentación técnica solo a aliados registrados
 * (aliados.addi.com). Este módulo está basado en el flujo estándar "Addi Checkout vía API"
 * (OAuth client_credentials → crear aplicación online → redirección del cliente → callback).
 * Antes de salir a producción VALIDA en el ambiente STAGING de Addi con tus credenciales:
 *   1. URLs de autenticación y API (constantes ADDI_URLS abajo).
 *   2. Nombres de campos del cuerpo de la solicitud y del callback.
 *   3. Límites de monto vigentes (Ajustes → Pagos en el panel).
 * Todo lo específico de Addi vive solo en este archivo para que ajustarlo sea sencillo.
 */
import type { PaymentStatus } from '@prisma/client';
import { env, primaryWebUrl } from '../env';
import { HttpError } from '../http';

const ADDI_URLS = {
  staging: { auth: 'https://auth.addi-staging.com/oauth/token', api: 'https://api.addi-staging.com', audience: 'https://api.addi-staging.com' },
  production: { auth: 'https://auth.addi.com/oauth/token', api: 'https://api.addi.com', audience: 'https://api.addi.com' },
} as const;

const urls = () => ADDI_URLS[env.ADDI_ENV];

export const addiEnabled = () => !!(env.ADDI_CLIENT_ID && env.ADDI_CLIENT_SECRET && env.ADDI_CALLBACK_TOKEN);

let cachedToken: { value: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch(urls().auth, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audience: urls().audience,
      grant_type: 'client_credentials',
      client_id: env.ADDI_CLIENT_ID,
      client_secret: env.ADDI_CLIENT_SECRET,
    }),
  });
  if (!res.ok) throw new HttpError(502, 'No se pudo autenticar con Addi');
  const json = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = { value: json.access_token, exp: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return json.access_token;
}

interface AddiOrder {
  number: number;
  publicId: string;
  paymentRef: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  email: string;
  name: string;
  phone: string;
  docType: string | null;
  docNumber: string | null;
  shipCity: string | null;
  shipAddress: string | null;
  items: { sku: string; name: string; qty: number; unitPrice: number; image: string | null }[];
}

/** Crea la solicitud de crédito y devuelve la URL a la que se redirige al cliente. */
export async function createAddiApplication(order: AddiOrder): Promise<string> {
  if (!addiEnabled()) throw new HttpError(503, 'Addi no está configurado');
  const token = await getToken();
  const [firstName, ...rest] = order.name.trim().split(/\s+/);
  const address = { lineOne: order.shipAddress ?? 'Retiro en tienda', city: order.shipCity ?? 'Colombia', country: 'CO' };

  // Addi no recibe descuentos como línea: se reparte el descuento sobre el total para que cuadre.
  const body = {
    orderId: order.paymentRef,
    totalAmount: String(order.total),
    shippingAmount: String(order.shipping),
    totalDiscount: String(order.discount),
    totalTaxesAmount: '0',
    currency: 'COP',
    items: order.items.map((i) => ({
      sku: i.sku,
      name: i.name,
      quantity: String(i.qty),
      unitPrice: String(i.unitPrice),
      tax: 0,
      pictureUrl: i.image ?? undefined,
    })),
    client: {
      idType: order.docType ?? 'CC',
      idNumber: order.docNumber ?? '',
      firstName,
      lastName: rest.join(' ') || firstName,
      email: order.email,
      cellphone: order.phone.replace(/\D/g, '').replace(/^57/, ''),
      cellphoneCountryCode: '+57',
      address,
    },
    shippingAddress: { ...address, firstName, lastName: rest.join(' ') || firstName },
    billingAddress: address,
    allyUrlRedirection: {
      callbackUrl: `${env.API_URL}/api/payments/addi/callback?token=${encodeURIComponent(env.ADDI_CALLBACK_TOKEN!)}`,
      redirectionUrl: `${primaryWebUrl}/pago/resultado?pedido=${order.publicId}`,
    },
  };

  const res = await fetch(`${urls().api}/v1/online-applications`, {
    method: 'POST',
    redirect: 'manual', // Addi responde con la URL de redirección (cabecera Location)
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

  const location = res.headers.get('location');
  if (location) return location;
  if (res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, any>;
    const url = json.redirectUrl ?? json.redirectionUrl ?? json.url ?? json.checkoutUrl;
    if (typeof url === 'string') return url;
  }
  console.error('Addi respuesta inesperada', res.status, await res.text().catch(() => ''));
  throw new HttpError(502, 'Addi no pudo iniciar la solicitud. Intenta con otro medio de pago.');
}

export function mapAddiStatus(status: string): PaymentStatus {
  switch (String(status).toUpperCase()) {
    case 'APPROVED':
      return 'APPROVED';
    case 'REJECTED':
    case 'DECLINED':
      return 'DECLINED';
    case 'ABANDONED':
    case 'CANCELLED':
    case 'CANCELED':
      return 'VOIDED';
    case 'ERROR':
      return 'ERROR';
    default:
      return 'PENDING';
  }
}
