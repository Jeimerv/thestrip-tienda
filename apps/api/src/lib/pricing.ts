import type { Coupon, Prisma, Promotion } from '@prisma/client';
import { prisma, type Db } from '../db';
import { HttpError } from '../http';

// ───────────── Promociones automáticas ─────────────

export interface PromoContext {
  promos: Promotion[];
  collectionProducts: Map<string, Set<string>>;
}

export async function loadPromoContext(db: Db = prisma): Promise<PromoContext> {
  const now = new Date();
  const all = await db.promotion.findMany({ where: { active: true } });
  const promos = all.filter((p) => (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt >= now));
  const collectionProducts = new Map<string, Set<string>>();
  const colIds = promos.filter((p) => p.scope === 'COLLECTION' && p.targetId).map((p) => p.targetId!);
  if (colIds.length) {
    const cols = await db.collection.findMany({
      where: { id: { in: colIds } },
      include: { products: { select: { id: true } } },
    });
    for (const c of cols) {
      const set = new Set(c.products.map((p) => p.id));
      if (c.ruleTag) {
        const tagged = await db.product.findMany({ where: { tags: { has: c.ruleTag } }, select: { id: true } });
        tagged.forEach((t) => set.add(t.id));
      }
      collectionProducts.set(c.id, set);
    }
  }
  return { promos, collectionProducts };
}

export function promoPercent(ctx: PromoContext, productId: string, categoryId: string | null): number {
  let best = 0;
  for (const p of ctx.promos) {
    const applies =
      p.scope === 'ALL' ||
      (p.scope === 'CATEGORY' && !!p.targetId && p.targetId === categoryId) ||
      (p.scope === 'COLLECTION' && !!p.targetId && !!ctx.collectionProducts.get(p.targetId)?.has(productId));
    if (applies) best = Math.max(best, p.percentOff);
  }
  return best;
}

export const applyPercent = (price: number, pct: number) => (pct > 0 ? Math.round((price * (100 - pct)) / 100) : price);

// ───────────── Serialización pública de productos ─────────────

export const publicProductInclude = {
  images: { orderBy: { position: 'asc' } },
  variants: { where: { active: true }, orderBy: [{ size: 'asc' }, { color: 'asc' }] },
  category: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ProductInclude;

export type PublicProduct = Prisma.ProductGetPayload<{ include: typeof publicProductInclude }>;

export function serializeProduct(p: PublicProduct, ctx: PromoContext) {
  const pct = promoPercent(ctx, p.id, p.categoryId);
  const variants = p.variants.map((v) => {
    const base = v.price ?? p.price;
    return {
      id: v.id,
      sku: v.sku,
      size: v.size,
      color: v.color,
      colorHex: v.colorHex,
      basePrice: base,
      price: applyPercent(base, pct),
      stock: v.stock,
    };
  });
  const finals = variants.map((v) => v.price);
  const bases = variants.map((v) => v.basePrice);
  const price = finals.length ? Math.min(...finals) : applyPercent(p.price, pct);
  const baseMin = bases.length ? Math.min(...bases) : p.price;
  let comparePrice: number | null = null;
  if (pct > 0) comparePrice = baseMin;
  else if (p.comparePrice && p.comparePrice > price) comparePrice = p.comparePrice;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    brand: p.brand,
    tags: p.tags,
    attributes: (p.attributes ?? {}) as Record<string, string>,
    featured: p.featured,
    category: p.category,
    images: p.images.map((i) => ({ url: i.url, alt: i.alt })),
    variants,
    price,
    comparePrice,
    discountPercent: comparePrice ? Math.round((1 - price / comparePrice) * 100) : 0,
    inStock: variants.some((v) => v.stock > 0),
    createdAt: p.createdAt,
  };
}

// ───────────── Cotización de carrito ─────────────

export const norm = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export interface QuoteInput {
  items: { variantId: string; qty: number }[];
  couponCode?: string;
  email?: string;
  method: 'DELIVERY' | 'PICKUP';
  department?: string;
  city?: string;
}

export interface QuoteLine {
  variantId: string;
  productId: string;
  name: string;
  sku: string;
  size: string | null;
  color: string | null;
  image: string | null;
  unitPrice: number;
  basePrice: number;
  qty: number;
  lineTotal: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  coupon: { id: string; code: string; type: string; description: string | null } | null;
  freeShipping: boolean;
  eta: string | null;
  shippingAvailable: boolean;
  couponError?: string;
  shippingError?: string;
  issues: string[];
}

