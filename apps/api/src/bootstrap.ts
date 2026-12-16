import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { env, isProd } from './env';
import { DEFAULT_ROLES } from './permissions';

const DEFAULT_PASSWORD = 'Cambiar-esta-clave-123';

/**
 * Datos mínimos para que la tienda funcione: roles, usuario administrador y zonas de domicilio.
 * Es idempotente y se ejecuta en cada arranque de la API, así el primer despliegue en Render
 * queda listo sin necesitar una terminal.
 */
export async function ensureBaseData(log: (msg: string) => void = console.log) {
  for (const r of DEFAULT_ROLES) {
    await prisma.role.upsert({
      where: { name: r.name },
      // El rol Administrador siempre conserva acceso total
      update: r.name === 'Administrador' ? { permissions: r.permissions } : {},
      create: { ...r, isSystem: r.name === 'Administrador' },
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'Administrador' } });
  const email = env.ADMIN_EMAIL.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    if (isProd && env.ADMIN_PASSWORD === DEFAULT_PASSWORD) {
      log('⚠️  No se creó el administrador: define ADMIN_PASSWORD (distinta a la de ejemplo) en las variables de entorno.');
    } else {
      await prisma.user.create({
        data: { email, name: 'Administrador', passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 10), roleId: adminRole.id },
      });
      log(`✔ Administrador creado: ${email}`);
    }
  } else if (existing.roleId !== adminRole.id || !existing.active) {
    await prisma.user.update({ where: { id: existing.id }, data: { roleId: adminRole.id, active: true } });
  }

  if ((await prisma.shippingZone.count()) === 0) {
    await prisma.shippingZone.createMany({
      data: [
        { name: 'Bogotá', department: 'Bogotá D.C.', city: null, price: 9000, freeOver: 200000, etaDays: '1-2 días hábiles' },
        { name: 'Medellín y Valle de Aburrá', department: 'Antioquia', city: 'Medellín', price: 10000, freeOver: 200000, etaDays: '1-3 días hábiles' },
        { name: 'Cali', department: 'Valle del Cauca', city: 'Cali', price: 11000, freeOver: 220000, etaDays: '2-3 días hábiles' },
        { name: 'Resto del país', department: '*', city: null, price: 16000, freeOver: 300000, etaDays: '3-6 días hábiles' },
      ],
    });
    log('✔ Zonas de domicilio por defecto creadas (edítalas en el panel)');
  }

  // Premios de ejemplo para la ruleta (se crean una sola vez; la ruleta empieza APAGADA)
  if (!(await prisma.setting.findUnique({ where: { key: 'wheelSeeded' } }))) {
    if ((await prisma.wheelPrize.count()) === 0) {
      await prisma.wheelPrize.createMany({
        data: [
          { label: '10% OFF', type: 'PERCENT', value: 10, weight: 20, position: 0 },
          { label: 'Sigue participando', type: 'NONE', weight: 20, position: 1 },
          { label: 'Envío gratis', type: 'FREE_SHIPPING', weight: 20, position: 2 },
          { label: '5% OFF', type: 'PERCENT', value: 5, weight: 25, position: 3 },
          { label: 'Gorra gratis', type: 'GIFT', weight: 3, maxWins: 10, position: 4 },
          { label: '$20.000', type: 'FIXED', value: 20000, weight: 12, minSubtotal: 80000, position: 5 },
        ],
      });
    }
    await prisma.setting.create({ data: { key: 'wheelSeeded', value: true } });
  }
}
