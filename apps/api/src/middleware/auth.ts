import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db';
import { env, isProd } from '../env';
import { HttpError } from '../http';
import { hasPermission } from '../permissions';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  roleName: string | null;
  permissions: string[];
  isStaff: boolean;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export const COOKIE_NAME = 'ts_token';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function signToken(userId: string) {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '7d' });
}

export function setAuthCookie(res: Response, userId: string) {
  res.cookie(COOKIE_NAME, signToken(userId), {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/' });
}

function readToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies?.[COOKIE_NAME];
}

/** Carga el usuario si hay sesión válida; si no, continúa como invitado. */
export const loadUser: RequestHandler = async (req, _res, next) => {
  try {
    const token = readToken(req);
    if (!token) return next();
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { role: true } });
    if (user && user.active) {
      req.user = {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        roleName: user.role?.name ?? null,
        permissions: user.role?.permissions ?? [],
        isStaff: !!user.role && user.role.permissions.length > 0,
      };
    }
  } catch {
    // token inválido o vencido: se trata como invitado
  }
  next();
};

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Debes iniciar sesión'));
  next();
}

export function requirePermission(...needed: string[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Debes iniciar sesión'));
    if (!req.user.isStaff) return next(new HttpError(403, 'No tienes acceso al panel'));
    const ok = needed.some((p) => hasPermission(req.user!.permissions, p));
    if (!ok) return next(new HttpError(403, 'No tienes permiso para esta acción'));
    next();
  };
}
