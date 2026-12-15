import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';

/** Registra una acción administrativa. Nunca debe romper la petición principal. */
export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId?: string | null,
  meta?: Prisma.InputJsonValue,
) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        userName: req.user?.name,
        action,
        entity,
        entityId: entityId ?? undefined,
        meta,
      },
    });
  } catch (e) {
    console.error('audit error', e);
  }
}
