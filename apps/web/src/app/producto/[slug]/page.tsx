import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductCard } from '@/components/ProductCard';
import { ProductView } from '@/components/ProductView';
import { SITE_URL, serverApi } from '@/lib/server';
import type { Product } from '@/lib/types';

type Params = { params: Promise<{ slug: string }> };
type Data = { product: Product; related: Product[] };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const d = await serverApi<Data>(`/products/${slug}`);
  if (!d) return { title: 'Producto' };
  return {
    title: d.product.name,
    description: d.product.description.slice(0, 160) || undefined,
    openGraph: { images: d.product.images[0] ? [d.product.images[0].url] : undefined },
  };
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params;
  const d = await serverApi<Data>(`/products/${slug}`, 30);
  if (!d) notFound();
  const { product, related } = d;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.images.map((i) => i.url),
    sku: product.variants[0]?.sku,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'COP',
      price: product.price,
      availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${SITE_URL}/producto/${product.slug}`,
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ProductView product={product} />
      {related.length > 0 && (
        <section className="mx-auto max-w-[1500px] px-4 pb-10 sm:px-8">
          <h2 className="mb-8 font-display text-5xl uppercase leading-none sm:text-7xl">Combínalo con</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {related.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
