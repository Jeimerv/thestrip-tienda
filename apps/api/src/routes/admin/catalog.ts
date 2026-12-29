import crypto from 'crypto';
import { Router, type Request } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db';
import { asyncHandler, HttpError, slugify } from '../../http';
import { audit } from '../../lib/audit';
import { requirePermission } from '../../middleware/auth';
import { hasPermission } from '../../permissions';
import { crudRoutes } from './crud';

export const adminCatalogRouter = Router();

const nullableStr = z.string().trim().nullish().transform((v) => (v ? v : null));
const intNullable = z.coerce.number().int().min(0).nullish().transform((v) => v ?? null);

async function uniqueSlug(model: 'product' | 'category' | 'collection' | 'campaign', base: string, ignoreId?: string) {
  const root = slugify(base) || 'item';
  let slug = root;
  for (let i = 2; i < 50; i++) {
    const found = await (prisma[model] as any).findUnique({ where: { slug } });
    if (!found || found.id === ignoreId) return slug;
    slug = `${root}-${i}`;
  }
  return `${root}-${crypto.randomBytes(2).toString('hex')}`;
}
export { uniqueSlug };

// ───────────── Categorías ─────────────

const categorySchema = z.object({
  name: z.string().trim().min(2),
  slug: z.string().trim().optional(),
  description: nullableStr,
  image: nullableStr,
  position: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
  parentId: nullableStr,
});

crudRoutes(adminCatalogRouter, {
  path: '/categories',
  perm: 'categories.manage',
  entity: 'categoría',
  model: () => prisma.category,
  create: categorySchema,
  orderBy: [{ position: 'asc' }, { name: 'asc' }],
  include: { _count: { select: { products: true } } },
  prepare: async (d: z.infer<typeof categorySchema>, mode) => ({ ...d, slug: d.slug ? slugify(d.slug) : await uniqueSlug('category', d.name) }),
});

// ───────────── Filtros configurables ─────────────

const filterSchema = z.object({
  name: z.string().trim().min(2),
  key: z.string().trim().min(2).max(40),
  options: z.array(z.string().trim().min(1)).default([]),
  position: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
});

crudRoutes(adminCatalogRouter, {
  path: '/filters',
  perm: 'filters.manage',
  entity: 'filtro',
  model: () => prisma.filterGroup,
  create: filterSchema,
  orderBy: { position: 'asc' },
});

// ───────────── Colecciones ─────────────

const collectionSchema = z.object({
  name: z.string().trim().min(2),
  slug: z.string().trim().optional(),
  description: nullableStr,
  image: nullableStr,
  featured: z.boolean().default(false),
  active: z.boolean().default(true),
  position: z.coerce.number().int().default(0),
  ruleTag: nullableStr,
  productIds: z.array(z.string()).default([]),
});

const collectionGuard = requirePermission('collections.manage');

adminCatalogRouter.get(
  '/collections',
  collectionGuard,
  asyncHandler(async (_req, res) => {
    const rows = await prisma.collection.findMany({
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      include: { products: { select: { id: true, name: true } } },
    });
    res.json(rows.map(({ products, ...c }) => ({ ...c, productIds: products.map((p) => p.id), products })));
  }),
);

adminCatalogRouter.post(
  '/collections',
  collectionGuard,
  asyncHandler(async (req, res) => {
    const { productIds, slug, ...d } = collectionSchema.parse(req.body);
    const row = await prisma.collection.create({
      data: { ...d, slug: slug ? slugify(slug) : await uniqueSlug('collection', d.name), products: { connect: productIds.map((id) => ({ id })) } },
    });
    await audit(req, 'crear', 'colección', row.id, { name: row.name });
    res.status(201).json(row);
  }),
);

adminCatalogRouter.put(
  '/collections/:id',
  collectionGuard,
  asyncHandler(async (req, res) => {
    const { productIds, slug, ...d } = collectionSchema.parse(req.body);
    const id = String(req.params.id);
    const row = await prisma.collection.update({
      where: { id },
      data: { ...d, slug: slug ? slugify(slug) : undefined, products: { set: productIds.map((pid) => ({ id: pid })) } },
    });
    await audit(req, 'editar', 'colección', row.id, { name: row.name });
    res.json(row);
  }),
);

