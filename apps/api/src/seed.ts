/**
 * Datos iniciales: roles, administrador, categorías, colecciones, filtros, productos de ejemplo,
 * zonas de domicilio, cupón, banners y campaña. Es idempotente: puedes ejecutarlo varias veces.
 *   Desarrollo:  npm run seed
 *   Producción:  npm run seed:prod   (solo roles + admin + configuración con SEED_MINIMAL=1)
 */
import { ensureBaseData } from './bootstrap';
import { prisma } from './db';
import { slugify } from './http';

const COLORS = {
  Negro: '#0b0b0c',
  Blanco: '#f4f1ea',
  Lima: '#d7ff3a',
  Gris: '#8d8f93',
  Arena: '#c9b79c',
  Azul: '#2f4bff',
  Índigo: '#26324f',
  Oliva: '#5b6046',
} as const;

const APPAREL = ['S', 'M', 'L', 'XL'];

interface SeedProduct {
  name: string;
  category: string;
  price: number;
  compare?: number;
  brand?: string;
  description: string;
  tags: string[];
  attributes: Record<string, string>;
  colors: (keyof typeof COLORS)[];
  sizes: string[];
  featured?: boolean;
  stock?: number;
}

const PRODUCTS: SeedProduct[] = [
  { name: 'Camiseta Oversize Static', category: 'camisetas', price: 89900, compare: 119900, description: 'Algodón pesado de 240 g, caída oversize y cuello reforzado. Estampado en serigrafía.', tags: ['nuevo', 'oversize', 'basico'], attributes: { Material: 'Algodón', Fit: 'Oversize' }, colors: ['Negro', 'Blanco', 'Lima'], sizes: APPAREL, featured: true },
  { name: 'Camiseta Boxy Noise', category: 'camisetas', price: 79900, description: 'Corte boxy cropped, algodón peinado suave y costuras planas.', tags: ['basico'], attributes: { Material: 'Algodón', Fit: 'Boxy' }, colors: ['Gris', 'Arena', 'Negro'], sizes: APPAREL },
  { name: 'Hoodie Night Shift', category: 'hoodies', price: 189900, description: 'Felpa French terry de 380 g con capota doble y bolsillo canguro.', tags: ['nuevo', 'invierno'], attributes: { Material: 'Felpa', Fit: 'Regular' }, colors: ['Negro', 'Oliva'], sizes: APPAREL, featured: true },
  { name: 'Hoodie Zip Grid', category: 'hoodies', price: 209900, description: 'Cierre completo, interior perchado y rib elástico.', tags: ['invierno'], attributes: { Material: 'Felpa', Fit: 'Regular' }, colors: ['Gris', 'Índigo'], sizes: APPAREL },
  { name: 'Pantalón Cargo Utility', category: 'pantalones', price: 179900, description: 'Seis bolsillos, tela ripstop resistente y ajuste en tobillo.', tags: ['nuevo'], attributes: { Material: 'Ripstop', Fit: 'Relaxed' }, colors: ['Oliva', 'Negro', 'Arena'], sizes: ['28', '30', '32', '34'], featured: true },
  { name: 'Jogger Cloud', category: 'pantalones', price: 139900, description: 'Felpa ligera, cintura elástica con cordón y puño canalé.', tags: ['basico'], attributes: { Material: 'Felpa', Fit: 'Regular' }, colors: ['Gris', 'Negro'], sizes: APPAREL },
  { name: 'Jean Baggy Wide', category: 'pantalones', price: 199900, compare: 249900, description: 'Denim 12 oz lavado stone, pierna ancha y tiro medio.', tags: ['outlet'], attributes: { Material: 'Denim', Fit: 'Baggy' }, colors: ['Índigo'], sizes: ['28', '30', '32', '34', '36'] },
  { name: 'Chaqueta Windbreaker', category: 'chaquetas', price: 259900, compare: 329900, description: 'Cortavientos liviano e impermeable con capota guardada en cuello.', tags: ['outlet', 'invierno'], attributes: { Material: 'Nylon', Fit: 'Regular' }, colors: ['Negro', 'Lima'], sizes: APPAREL, featured: true },
  { name: 'Gorra Strip Cap', category: 'accesorios', price: 59900, description: 'Seis paneles, bordado frontal y cierre metálico ajustable.', tags: ['basico'], attributes: { Material: 'Algodón' }, colors: ['Negro', 'Arena', 'Lima'], sizes: ['Única'] },
  { name: 'Tote Bag Carry', category: 'accesorios', price: 45900, description: 'Lona gruesa con asas largas y bolsillo interno.', tags: ['basico'], attributes: { Material: 'Lona' }, colors: ['Arena', 'Negro'], sizes: ['Única'] },
  { name: 'Medias Triple Pack', category: 'accesorios', price: 35900, compare: 44900, description: 'Tres pares de media tobillera acolchada.', tags: ['outlet', 'basico'], attributes: { Material: 'Algodón' }, colors: ['Blanco', 'Negro'], sizes: ['Única'] },
  { name: 'Sneakers Runner 01', category: 'calzado', price: 329900, description: 'Suela chunky, malla transpirable y plantilla memory.', tags: ['nuevo'], attributes: { Material: 'Sintético' }, colors: ['Blanco', 'Negro'], sizes: ['38', '39', '40', '41', '42', '43'], featured: true },
];

