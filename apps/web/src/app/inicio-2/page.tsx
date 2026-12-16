/**
 * Segunda propuesta de portada ("El Perchero"). La portada principal sigue en app/page.tsx.
 * Usa los mismos productos, categorías y banners del panel.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cutoutFor, cutoutUrl } from '@/components/home/cutout';
import { FeaturedList } from '@/components/home2/FeaturedList';
import { Rack } from '@/components/home2/Rack';
import { Badge } from '@/components/Brand';
import { Reveal } from '@/components/ui';
import { money } from '@/lib/format';
import { serverApi } from '@/lib/server';
import type { Banner, Category, ProductList, PublicSettings } from '@/lib/types';

export const revalidate = 60;
export const metadata: Metadata = { title: 'Portada · Diseño 2', robots: { index: false, follow: false } };

const SHOES = /calzado|tenis|zapat/;

export default async function HomeTwo() {
  const [banners, categories, featured, settings] = await Promise.all([
    serverApi<Banner[]>('/banners'),
    serverApi<Category[]>('/categories'),
    serverApi<ProductList>('/products?featured=1&sort=featured&pageSize=6'),
    serverApi<PublicSettings>('/settings'),
  ]);
  const cats = (categories ?? []).filter((c) => c.productCount > 0);
  const rackCats = cats.filter((c) => !SHOES.test(c.slug));
  const shoeCat = cats.find((c) => SHOES.test(c.slug));

  // Una prenda representativa por categoría para la pared, y los tenis para la repisa
  const [samples, firstRack, shoes] = await Promise.all([
    Promise.all(cats.map((c) => serverApi<ProductList>(`/products?category=${c.slug}&sort=featured&pageSize=1`))),
    rackCats[0] ? serverApi<ProductList>(`/products?category=${rackCats[0].slug}&sort=featured&pageSize=12`) : null,
    shoeCat ? serverApi<ProductList>(`/products?category=${shoeCat.slug}&sort=featured&pageSize=4`) : null,
  ]);

  const hero = banners?.find((b) => b.placement === 'HERO');
  const promos = banners?.filter((b) => b.placement === 'PROMO') ?? [];

  return (
    <>
      {/* ── El perchero ── */}
      <section className="overflow-hidden pt-6 sm:pt-8">
        <div className="px-4 text-center sm:px-8">
          {hero ? (
            <Link href={hero.ctaUrl ?? '/tienda'} className="label-mono inline-flex items-center gap-2 rounded-full border border-ink px-4 py-1.5 transition hover:bg-ink hover:text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-flare" /> {hero.title} <ArrowUpRight size={14} />
            </Link>
          ) : (
            <p className="label-mono text-mute">The Strip Store · Medellín</p>
          )}
          <h1 className="mt-4 font-display text-[13vw] uppercase leading-[1.04] sm:text-7xl sm:leading-[1.04] xl:text-8xl xl:leading-[1.04]">Descuelga tu pinta</h1>
          <p className="mb-5 mt-2 text-sm text-mute">Desliza el perchero y toca lo que te guste.</p>
        </div>
        <Rack categories={rackCats.map(({ slug, name }) => ({ slug, name }))} initial={firstRack?.items ?? []} />
      </section>

      {/* ── La pared ── */}
      <section className="mx-auto max-w-[1500px] px-4 py-20 sm:px-8">
        <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-5xl uppercase leading-[1.04] sm:text-8xl sm:leading-[1.04]">La pared</h2>
          <Link href="/tienda" className="btn-ghost btn-sm">Ver toda la tienda</Link>
        </Reveal>
        <div className="grid auto-rows-[11rem] grid-cols-2 border-l-2 border-t-2 border-ink sm:auto-rows-[15rem] lg:grid-cols-4">
          {cats.map((c, i) => {
            const img = cutoutUrl(c.image) ?? cutoutFor(samples[i]?.items[0]);
            return (
              <Link key={c.id} href={`/categoria/${c.slug}`} className={`group relative overflow-hidden border-b-2 border-r-2 border-ink bg-paper transition-colors duration-300 hover:bg-lime ${i === 0 ? 'col-span-2 row-span-2' : i === 1 ? 'col-span-2' : ''}`}>
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" loading="lazy" className={`absolute inset-x-0 top-4 mx-auto w-[82%] object-contain transition duration-500 group-hover:-rotate-6 group-hover:scale-105 ${i === 0 ? 'h-[calc(100%-7.5rem)]' : 'h-[calc(100%-4.5rem)]'}`} />
                )}
                <span className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                  <span className={`font-display uppercase leading-[1.1] ${i === 0 ? 'text-4xl sm:text-6xl sm:leading-[1.1]' : 'text-xl sm:text-3xl sm:leading-[1.1]'}`}>{c.name}</span>
                  <span className="label-mono shrink-0 opacity-60">{c.productCount}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ── Banners promocionales del panel ── */}
      {!!promos.length && (
        <section className="mx-auto grid max-w-[1500px] gap-6 px-4 pb-20 sm:px-8 md:grid-cols-2">
          {promos.map((b, i) => (
            <Reveal key={b.id} delay={i * 0.08} className="flex flex-col overflow-hidden border-2 border-ink bg-white">
              {b.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.image} alt="" loading="lazy" className="h-52 w-full border-b-2 border-ink bg-ink object-cover object-right" />
              )}
              <div className="flex flex-1 flex-col items-start p-6">
                <h3 className="font-display text-4xl uppercase leading-[1.1]">{b.title}</h3>
                {b.subtitle && <p className="mt-2 text-sm text-mute">{b.subtitle}</p>}
                {b.ctaUrl && (
                  <Link href={b.ctaUrl} className="btn-ink btn-sm mt-5">
                    {b.ctaLabel ?? 'Ver más'} <ArrowUpRight size={16} />
                  </Link>
                )}
              </div>
            </Reveal>
          ))}
        </section>
      )}

      {/* ── Favoritos ── */}
      {!!featured?.items.length && (
        <section className="mx-auto max-w-[1500px] px-4 pb-20 sm:px-8">
          <Reveal>
            <h2 className="mb-8 font-display text-6xl uppercase leading-[1.04] sm:text-8xl sm:leading-[1.04]">Favoritos de la casa</h2>
          </Reveal>
          <FeaturedList products={featured.items} />
        </section>
      )}

      {/* ── La repisa de tenis ── */}
      {!!shoes?.items.length && (
        <section className="bg-ink py-20 text-white">
          <div className="mx-auto max-w-[1500px] px-4 sm:px-8">
            <Reveal className="mb-12 flex items-end justify-between gap-6">
              <h2 className="font-display text-6xl uppercase leading-[1.04] sm:text-8xl sm:leading-[1.04]">La repisa</h2>
              <Link href={`/categoria/${shoeCat!.slug}`} className="label-mono underline">Ver {shoeCat!.name.toLowerCase()}</Link>
            </Reveal>
            <ul className="grid grid-cols-2 gap-y-12 lg:grid-cols-4">
              {shoes.items.map((p) => (
                <li key={p.id}>
                  <Link href={`/producto/${p.slug}`} className="group block text-center">
                    <div className="flex h-36 items-end justify-center px-4 sm:h-52">
                      {cutoutFor(p) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cutoutFor(p)!} alt={p.name} loading="lazy" className="max-h-full w-full object-contain object-bottom transition duration-300 group-hover:-translate-y-4 group-hover:-rotate-6" />
                      )}
                    </div>
                    {/* La tabla */}
                    <div className="h-3 bg-gradient-to-b from-white to-neutral-400 shadow-[0_14px_20px_rgba(255,255,255,0.12)]" />
                    <p className="mt-4 truncate px-3 text-sm font-semibold">{p.name}</p>
                    <p className="font-mono text-sm text-white/70">{money(p.price)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── Cierre ── */}
      <section className="mx-auto max-w-[1500px] px-4 py-20 sm:px-8">
        <div className="grid border-2 border-ink lg:grid-cols-2">
          <div className="border-b-2 border-ink p-8 sm:p-12 lg:border-b-0 lg:border-r-2">
            <p className="label-mono text-mute">Pasa por la tienda</p>
            <h2 className="mt-3 font-display text-5xl uppercase leading-[1.1]">Medellín, Colombia</h2>
            <ul className="mt-5 space-y-2 text-sm">
              <li>• Envíos a todo Colombia</li>
              {settings?.store.pickupEnabled && <li>• Compra en línea y recoge sin costo</li>}
              {settings?.returns?.enabled && <li>• {settings.returns.windowDays} días para cambios</li>}
            </ul>
            <a href={settings?.store.instagram ?? 'https://www.instagram.com/thestripcol/'} target="_blank" rel="noreferrer" className="btn-ink mt-7">
              @thestripcol <ArrowUpRight size={18} />
            </a>
          </div>
          <div className="grid place-items-center bg-ink p-10">
            <Badge className="h-auto w-52 animate-floaty rounded-full sm:w-64" />
          </div>
        </div>
      </section>

      {/* Para comparar las dos propuestas */}
      <nav aria-label="Comparar diseños" className="fixed bottom-4 left-4 z-40 flex sm:absolute sm:bottom-auto sm:top-28 overflow-hidden rounded-full border-2 border-white bg-ink text-xs font-bold text-white shadow-xl">
        <Link href="/" className="px-4 py-2.5 hover:bg-white/15">Diseño 1</Link>
        <span aria-current="page" className="bg-white px-4 py-2.5 text-ink">Diseño 2</span>
      </nav>
    </>
  );
}
