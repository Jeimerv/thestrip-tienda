import type { Product, ProductList } from '@/lib/types';

/** Categorías de donde sale cada pieza de "Arma tu estrén" (en orden: gorra, gafas, arriba, abajo, tenis). */
export const OUTFIT_CATEGORIES = [['gorras'], ['gafas'], ['camisetas', 'hoodies', 'chaquetas'], ['pantalones', 'shorts'], ['calzado']];

export type OutfitData = Product[][];

/** Se usa tanto en el servidor (primera carga) como en el navegador. */
export async function loadOutfit(get: (path: string) => Promise<ProductList | null>): Promise<OutfitData> {
  return Promise.all(
    OUTFIT_CATEGORIES.map(async (cats) => {
      const lists = await Promise.all(cats.map((c) => get(`/products?category=${c}&sort=featured&pageSize=8`)));
      return lists.flatMap((l) => l?.items ?? []).filter((p) => p.inStock);
    }),
  );
}
