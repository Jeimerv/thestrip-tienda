import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../db';
import { env } from '../../env';
import { asyncHandler, HttpError } from '../../http';
import { audit } from '../../lib/audit';
import { getSetting, setSetting, type SettingKey } from '../../lib/settings';
import { requirePermission } from '../../middleware/auth';
import { ALL_PERMISSION_KEYS, PERMISSIONS } from '../../permissions';
import { crudRoutes } from './crud';

export const adminOpsRouter = Router();

// ───────────── Zonas de domicilio ─────────────

const zoneSchema = z.object({
  name: z.string().trim().min(2),
  department: z.string().trim().min(1),
  city: z.string().trim().nullish().transform((v) => (v ? v : null)),
  price: z.coerce.number().int().min(0),
  freeOver: z.coerce.number().int().min(0).nullish().transform((v) => v ?? null),
  etaDays: z.string().trim().default('2-4 días hábiles'),
  active: z.boolean().default(true),
});

crudRoutes(adminOpsRouter, {
  path: '/shipping-zones',
  perm: 'shipping.manage',
  entity: 'zona de domicilio',
  model: () => prisma.shippingZone,
  create: zoneSchema,
  orderBy: [{ department: 'asc' }, { city: 'asc' }],
});

// ───────────── Roles y permisos ─────────────

const rolesGuard = requirePermission('roles.manage');

adminOpsRouter.get(
  '/permissions',
  requirePermission('roles.manage', 'users.manage'),
  (_req, res) => {
    res.json(Object.entries(PERMISSIONS).map(([key, v]) => ({ key, ...v })));
  },
);

adminOpsRouter.get(
  '/roles',
  requirePermission('roles.manage', 'users.manage'),
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { users: true } } } });
    res.json(roles.map(({ _count, ...r }) => ({ ...r, userCount: _count.users })));
  }),
);

const roleSchema = z.object({
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().nullish().transform((v) => v || null),
  permissions: z.array(z.string()).refine((p) => p.every((k) => k === '*' || ALL_PERMISSION_KEYS.includes(k)), { message: 'Permiso desconocido' }),
});

adminOpsRouter.post(
  '/roles',
  rolesGuard,
  asyncHandler(async (req, res) => {
    const d = roleSchema.parse(req.body);
    const role = await prisma.role.create({ data: d });
    await audit(req, 'crear', 'rol', role.id, { name: role.name });
    res.status(201).json(role);
  }),
);

adminOpsRouter.put(
  '/roles/:id',
  rolesGuard,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const d = roleSchema.parse(req.body);
    const role = await prisma.role.findUnique({ where: { id } });
    if (!role) throw new HttpError(404, 'Rol no encontrado');
    if (role.name === 'Administrador') throw new HttpError(400, 'El rol Administrador no se puede modificar');
    // Evita que alguien se quite a sí mismo el acceso al panel
    if (req.user!.roleName === role.name && d.permissions.length === 0) throw new HttpError(400, 'No puedes dejar tu propio rol sin permisos');
    const updated = await prisma.role.update({ where: { id }, data: { description: d.description, permissions: d.permissions, name: role.isSystem ? undefined : d.name } });
    await audit(req, 'editar', 'rol', id, { name: updated.name, permissions: updated.permissions });
    res.json(updated);
  }),
);

adminOpsRouter.delete(
  '/roles/:id',
  rolesGuard,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
    if (!role) throw new HttpError(404, 'Rol no encontrado');
    if (role.isSystem) throw new HttpError(400, 'Los roles del sistema no se pueden eliminar');
    if (role._count.users > 0) throw new HttpError(400, 'Hay usuarios con este rol. Reasígnalos primero');
    await prisma.role.delete({ where: { id } });
    await audit(req, 'eliminar', 'rol', id, { name: role.name });
    res.json({ ok: true });
  }),
);

// ───────────── Usuarios ─────────────

const usersGuard = requirePermission('users.manage');

adminOpsRouter.get(
  '/users',
  usersGuard,
  asyncHandler(async (req, res) => {
    const { q, staff, page } = z
      .object({ q: z.string().optional(), staff: z.enum(['1']).optional(), page: z.coerce.number().int().min(1).default(1) })
      .parse(req.query);
    const where = {
      ...(q ? { OR: [{ email: { contains: q, mode: 'insensitive' as const } }, { name: { contains: q, mode: 'insensitive' as const } }] } : {}),
      ...(staff ? { roleId: { not: null } } : {}),
    };
    const [total, items] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * 30,
        take: 30,
        select: { id: true, name: true, email: true, phone: true, active: true, createdAt: true, roleId: true, role: { select: { name: true } }, _count: { select: { orders: true } } },
      }),
    ]);
    res.json({ items, total, pages: Math.max(1, Math.ceil(total / 30)) });
  }),
);

adminOpsRouter.post(
  '/users',
  usersGuard,
  asyncHandler(async (req, res) => {
    const d = z
      .object({
        name: z.string().trim().min(2),
        email: z.string().trim().toLowerCase().email(),
        phone: z.string().trim().optional(),
        password: z.string().min(8),
        roleId: z.string().nullish(),
      })
      .parse(req.body);
    const user = await prisma.user.create({
      data: { name: d.name, email: d.email, phone: d.phone, roleId: d.roleId || null, passwordHash: await bcrypt.hash(d.password, 10) },
    });
    await audit(req, 'crear', 'usuario', user.id, { email: user.email, roleId: user.roleId });
    res.status(201).json({ id: user.id });
  }),
);