adminCatalogRouter.delete(
  '/collections/:id',
  collectionGuard,
  asyncHandler(async (req, res) => {
    const row = await prisma.collection.delete({ where: { id: String(req.params.id) } });
    await audit(req, 'eliminar', 'colección', row.id, { name: row.name });
    res.json({ ok: true });
  }),
);

// ───────────── Productos ─────────────

const variantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().optional(),
  size: nullableStr,
  color: nullableStr,
  colorHex: nullableStr,
  price: intNullable,
  stock: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).default(3),
  active: z.boolean().default(true),
});

const productSchema = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre'),
  slug: z.string().trim().optional(),
  description: z.string().default(''),
  brand: nullableStr,
  categoryId: nullableStr,
  price: z.coerce.number().int().min(0),
  comparePrice: intNullable,
  // undefined = no tocar
  cost: z.coerce.number().int().min(0).nullish(),
  tags: z.array(z.string().trim().toLowerCase().min(1)).default([]),
  attributes: z.record(z.string(), z.string()).default({}),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  collectionIds: z.array(z.string()).default([]),
  images: z.array(z.object({ url: z.string().trim().min(1), alt: nullableStr })).default([]),
  variants: z.array(variantSchema).min(1, 'Agrega al menos una variante'),
});

const productInclude = {
  images: { orderBy: { position: 'asc' } },
  variants: { orderBy: [{ size: 'asc' }, { color: 'asc' }] },
  category: { select: { id: true, name: true } },
  collections: { select: { id: true, name: true } },
} satisfies Prisma.ProductInclude;

const productGuard = requirePermission('products.manage', 'inventory.manage');

const canSeeCost = (req: Request) => hasPermission(req.user!.permissions, 'finance.manage');

function makeSku(slug: string, size?: string | null, color?: string | null) {
  const part = (s?: string | null) => (s ? slugify(s).toUpperCase().slice(0, 6) : '');
  return [slug.toUpperCase().replace(/-/g, '').slice(0, 8), part(size), part(color), crypto.randomBytes(2).toString('hex').toUpperCase()]
    .filter(Boolean)
    .join('-');
}

adminCatalogRouter.get(
  '/products',
  productGuard,
  asyncHandler(async (req, res) => {
    const { q, categoryId, status, page, pageSize } = z
      .object({
        q: z.string().optional(),
        categoryId: z.string().optional(),
        status: z.enum(['active', 'inactive']).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);
    const where: Prisma.ProductWhereInput = {
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } }] } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(status ? { active: status === 'active' } : {}),
    };
    const [total, items] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { ...productInclude, images: { orderBy: { position: 'asc' }, take: 1 } },
      }),
    ]);
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) });
  }),
);

adminCatalogRouter.get(
  '/products/:id',
  productGuard,
  asyncHandler(async (req, res) => {
    const p = await prisma.product.findUnique({ where: { id: String(req.params.id) }, include: productInclude, omit: { cost: !canSeeCost(req) } });
    if (!p) throw new HttpError(404, 'Producto no encontrado');
    res.json(p);
  }),
);

adminCatalogRouter.post(
  '/products',
  requirePermission('products.manage'),
  asyncHandler(async (req, res) => {
    const d = productSchema.parse(req.body);
    const slug = d.slug ? await uniqueSlug('product', d.slug) : await uniqueSlug('product', d.name);
    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          name: d.name,
          slug,
          description: d.description,
          brand: d.brand,
          categoryId: d.categoryId,
          price: d.price,
          comparePrice: d.comparePrice,
          cost: canSeeCost(req) ? d.cost : undefined,
          tags: d.tags,
          attributes: d.attributes,
          active: d.active,
          featured: d.featured,
          collections: { connect: d.collectionIds.map((id) => ({ id })) },
          images: { create: d.images.map((img, i) => ({ url: img.url, alt: img.alt, position: i })) },
          variants: {
            create: d.variants.map((v) => ({
              sku: v.sku || makeSku(slug, v.size, v.color),
              size: v.size,
              color: v.color,
              colorHex: v.colorHex,
              price: v.price,
              stock: v.stock,
              lowStockAt: v.lowStockAt,
              active: v.active,
            })),
          },
        },
        include: { variants: true },
      });
      const initial = p.variants.filter((v) => v.stock > 0);
      if (initial.length) {
        await tx.inventoryMovement.createMany({
          data: initial.map((v) => ({ variantId: v.id, delta: v.stock, stockAfter: v.stock, reason: 'INITIAL', userId: req.user!.id, note: 'Stock inicial' })),
        });
      }
      return p;
    });
    await audit(req, 'crear', 'producto', product.id, { name: product.name });
    res.status(201).json(product);
  }),
);

