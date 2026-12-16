import type { Product, Variant } from '@/lib/types';
import COLORS from './cutout-colors.json';

/**
 * Las ilustraciones de demostración tienen una versión sin fondo en /cutouts.
 * Para fotos reales (subidas desde el panel) se usa la imagen tal cual.
 */
export function cutoutUrl(image?: string | null) {
  if (!image) return null;
  const demo = image.match(/^\/products\/(.+)-[12]\.svg$/);
  return demo ? `/cutouts/${demo[1]}.svg` : image;
}

export const cutoutFor = (p?: Product) => cutoutUrl(p?.images[0]?.url);

/**
 * Variantes que coinciden con el color que se ve en la ilustración, para que lo que se agrega
 * al carrito sea lo mismo que aparece en pantalla. Si no hay existencias de ese color, todas.
 */
export function shownVariants(p: Product): Variant[] {
  const inStock = p.variants.filter((v) => v.stock > 0);
  const color = (COLORS as Record<string, string>)[p.slug];
  const same = inStock.filter((v) => v.color === color);
  return same.length ? same : inStock;
}