adminOpsRouter.patch(
  '/users/:id',
  usersGuard,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const d = z
      .object({ roleId: z.string().nullish(), active: z.boolean().optional(), name: z.string().trim().min(2).optional(), password: z.string().min(8).optional() })
      .parse(req.body);
    if (id === req.user!.id && (d.active === false || d.roleId !== undefined)) {
      throw new HttpError(400, 'No puedes cambiar tu propio rol ni desactivarte');
    }
    const data: Record<string, unknown> = {};
    if (d.roleId !== undefined) data.roleId = d.roleId || null;
    if (d.active !== undefined) data.active = d.active;
    if (d.name) data.name = d.name;
    if (d.password) data.passwordHash = await bcrypt.hash(d.password, 10);
    const user = await prisma.user.update({ where: { id }, data });
    await audit(req, 'editar', 'usuario', id, { email: user.email, roleId: user.roleId, active: user.active });
    res.json({ ok: true });
  }),
);

// ───────────── Configuración ─────────────

const settingsGuard = requirePermission('settings.manage');

adminOpsRouter.get(
  '/settings',
  settingsGuard,
  asyncHandler(async (_req, res) => {
    const keys = Object.keys(settingSchemas) as SettingKey[];
    const entries = await Promise.all(keys.map(async (k) => [k, await getSetting(k)] as const));
    res.json(Object.fromEntries(entries));
  }),
);

// 'finance' se edita en /finance/settings con su propio permiso
const settingSchemas: Record<Exclude<SettingKey, 'finance'>, z.ZodTypeAny> = {
  store: z.object({
    name: z.string().min(1),
    tagline: z.string(),
    email: z.string(),
    phone: z.string(),
    whatsapp: z.string(),
    instagram: z.string(),
    address: z.string(),
    announcement: z.string(),
    pickupEnabled: z.boolean(),
    pickupAddress: z.string(),
  }),
  payments: z.object({
    wompi: z.boolean(),
    addi: z.boolean(),
    cod: z.boolean(),
    transfer: z.boolean(),
    addiMin: z.coerce.number().int().min(0),
    addiMax: z.coerce.number().int().min(0),
    codMax: z.coerce.number().int().min(0),
    transferInstructions: z.string(),
  }),
  home: z.object({ design: z.enum(['classic', 'rack']) }),
  wheel: z.object({
    enabled: z.boolean(),
    minPurchase: z.coerce.number().int().min(0),
    title: z.string().min(1),
    subtitle: z.string(),
    validDays: z.coerce.number().int().min(1).max(365),
  }),
  returns: z.object({
    enabled: z.boolean(),
    windowDays: z.coerce.number().int().min(1).max(365),
    allowCredit: z.boolean(),
    allowMoney: z.boolean(),
    allowExchange: z.boolean(),
    creditDays: z.coerce.number().int().min(1).max(730),
    policy: z.string(),
  }),
  whatsappBot: z.object({
    enabled: z.boolean(),
    greeting: z.string().trim().min(1).max(500),
    handoffMessage: z.string().trim().min(1).max(500),
    offHoursMessage: z.string().trim().max(500),
    hoursDays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
    hoursFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (usa HH:MM)'),
    hoursTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (usa HH:MM)'),
    // La lista del menú de WhatsApp admite 10 filas: 6 fijas y hasta 4 propias
    faqs: z.array(z.object({ title: z.string().trim().min(1).max(24), keywords: z.string().max(300), answer: z.string().trim().min(1).max(900) })).max(4, 'Máximo 4 preguntas frecuentes'),
    notify: z.boolean(),
    notifyCreated: z.boolean(),
    notifyPaid: z.boolean(),
    notifyShipped: z.boolean(),
    notifyDelivered: z.boolean(),
    notifyReturns: z.boolean(),
    templateLanguage: z.string().trim().min(2).max(10),
    templateCreated: z.string().trim().max(120),
    templatePaid: z.string().trim().max(120),
    templateShipped: z.string().trim().max(120),
    templateDelivered: z.string().trim().max(120),
    templateReturns: z.string().trim().max(120),
  }),
  newsletter: z.object({
    enabled: z.boolean(),
    title: z.string(),
    subtitle: z.string(),
    couponType: z.enum(['PERCENT', 'FIXED', 'FREE_SHIPPING']),
    couponValue: z.coerce.number().int().min(0),
    minSubtotal: z.coerce.number().int().min(0),
    validDays: z.coerce.number().int().min(1).max(365),
  }),
};

adminOpsRouter.put(
  '/settings/:key',
  settingsGuard,
  asyncHandler(async (req, res) => {
    const key = String(req.params.key) as keyof typeof settingSchemas;
    if (!(key in settingSchemas)) throw new HttpError(404, 'Configuración desconocida');
    const value = settingSchemas[key].parse(req.body);
    await setSetting(key, value);
    await audit(req, 'editar', 'configuración', key);
    res.json(await getSetting(key));
  }),
);

// ───────────── Registro de actividad ─────────────

adminOpsRouter.get(
  '/audit',
  requirePermission('audit.view'),
  asyncHandler(async (req, res) => {
    const page = z.coerce.number().int().min(1).default(1).parse(req.query.page);
    const [total, items] = await Promise.all([
      prisma.auditLog.count(),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
    ]);
    res.json({ items, total, pages: Math.max(1, Math.ceil(total / 50)) });
  }),
);

// ───────────── Subida de imágenes (Cloudinary, firma en servidor) ─────────────

adminOpsRouter.get(
  '/uploads/sign',
  requirePermission('products.manage', 'collections.manage', 'banners.manage', 'campaigns.manage', 'categories.manage'),
  asyncHandler(async (_req, res) => {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      return res.json({ enabled: false });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'thestrip';
    const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`).digest('hex');
    res.json({
      enabled: true,
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
    });
  }),
);
