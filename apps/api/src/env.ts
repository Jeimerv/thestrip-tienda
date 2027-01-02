import 'dotenv/config';
import { z } from 'zod';

// Las variables vacías cuentan como "no definidas"
const opt = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),

  // URL pública del frontend (Vercel). Puede ser una lista separada por comas.
  WEB_URL: z.string().default('http://localhost:3000'),
  // URL pública de esta API (Render). Se usa para webhooks/callbacks de pagos.
  API_URL: z.string().default('http://localhost:4000'),

  // Cuántos proxies hay delante de la API para leer la IP real del cliente:
  // 1 = solo Render; 2 = Vercel (reescritura /api) + Render.
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  // Wompi (Bancolombia): tarjetas, PSE, Nequi, Bancolombia
  WOMPI_PUBLIC_KEY: opt,
  WOMPI_INTEGRITY_SECRET: opt,
  WOMPI_EVENTS_SECRET: opt,
  WOMPI_ENV: z.enum(['sandbox', 'production']).default('sandbox'),

  // WhatsApp Business Platform (Cloud API de Meta)
  WHATSAPP_TOKEN: opt,
  WHATSAPP_PHONE_ID: opt,
  WHATSAPP_VERIFY_TOKEN: opt,
  WHATSAPP_APP_SECRET: opt,
  WHATSAPP_API_VERSION: z.string().default('v27.0'),
  // Addi (compra ahora, paga después)
  ADDI_CLIENT_ID: opt,
  ADDI_CLIENT_SECRET: opt,
  ADDI_ENV: z.enum(['staging', 'production']).default('staging'),
  ADDI_CALLBACK_USER: opt,
  ADDI_CALLBACK_PASSWORD: opt,

  // Correos transaccionales y campañas (Resend)
  RESEND_API_KEY: opt,
  MAIL_FROM: z.string().default('The Strip <onboarding@resend.dev>'),

  // Subida de imágenes (Cloudinary, firma en servidor y subida directa desde el navegador)
  CLOUDINARY_CLOUD_NAME: opt,
  CLOUDINARY_API_KEY: opt,
  CLOUDINARY_API_SECRET: opt,

  // Usuario administrador inicial (seed)
  ADMIN_EMAIL: z.string().default('admin@thestrip.co'),
  ADMIN_PASSWORD: z.string().default('Cambiar-esta-clave-123'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const webOrigins = env.WEB_URL.split(',').map((s) => s.trim().replace(/\/$/, ''));
export const primaryWebUrl = webOrigins[0];
