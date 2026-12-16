import { Prisma } from '@prisma/client';
import { prisma } from '../db';

// Configuración editable desde el panel. Cada clave tiene valores por defecto.
export const SETTING_DEFAULTS = {
  store: {
    name: 'THE STRIP',
    tagline: 'Nacidos para el éxito',
    email: 'hola@thestrip.co',
    phone: '+57 300 000 0000',
    whatsapp: '573000000000',
    instagram: 'https://www.instagram.com/thestripcol/',
    address: 'Medellín, Colombia',
    announcement: 'ENVÍO GRATIS EN COMPRAS SOBRE $200.000 · PAGA CON ADDI EN CUOTAS',
    pickupEnabled: true,
    pickupAddress: 'Retiro en tienda: Calle 00 # 00-00',
  },
  payments: {
    wompi: true,
    addi: true,
    cod: true,
    transfer: true,
    // Límites de monto para Addi (COP). 0 = sin límite. Verifica los vigentes con Addi.
    addiMin: 50000,
    addiMax: 0,
    codMax: 800000,
    transferInstructions: 'Transfiere a Bancolombia Ahorros 000-000000-00 a nombre de THE STRIP y envía el comprobante por WhatsApp.',
  },
  wheel: {
    enabled: false,
    minPurchase: 140000,
    title: 'Gira y gana',
    subtitle: 'Por tu compra tienes un giro en la ruleta de The Strip.',
    validDays: 30,
  },
  returns: {
    enabled: true,
    windowDays: 15,
    allowCredit: true,
    allowMoney: true,
    allowExchange: true,
    creditDays: 180,
    policy: 'La prenda debe estar sin usar, sin lavar y con sus etiquetas. Revisamos tu solicitud y te contactamos.',
  },
  newsletter: {
    enabled: true,
    title: 'Entra a la lista y llévate 10% OFF',
    subtitle: 'Suscríbete y recibe un cupón de bienvenida, lanzamientos y promociones antes que nadie.',
    couponType: 'PERCENT',
    couponValue: 10,
    minSubtotal: 0,
    validDays: 30,
  },
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof SETTING_DEFAULTS)[K]> {
  const row = await prisma.setting.findUnique({ where: { key } });
  const defaults = SETTING_DEFAULTS[key];
  if (!row || typeof row.value !== 'object' || row.value === null || Array.isArray(row.value)) return defaults;
  return { ...defaults, ...(row.value as object) } as (typeof SETTING_DEFAULTS)[K];
}

export async function setSetting(key: SettingKey, value: Prisma.InputJsonValue) {
  return prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}