adminCatalogRouter.put(
  '/products/:id',
  requirePermission('products.manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const d = productSchema.parse(req.body);
    const current = await prisma.product.findUnique({ where: { id }, include: { variants: true } });
    if (!current) throw new HttpError(404, 'Producto no encontrado');
    const slug = d.slug && d.slug !== current.slug ? await uniqueSlug('product', d.slug, id) : current.slug;

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          name: d.name,
          slug,
          description: d.description,
          brand: d.brand,
          categoryId: d.categoryId,
          price: d.price,
          comparePrice: d.comparePrice,
          cost: canSeeCost(req) ? d.cost : undefined,
          tags: d.tags,
          attributes: d.attributes,
          active: d.active,
          featured: d.featured,
          collections: { set: d.collectionIds.map((cid) => ({ id: cid })) },
        },
      });
      await tx.productImage.deleteMany({ where: { productId: id } });
      if (d.images.length) {
        await tx.productImage.createMany({ data: d.images.map((img, i) => ({ productId: id, url: img.url, alt: img.alt, position: i })) });
      }

      const keepIds = new Set<string>();
      for (const v of d.variants) {
        if (v.id && current.variants.some((cv) => cv.id === v.id)) {
          keepIds.add(v.id);
          // El stock de variantes existentes solo cambia desde Inventario (queda trazabilidad)
          await tx.variant.update({
            where: { id: v.id },
            data: { sku: v.sku || undefined, size: v.size, color: v.color, colorHex: v.colorHex, price: v.price, lowStockAt: v.lowStockAt, active: v.active },
          });
        } else {
          const created = await tx.variant.create({
            data: {
              productId: id,
              sku: v.sku || makeSku(slug, v.size, v.color),
              size: v.size,
              color: v.color,
              colorHex: v.colorHex,
              price: v.price,
              stock: v.stock,
              lowStockAt: v.lowStockAt,
              active: v.active,
            },
          });
          keepIds.add(created.id);
          if (v.stock > 0) {
            await tx.inventoryMovement.create({
              data: { variantId: created.id, delta: v.stock, stockAfter: v.stock, reason: 'INITIAL', userId: req.user!.id, note: 'Stock inicial' },
            });
          }
        }
      }
      // Variantes quitadas del formulario: se desactivan (conservan historial de pedidos)
      const removed = current.variants.filter((cv) => !keepIds.has(cv.id)).map((cv) => cv.id);
      if (removed.length) await tx.variant.updateMany({ where: { id: { in: removed } }, data: { active: false } });
    });

    await audit(req, 'editar', 'producto', id, { name: d.name });
    res.json(await prisma.product.findUnique({ where: { id }, include: productInclude }));
  }),
);

adminCatalogRouter.delete(
  '/products/:id',
  requirePermission('products.manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const p = await prisma.product.delete({ where: { id } });
    await audit(req, 'eliminar', 'producto', id, { name: p.name });
    res.json({ ok: true });
  }),
);

// Acciones en lote: activar / desactivar / destacar
adminCatalogRouter.post(
  '/products/bulk',
  requirePermission('products.manage'),
  asyncHandler(async (req, res) => {
    const { ids, action } = z.object({ ids: z.array(z.string()).min(1), action: z.enum(['activate', 'deactivate', 'feature', 'unfeature']) }).parse(req.body);
    const data =
      action === 'activate' ? { active: true } : action === 'deactivate' ? { active: false } : { featured: action === 'feature' };
    const r = await prisma.product.updateMany({ where: { id: { in: ids } }, data });
    await audit(req, `lote:${action}`, 'producto', null, { count: r.count });
    res.json({ updated: r.count });
  }),
);
