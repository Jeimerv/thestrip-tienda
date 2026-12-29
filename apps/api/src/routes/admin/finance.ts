import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db';
import { asyncHandler } from '../../http';
import { audit } from '../../lib/audit';
import { addDays, dayKey, daysBetween, financeReport, occurrences } from '../../lib/finance';
import { getSetting, setSetting } from '../../lib/settings';
import { requirePermission } from '../../middleware/auth';
import { crudRoutes } from './crud';

export const adminFinanceRouter = Router();
const guard = requirePermission('finance.manage');

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/, 'Usa una fecha válida')
  .transform((s) => s.slice(0, 10))
  .refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s), 'Usa una fecha válida');
const asDate = dateStr.transform((s) => new Date(s));

adminFinanceRouter.get(
  '/finance/report',
  guard,
  asyncHandler(async (req, res) => {
    const { from, to } = z
      .object({ from: dateStr, to: dateStr })
      .refine((d) => d.from <= d.to, 'La fecha inicial debe ser anterior a la final')
      .refine((d) => daysBetween(d.from, d.to) <= 731, 'Elige un rango de máximo 2 años')
      .parse(req.query);
    const days = daysBetween(from, to);
    const [now, before] = await Promise.all([financeReport(from, to), financeReport(addDays(from, -days), addDays(from, -1))]);
    res.json({ from, to, days, ...now, previous: before.totals });
  }),
);

// Catálogo con costo y existencias: alimenta la pestaña de costos y el simulador
adminFinanceRouter.get(
  '/finance/products',
  guard,
  asyncHandler(async (_req, res) => {
    const rows = await prisma.product.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, price: true, cost: true, active: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
        variants: { where: { active: true }, select: { stock: true, price: true } },
      },
    });
    res.json(
      rows.map(({ images, variants, ...p }) => ({
        ...p,
        image: images[0]?.url ?? null,
        stock: variants.reduce((s, v) => s + v.stock, 0),
        stockValue: variants.reduce((s, v) => s + v.stock * (v.price ?? p.price), 0),
      })),
    );
  }),
);

adminFinanceRouter.put(
  '/finance/costs',
  guard,
  asyncHandler(async (req, res) => {
    const { items } = z.object({ items: z.array(z.object({ id: z.string(), cost: z.number().int().min(0).max(1_000_000_000).nullable() })).min(1).max(500) }).parse(req.body);
    await prisma.$transaction(items.map((i) => prisma.product.update({ where: { id: i.id }, data: { cost: i.cost }, select: { id: true } })));
    await audit(req, 'editar costos', 'producto', null, { count: items.length });
    res.json({ updated: items.length });
  }),
);

const pct = z.number().min(0).max(100);
const settingsSchema = z.object({ goal: z.number().int().min(0).max(2_000_000_000), wompiPct: pct, wompiFixed: z.number().int().min(0).max(1_000_000), addiPct: pct });

adminFinanceRouter.get(
  '/finance/settings',
  guard,
  asyncHandler(async (_req, res) => {
    const today = dayKey(new Date());
    const monthEnd = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const [cfg, expenses] = await Promise.all([getSetting('finance'), prisma.expense.findMany()]);
    // Gastos fijos vigentes: los que volverán a cobrarse en los próximos 31 días
    const monthlyFixed = expenses.filter((e) => e.monthly && occurrences(e, today, addDays(today, 30)).length).reduce((s, e) => s + e.amount, 0);
    // Gastos ya programados que faltan por caer este mes
    const pendingThisMonth = expenses.reduce((s, e) => s + e.amount * occurrences(e, addDays(today, 1), monthEnd).length, 0);
    res.json({ ...cfg, monthlyFixed, pendingThisMonth });
  }),
);

adminFinanceRouter.put(
  '/finance/settings',
  guard,
  asyncHandler(async (req, res) => {
    const d = settingsSchema.parse(req.body);
    await setSetting('finance', d);
    await audit(req, 'editar', 'metas y comisiones', null, d);
    res.json(d);
  }),
);

crudRoutes(adminFinanceRouter, {
  path: '/expenses',
  perm: 'finance.manage',
  entity: 'gasto',
  model: () => prisma.expense,
  create: z.object({
    name: z.string().trim().min(2, 'Escribe en qué gastaste').max(120),
    category: z.string().trim().min(1, 'Elige una categoría').max(60),
    amount: z.coerce.number().int().min(1, 'Escribe el valor').max(2_000_000_000),
    date: asDate,
    monthly: z.boolean().default(false),
    endsAt: asDate.nullish().transform((v) => v ?? null),
    notes: z.string().trim().max(500).nullish().transform((v) => v || null),
  }),
  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
});
