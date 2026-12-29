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
  finance: {
    // Meta de ganancia al mes (COP)
    goal: 0,
    // Comisión de cada pasarela. En 0 no se descuenta nada
    wompiPct: 0,
    wompiFixed: 0,
    addiPct: 0,
  },
  home: { design: 'classic' as 'classic' | 'rack' },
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
  whatsappBot: {
    enabled: false,
    greeting: '¡Hola! Soy el asistente de The Strip Store. ¿En qué te ayudo?',
    handoffMessage: 'Listo, un asesor te escribe por este chat. Cuéntanos mientras tanto qué necesitas.',
    offHoursMessage: 'Ahora estamos fuera de horario. Te respondemos apenas abramos.',
    // Horario de atención humana (hora de Colombia). 0 = domingo
    hoursDays: [1, 2, 3, 4, 5, 6] as number[],
    hoursFrom: '10:00',
    hoursTo: '19:00',
    faqs: [
      {
        title: 'Ayuda con tallas',
        keywords: 'talla, tallas, medida, medidas, horma, queda grande, queda pequeño',
        answer: 'Cada producto muestra sus tallas en la tienda. Cuéntanos qué prenda te gusta y qué talla usas normalmente, y escribe *asesor* para que te ayudemos a elegir.',
      },
      {
        title: 'Tienda y horarios',
        keywords: 'horario, horarios, direccion, ubicacion, donde estan, local, tienda fisica, abren',
        answer: 'Estamos en Medellín. Atendemos de lunes a sábado de 10 a. m. a 7 p. m. Escribe *asesor* y te compartimos la dirección.',
      },
    ] as { title: string; keywords: string; answer: string }[],
    // Avisos automáticos (solo a quien los autorizó al comprar)
    notify: false,
    notifyCreated: true,
    notifyPaid: true,
    notifyShipped: true,
    notifyDelivered: true,
    notifyReturns: true,
    // Plantillas aprobadas en Meta, para escribir cuando pasaron más de 24 h
    templateLanguage: 'es_CO',
    templateCreated: '',
    templatePaid: '',
    templateShipped: '',
    templateDelivered: '',
    templateReturns: '',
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