export function couponProblem(c: Coupon | null, subtotal: number, email?: string): string | null {
  if (!c || !c.active) return 'El cupón no existe o no está activo';
  const now = new Date();
  if (c.startsAt && c.startsAt > now) return 'El cupón aún no está vigente';
  if (c.endsAt && c.endsAt < now) return 'El cupón ya venció';
  if (c.maxUses != null && c.usedCount >= c.maxUses) return 'El cupón ya alcanzó su límite de usos';
  if (subtotal < c.minSubtotal) return `Este cupón aplica desde $${c.minSubtotal.toLocaleString('es-CO')} en compras`;
  if (c.email && norm(c.email) !== norm(email)) return 'Este cupón es personal y está asociado a otro correo';
  return null;
}

/**
 * Calcula precios reales a partir de la base de datos (nunca confía en precios del cliente).
 * strict = true lanza error ante cualquier problema (se usa al crear el pedido).
 */
export async function buildQuote(db: Db, input: QuoteInput, strict = false): Promise<Quote> {
  const issues: string[] = [];
  const merged = new Map<string, number>();
  for (const it of input.items) merged.set(it.variantId, (merged.get(it.variantId) ?? 0) + it.qty);

  const variants = merged.size
    ? await db.variant.findMany({
        where: { id: { in: [...merged.keys()] } },
        include: { product: { include: { images: { orderBy: { position: 'asc' }, take: 1 } } } },
      })
    : [];
  const ctx = await loadPromoContext(db);

  const lines: QuoteLine[] = [];
  for (const [variantId, qty] of merged) {
    const v = variants.find((x) => x.id === variantId);
    if (!v || !v.active || !v.product.active) {
      issues.push('Un producto de tu carrito ya no está disponible');
      continue;
    }
    const label = `${v.product.name}${v.size ? ' (' + v.size + ')' : ''}`;
    if (v.stock < 1) {
      issues.push(`${label} está agotado`);
      continue;
    }
    if (v.stock < qty) {
      issues.push(`Solo quedan ${v.stock} unidades de ${label}`);
      continue;
    }
    const pct = promoPercent(ctx, v.productId, v.product.categoryId);
    const base = v.price ?? v.product.price;
    const unit = applyPercent(base, pct);
    lines.push({
      variantId: v.id,
      productId: v.productId,
      name: v.product.name,
      sku: v.sku,
      size: v.size,
      color: v.color,
      image: v.product.images[0]?.url ?? null,
      unitPrice: unit,
      basePrice: base,
      qty,
      lineTotal: unit * qty,
    });
  }
  if (strict && issues.length) throw new HttpError(409, issues[0]);

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

  // Cupón
  let coupon: Quote['coupon'] = null;
  let discount = 0;
  let couponFreeShipping = false;
  let couponError: string | undefined;
  const code = input.couponCode?.trim().toUpperCase();
  if (code) {
    const c = await db.coupon.findUnique({ where: { code } });
    const problem = couponProblem(c, subtotal, input.email);
    if (problem) {
      couponError = problem;
      if (strict) throw new HttpError(400, problem);
    } else if (c) {
      coupon = { id: c.id, code: c.code, type: c.type, description: c.description };
      if (c.type === 'PERCENT') discount = Math.floor((subtotal * Math.min(c.value, 100)) / 100);
      else if (c.type === 'FIXED') discount = Math.min(c.value, subtotal);
      else couponFreeShipping = true;
    }
  }

  // Domicilio
  let shipping = 0;
  let eta: string | null = null;
  let shippingAvailable = true;
  let shippingError: string | undefined;
  let freeShipping = false;
  if (input.method === 'DELIVERY') {
    const zones = await db.shippingZone.findMany({ where: { active: true } });
    const dep = norm(input.department);
    const city = norm(input.city);
    const zone =
      zones.find((z) => norm(z.department) === dep && z.city && norm(z.city) === city) ??
      zones.find((z) => norm(z.department) === dep && !z.city) ??
      zones.find((z) => z.department === '*');
    if (!input.department || !input.city) {
      shippingAvailable = false;
    } else if (!zone) {
      shippingAvailable = false;
      shippingError = 'Aún no tenemos cobertura de domicilio en esa ciudad';
      if (strict) throw new HttpError(400, shippingError);
    } else {
      eta = zone.etaDays;
      const net = subtotal - discount;
      freeShipping = couponFreeShipping || (zone.freeOver != null && net >= zone.freeOver);
      shipping = freeShipping ? 0 : zone.price;
    }
  } else {
    eta = 'Disponible para retiro en 24 horas';
  }

  return {
    lines,
    subtotal,
    discount,
    shipping,
    total: Math.max(0, subtotal - discount) + shipping,
    coupon,
    freeShipping,
    eta,
    shippingAvailable,
    couponError,
    shippingError,
    issues,
  };
}
