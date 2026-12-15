import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CopyCode } from '@/components/CopyCode';
import { ProductCard } from '@/components/ProductCard';
import { serverApi } from '@/lib/server';
import { dateShort } from '@/lib/format';
import type { Campaign, ProductList } from '@/lib/types';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const c = await serverApi<Campaign>(`/campaigns/${slug}`);
  return { title: c?.title ?? 'Campaña', description: c?.body.slice(0, 150) };
}

export default async function CampaignPage({ params }: Params) {
  const { slug } = await params;
  const c = await serverApi<Campaign>(`/campaigns/${slug}`, 30);
  if (!c) notFound();
  const products = c.collection ? await serverApi<ProductList>(`/products?collection=${c.collection.slug}&pageSize=8`, 30) : null;

  return (
    <>
      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-[1500px] items-center gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="label-mono text-lime">Campaña{c.endsAt ? ` · hasta el ${dateShort(c.endsAt)}` : ''}</p>
            <h1 className="mt-4 font-display text-6xl uppercase leading-[0.9] sm:text-8xl lg:text-9xl">{c.title}</h1>
            <p className="mt-6 max-w-lg whitespace-pre-line text-lg text-paper/75">{c.body}</p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link href={c.ctaUrl ?? (c.collection ? `/coleccion/${c.collection.slug}` : '/tienda')} className="btn-lime">{c.ctaLabel ?? 'Comprar ahora'}</Link>
              {c.couponCode && <CopyCode code={c.couponCode} />}
            </div>
          </div>
          <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-lime">
            {c.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.image} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="stripes absolute inset-0 text-ink" />
            )}
          </div>
        </div>
      </section>
      {!!products?.items.length && (
        <section className="mx-auto max-w-[1500px] px-4 py-16 sm:px-8">
          <h2 className="mb-8 font-display text-5xl uppercase leading-none sm:text-7xl">{c.collection?.name}</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {products.items.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </>
  );
}
