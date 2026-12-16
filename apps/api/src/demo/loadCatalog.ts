import { prisma } from '../db';
import catalog from './catalog.json';

const FLAG = 'demoCatalog';

/**
 * Carga la mercancía de demostración UNA sola vez (queda marcada en la tabla Setting).
 * Si luego borras o editas productos desde el panel, no se vuelven a crear.
 * Todos llevan la etiqueta "demo" para identificarlos antes de vender de verdad.
 */
export async function loadDemoCatalog(log: (msg: string) => void = console.log) {
  if (await prisma.setting.findUnique({ where: { key: FLAG } })) return;

  const categoryIds = new Map<string, string>();
  for (const c of catalog.categories) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: { slug: c.slug, name: c.name, position: c.position, image: c.image },
    });
    categoryIds.set(c.slug, row.id);
  }

  for (const [position, f] of catalog.filters.entries()) {
    await prisma.filterGroup.upsert({ where: { key: f.key }, update: {}, create: { ...f, position } });
  }

  for (const [position, c] of catalog.collections.entries()) {
    await prisma.collection.upsert({ where: { slug: c.slug }, update: {}, create: { ...c, position, featured: true } });
  }

  let created = 0;
  // Se insertan en orden inverso para que "Más nuevos" muestre primero camisetas y hoodies
  for (const p of [...catalog.products].reverse()) {
    if (await prisma.product.findUnique({ where: { slug: p.slug }, select: { id: true } })) continue;
    const product = await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        categoryId: categoryIds.get(p.category),
        price: p.price,
        comparePrice: p.comparePrice,
        tags: p.tags,
        attributes: p.attributes as Record<string, string>,
        featured: p.featured,
        images: { create: p.images.map((url, position) => ({ url, alt: p.name, position })) },
        variants: { create: p.variants },
      },
      include: { variants: true },
    });
    await prisma.inventoryMovement.createMany({
      data: product.variants
        .filter((v) => v.stock > 0)
        .map((v) => ({ variantId: v.id, delta: v.stock, stockAfter: v.stock, reason: 'INITIAL' as const, note: 'Catálogo de demostración' })),
    });
    created++;
  }

  await prisma.setting.create({ data: { key: FLAG, value: { loadedAt: new Date().toISOString(), products: created } } });
  log(`✔ Catálogo de demostración cargado: ${created} productos`);
}
