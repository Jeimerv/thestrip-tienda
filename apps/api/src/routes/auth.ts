import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError } from '../http';
import { clearAuthCookie, requireAuth, setAuthCookie, type AuthUser } from '../middleware/auth';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Escribe tu nombre'),
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  phone: z.string().trim().optional(),
  password: z.string().min(8, 'La contraseña debe tener mínimo 8 caracteres'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

function publicUser(u: AuthUser | undefined) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    phone: u.phone,
    roleName: u.roleName,
    isStaff: u.isStaff,
    permissions: u.isStaff ? u.permissions : [],
  };
}

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);
    const exists = await prisma.user.findUnique({ where: { email: data.email } });
    if (exists) throw new HttpError(409, 'Ya existe una cuenta con ese correo');
    const user = await prisma.user.create({
      data: { name: data.name, email: data.email, phone: data.phone, passwordHash: await bcrypt.hash(data.password, 10) },
    });
    setAuthCookie(res, user.id);
    res.status(201).json({ user: { id: user.id, email: user.email, name: user.name, phone: user.phone, roleName: null, isStaff: false, permissions: [] } });
  }),
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
    const ok = user && user.active && (await bcrypt.compare(password, user.passwordHash));
    if (!user || !ok) throw new HttpError(401, 'Correo o contraseña incorrectos');
    setAuthCookie(res, user.id);
    const perms = user.role?.permissions ?? [];
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        roleName: user.role?.name ?? null,
        isStaff: perms.length > 0,
        permissions: perms,
      },
    });
  }),
);

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

authRouter.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = z
      .object({ name: z.string().trim().min(2).optional(), phone: z.string().trim().optional(), password: z.string().min(8).optional(), currentPassword: z.string().optional() })
      .parse(req.body);
    const update: { name?: string; phone?: string; passwordHash?: string } = {};
    if (data.name) update.name = data.name;
    if (data.phone !== undefined) update.phone = data.phone;
    if (data.password) {
      const me = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
      if (!data.currentPassword || !(await bcrypt.compare(data.currentPassword, me.passwordHash))) {
        throw new HttpError(400, 'La contraseña actual no es correcta');
      }
      update.passwordHash = await bcrypt.hash(data.password, 10);
    }
    await prisma.user.update({ where: { id: req.user!.id }, data: update });
    res.json({ ok: true });
  }),
);

// ───────────── Direcciones del cliente ─────────────

const addressSchema = z.object({
  label: z.string().trim().default('Casa'),
  recipient: z.string().trim().min(2),
  phone: z.string().trim().min(7),
  department: z.string().trim().min(2),
  city: z.string().trim().min(2),
  line1: z.string().trim().min(4),
  line2: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  isDefault: z.boolean().default(false),
});

authRouter.get(
  '/addresses',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await prisma.address.findMany({ where: { userId: req.user!.id }, orderBy: [{ isDefault: 'desc' }, { label: 'asc' }] }));
  }),
);

authRouter.post(
  '/addresses',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = addressSchema.parse(req.body);
    if (data.isDefault) await prisma.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    res.status(201).json(await prisma.address.create({ data: { ...data, userId: req.user!.id } }));
  }),
);

authRouter.delete(
  '/addresses/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.address.deleteMany({ where: { id: String(req.params.id), userId: req.user!.id } });
    res.json({ ok: true });
  }),
);
