import type { Router } from 'express';
import type { ZodTypeAny } from 'zod';
import { asyncHandler, HttpError } from '../../http';
import { audit } from '../../lib/audit';
import { requirePermission } from '../../middleware/auth';

interface CrudConfig {
  path: string;
  /** permiso requerido (lectura y escritura) */
  perm: string;
  entity: string;
  /** delegado de Prisma, p. ej. () => prisma.category */
  model: () => any;
  create: ZodTypeAny;
  update?: ZodTypeAny;
  orderBy?: unknown;
  include?: unknown;
  /** transforma el cuerpo validado antes de guardar */
  prepare?: (data: any, mode: 'create' | 'update') => Promise<any> | any;
}

/** Registra GET (lista), POST, PUT /:id y DELETE /:id con permisos y registro de auditoría. */
export function crudRoutes(router: Router, cfg: CrudConfig) {
  const guard = requirePermission(cfg.perm);

  router.get(
    cfg.path,
    guard,
    asyncHandler(async (_req, res) => {
      res.json(await cfg.model().findMany({ orderBy: cfg.orderBy, include: cfg.include }));
    }),
  );

  router.post(
    cfg.path,
    guard,
    asyncHandler(async (req, res) => {
      let data = cfg.create.parse(req.body);
      if (cfg.prepare) data = await cfg.prepare(data, 'create');
      const row = await cfg.model().create({ data });
      await audit(req, 'crear', cfg.entity, row.id, { name: row.name ?? row.code ?? row.title });
      res.status(201).json(row);
    }),
  );

  router.put(
    `${cfg.path}/:id`,
    guard,
    asyncHandler(async (req, res) => {
      let data = (cfg.update ?? cfg.create).parse(req.body);
      if (cfg.prepare) data = await cfg.prepare(data, 'update');
      const row = await cfg.model().update({ where: { id: String(req.params.id) }, data });
      await audit(req, 'editar', cfg.entity, row.id, { name: row.name ?? row.code ?? row.title });
      res.json(row);
    }),
  );

  router.delete(
    `${cfg.path}/:id`,
    guard,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const existing = await cfg.model().findUnique({ where: { id } });
      if (!existing) throw new HttpError(404, 'Registro no encontrado');
      await cfg.model().delete({ where: { id } });
      await audit(req, 'eliminar', cfg.entity, id, { name: existing.name ?? existing.code ?? existing.title });
      res.json({ ok: true });
    }),
  );
}
