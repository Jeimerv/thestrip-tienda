import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError } from '../http';
import { getSetting } from '../lib/settings';
import { loadPromoContext, publicProductInclude, serializeProduct } from '../lib/pricing';
import { addiEnabled } from '../payments/addi';
import { wompiEnabled } from '../payments/wompi';

export const catalogRouter = Router();

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'ÚNICA', 'UNICA'];
const sizeSort = (a: string, b: string) => {
  const ia = SIZE_ORDER.indexOf(a.toUpperCase());
  const ib = SIZE_ORDER.indexOf(b.toUpperCase());
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  const na = parseFloat(a);
  const nb = parseFloat(b);
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  return a.localeCompare(b);
};

// Configuración pública: datos de tienda, medios de pago habilitados y boletín
catalogRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const [store, payments, newsletter, wheel, returns, bot, home] = await Promise.all([
      getSetting('store'),
      getSetting('payments'),
      getSetting('newsletter'),
      getSetting('wheel'),
      getSetting('returns'),
      getSetting('whatsappBot'),
      getSetting('home'),
    ]);
    res.json({
      store,
      payments: {
        wompi: payments.wompi && wompiEnabled(),
        addi: payments.addi && addiEnabled(),
        cod: payments.cod,
        transfer: payments.transfer,
        addiMin: payments.addiMin,
        addiMax: payments.addiMax,
        codMax: payments.codMax,
        transferInstructions: payments.transferInstructions,
      },
      wheel: { enabled: wheel.enabled, minPurchase: wheel.minPurchase },
      returns: { enabled: returns.enabled, windowDays: returns.windowDays },
      whatsapp: { notify: bot.notify },
      home: { design: home.design },
      newsletter: {
        enabled: newsletter.enabled,
        title: newsletter.title,
        subtitle: newsletter.subtitle,
        couponType: newsletter.couponType,
        couponValue: newsletter.couponValue,
      },
    });
  }),
);

catalogRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const cats = await prisma.category.findMany({
      where: { active: true },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: { where: { active: true } } } } },
    });
    res.json(cats.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })));
  }),
);

catalogRouter.get(
  '/collections',
  asyncHandler(async (req, res) => {
    const featured = req.query.featured === '1';
    const cols = await prisma.collection.findMany({
      where: { active: true, ...(featured ? { featured: true } : {}) },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
    });
    res.json(cols);
  }),
);

catalogRouter.get(
  '/banners',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.banner.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }] }));
  }),
);

catalogRouter.get(
  '/shipping-zones',
  asyncHandler(async (_req, res) => {
    const zones = await prisma.shippingZone.findMany({ where: { active: true }, orderBy: [{ department: 'asc' }, { city: 'asc' }] });
    res.json(zones.map(({ id, name, department, city, price, freeOver, etaDays }) => ({ id, name, department, city, price, freeOver, etaDays })));
  }),
);

// Filtros disponibles (tallas, colores, rango de precios y grupos configurables)
catalogRouter.get(
  '/filters',
  asyncHandler(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const collection = typeof req.query.collection === 'string' ? req.query.collection : undefined;
    const productWhere: Prisma.ProductWhereInput = { active: true };
    if (category) productWhere.category = { OR: [{ slug: category }, { parent: { slug: category } }] };
    if (collection) productWhere.collections = { some: { slug: collection } };

    const [variants, agg, groups] = await Promise.all([
      prisma.variant.findMany({
        where: { active: true, product: productWhere },
        select: { size: true, color: true, colorHex: true },
        distinct: ['size', 'color'],
      }),
      prisma.product.aggregate({ where: productWhere, _min: { price: true }, _max: { price: true } }),
      prisma.filterGroup.findMany({ where: { active: true }, orderBy: { position: 'asc' } }),
    ]);

    const sizes = [...new Set(variants.map((v) => v.size).filter((s): s is string => !!s))].sort(sizeSort);
    const colorMap = new Map<string, string | null>();
    variants.forEach((v) => v.color && !colorMap.has(v.color) && colorMap.set(v.color, v.colorHex));
    res.json({
      sizes,
      colors: [...colorMap].map(([name, hex]) => ({ name, hex })),
      price: { min: agg._min.price ?? 0, max: agg._max.price ?? 0 },
      groups: groups.map((g) => ({ key: g.key, name: g.name, options: g.options })),
    });
  }),
);