async function main() {
  console.log('→ Roles, administrador y zonas de domicilio…');
  await ensureBaseData();

  if (process.env.SEED_MINIMAL === '1') {
    console.log('✔ Seed mínimo terminado');
    return;
  }

  console.log('→ Categorías…');
  const cats = [
    ['Camisetas', 'camisetas'],
    ['Hoodies', 'hoodies'],
    ['Pantalones', 'pantalones'],
    ['Chaquetas', 'chaquetas'],
    ['Calzado', 'calzado'],
    ['Accesorios', 'accesorios'],
  ] as const;
  const catIds: Record<string, string> = {};
  for (const [i, [name, slug]] of cats.entries()) {
    const c = await prisma.category.upsert({ where: { slug }, update: {}, create: { name, slug, position: i } });
    catIds[slug] = c.id;
  }

  console.log('→ Filtros…');
  const filters = [
    { key: 'Material', name: 'Material', options: ['Algodón', 'Felpa', 'Denim', 'Ripstop', 'Nylon', 'Lona', 'Sintético'] },
    { key: 'Fit', name: 'Corte', options: ['Oversize', 'Boxy', 'Regular', 'Relaxed', 'Baggy'] },
  ];
  for (const [i, f] of filters.entries()) {
    await prisma.filterGroup.upsert({ where: { key: f.key }, update: {}, create: { ...f, position: i } });
  }

  console.log('→ Productos…');
  const created: Record<string, string> = {};
  for (const p of PRODUCTS) {
    const slug = slugify(p.name);
    const exists = await prisma.product.findUnique({ where: { slug } });
    if (exists) {
      created[slug] = exists.id;
      continue;
    }
    const prefix = slug
      .split('-')
      .map((w) => w.slice(0, 3).toUpperCase())
      .join('');
    const product = await prisma.product.create({
      data: {
        name: p.name,
        slug,
        description: p.description,
        categoryId: catIds[p.category],
        price: p.price,
        comparePrice: p.compare,
        tags: p.tags,
        attributes: p.attributes,
        featured: !!p.featured,
        variants: {
          create: p.colors.flatMap((color, ci) =>
            p.sizes.map((size, si) => ({
              sku: `${prefix}-${color.slice(0, 3).toUpperCase()}-${size.toUpperCase()}`,
              size,
              color,
              colorHex: COLORS[color],
              stock: (ci * 3 + si * 2) % 7 === 0 ? 0 : 4 + ((ci + si * 3) % 9),
            })),
          ),
        },
      },
      include: { variants: true },
    });
    await prisma.inventoryMovement.createMany({
      data: product.variants.filter((v) => v.stock > 0).map((v) => ({ variantId: v.id, delta: v.stock, stockAfter: v.stock, reason: 'INITIAL' as const, note: 'Stock inicial (seed)' })),
    });
    created[slug] = product.id;
  }

  console.log('→ Colecciones…');
  const collections = [
    { name: 'Nuevo Drop', slug: 'nuevo-drop', description: 'Lo último que aterrizó en la tienda.', featured: true, ruleTag: 'nuevo' },
    { name: 'Básicos', slug: 'basicos', description: 'Esenciales para repetir todos los días.', featured: true, ruleTag: 'basico' },
    { name: 'Outlet', slug: 'outlet', description: 'Últimas unidades con precio especial.', featured: true, ruleTag: 'outlet' },
  ];
  for (const [i, c] of collections.entries()) {
    await prisma.collection.upsert({ where: { slug: c.slug }, update: {}, create: { ...c, position: i } });
  }

  console.log('→ Marketing…');
  await prisma.coupon.upsert({
    where: { code: 'STRIP10' },
    update: {},
    create: { code: 'STRIP10', description: '10% de descuento en tu compra', type: 'PERCENT', value: 10, minSubtotal: 100000 },
  });
  await prisma.coupon.upsert({
    where: { code: 'ENVIOGRATIS' },
    update: {},
    create: { code: 'ENVIOGRATIS', description: 'Domicilio gratis', type: 'FREE_SHIPPING', minSubtotal: 150000 },
  });
  const outlet = await prisma.collection.findUniqueOrThrow({ where: { slug: 'outlet' } });
  if ((await prisma.promotion.count()) === 0) {
    await prisma.promotion.create({
      data: { name: 'Black Strip: 15% extra en Outlet', scope: 'COLLECTION', targetId: outlet.id, percentOff: 15, active: false },
    });
  }
  if ((await prisma.banner.count()) === 0) {
    await prisma.banner.createMany({
      data: [
        { title: 'Nuevo drop. Nuevas reglas.', subtitle: 'Piezas oversize, cortes boxy y básicos que sí duran.', ctaLabel: 'Ver colección', ctaUrl: '/coleccion/nuevo-drop', placement: 'HERO', position: 0 },
        { title: 'ENVÍO GRATIS SOBRE $200.000', placement: 'STRIP', position: 0 },
        { title: 'PAGA EN CUOTAS CON ADDI', placement: 'STRIP', position: 1 },
        { title: 'PRIMERA COMPRA −10% CON TU CORREO', placement: 'STRIP', position: 2 },
      ],
    });
  }
  await prisma.campaign.upsert({
    where: { slug: 'bienvenida-strip' },
    update: {},
    create: {
      name: 'Bienvenida THE STRIP',
      slug: 'bienvenida-strip',
      kind: 'WEB',
      title: 'Estrena tu estilo con 10% OFF',
      body: 'Usa el cupón en tu primera compra y llévate lo último del drop.\n\nEnvíos a todo el país y pago en cuotas con Addi.',
      ctaLabel: 'Comprar ahora',
      ctaUrl: '/tienda',
      couponCode: 'STRIP10',
      collectionId: (await prisma.collection.findUniqueOrThrow({ where: { slug: 'nuevo-drop' } })).id,
    },
  });

  console.log('✔ Seed terminado');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