const listQuery = z.object({
  q: z.string().trim().optional(),
  category: z.string().optional(),
  collection: z.string().optional(),
  sizes: z.string().optional(),
  colors: z.string().optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  offers: z.enum(['1']).optional(),
  featured: z.enum(['1']).optional(),
  sort: z.enum(['new', 'featured', 'price_asc', 'price_desc']).default('new'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

catalogRouter.get(
  '/products',
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const and: Prisma.ProductWhereInput[] = [{ active: true }];

    if (q.q) {
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { brand: { contains: q.q, mode: 'insensitive' } },
          { description: { contains: q.q, mode: 'insensitive' } },
          { tags: { has: q.q.toLowerCase() } },
        ],
      });
    }
    if (q.category) and.push({ category: { OR: [{ slug: q.category }, { parent: { slug: q.category } }] } });
    if (q.collection) {
      const col = await prisma.collection.findUnique({ where: { slug: q.collection } });
      if (!col || !col.active) throw new HttpError(404, 'Colección no encontrada');
      and.push({ OR: [{ collections: { some: { id: col.id } } }, ...(col.ruleTag ? [{ tags: { has: col.ruleTag } }] : [])] });
    }
    const sizes = q.sizes?.split(',').filter(Boolean);
    const colors = q.colors?.split(',').filter(Boolean);
    if (sizes?.length || colors?.length) {
      and.push({
        variants: {
          some: {
            active: true,
            stock: { gt: 0 },
            ...(sizes?.length ? { size: { in: sizes } } : {}),
            ...(colors?.length ? { color: { in: colors } } : {}),
          },
        },
      });
    }
    if (q.minPrice != null) and.push({ price: { gte: q.minPrice } });
    if (q.maxPrice != null) and.push({ price: { lte: q.maxPrice } });
    if (q.featured) and.push({ featured: true });

    // Filtros configurables: ?a_Material=Algodón
    for (const [key, raw] of Object.entries(req.query)) {
      if (!key.startsWith('a_') || typeof raw !== 'string') continue;
      const values = raw.split(',').filter(Boolean);
      if (values.length) and.push({ OR: values.map((v) => ({ attributes: { path: [key.slice(2)], equals: v } })) });
    }

    const ctx = await loadPromoContext();
    // "Ofertas": productos con precio de comparación o con promoción automática activa
    if (q.offers) {
      const offerOr: Prisma.ProductWhereInput[] = [{ comparePrice: { not: null } }];
      if (ctx.promos.length) {
        const hasAll = ctx.promos.some((p) => p.scope === 'ALL');
        if (hasAll) offerOr.push({});
        const catIds = ctx.promos.filter((p) => p.scope === 'CATEGORY' && p.targetId).map((p) => p.targetId!);
        if (catIds.length) offerOr.push({ categoryId: { in: catIds } });
        const ids = new Set<string>();
        ctx.collectionProducts.forEach((s) => s.forEach((id) => ids.add(id)));
        if (ids.size) offerOr.push({ id: { in: [...ids] } });
      }
      and.push({ OR: offerOr });
    }

    const where: Prisma.ProductWhereInput = { AND: and };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      q.sort === 'price_asc'
        ? [{ price: 'asc' }]
        : q.sort === 'price_desc'
          ? [{ price: 'desc' }]
          : q.sort === 'featured'
            ? [{ featured: 'desc' }, { createdAt: 'desc' }]
            : [{ createdAt: 'desc' }];

    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: publicProductInclude,
      }),
    ]);
    res.json({
      items: rows.map((p) => serializeProduct(p, ctx)),
      total,
      page: q.page,
      pageSize: q.pageSize,
      pages: Math.max(1, Math.ceil(total / q.pageSize)),
    });
  }),
);

catalogRouter.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const p = await prisma.product.findFirst({
      where: { slug: String(req.params.slug), active: true },
      include: publicProductInclude,
    });
    if (!p) throw new HttpError(404, 'Producto no encontrado');
    const ctx = await loadPromoContext();
    const related = await prisma.product.findMany({
      where: { active: true, id: { not: p.id }, ...(p.categoryId ? { categoryId: p.categoryId } : {}) },
      include: publicProductInclude,
      take: 4,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ product: serializeProduct(p, ctx), related: related.map((r) => serializeProduct(r, ctx)) });
  }),
);

catalogRouter.get(
  '/collections/:slug',
  asyncHandler(async (req, res) => {
    const c = await prisma.collection.findFirst({ where: { slug: String(req.params.slug), active: true } });
    if (!c) throw new HttpError(404, 'Colección no encontrada');
    res.json(c);
  }),
);

// Campañas web activas (para landing pages y cintas promocionales)
catalogRouter.get(
  '/campaigns',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const list = await prisma.campaign.findMany({
      where: { active: true, kind: 'WEB', AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
      orderBy: { createdAt: 'desc' },
      include: { collection: { select: { slug: true, name: true } } },
    });
    res.json(list);
  }),
);

catalogRouter.get(
  '/campaigns/:slug',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const c = await prisma.campaign.findFirst({
      where: {
        slug: String(req.params.slug),
        active: true,
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      include: { collection: { select: { slug: true, name: true } } },
    });
    if (!c) throw new HttpError(404, 'Campaña no encontrada');
    res.json(c);
  }),
);
