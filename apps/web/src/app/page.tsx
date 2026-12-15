import Link from 'next/link';
import { ArrowUpRight, CreditCard, Package, RefreshCcw, ShieldCheck } from 'lucide-react';
import { Hero } from '@/components/Hero';
import { NewsletterForm } from '@/components/NewsletterForm';
import { ProductCard } from '@/components/ProductCard';
import { Marquee, Reveal } from '@/components/ui';
import { serverApi } from '@/lib/server';
import type { Banner, Campaign, Category, Collection, ProductList, PublicSettings } from '@/lib/types';

export const revalidate = 60;

export default async function HomePage() {
  const [banners, categories, newest, featured, collections, campaigns, settings] = await Promise.all([
    serverApi<Banner[]>('/banners'),
    serverApi<Category[]>('/categories'),
    serverApi<ProductList>('/products?sort=new&pageSize=8'),
    serverApi<ProductList>('/products?featured=1&sort=featured&pageSize=4'),
    serverApi<Collection[]>('/collections?featured=1'),
    serverApi<Campaign[]>('/campaigns'),
    serverApi<PublicSettings>('/settings'),
  ]);

  const hero = banners?.find((b) => b.placement === 'HERO');
  const promo = campaigns?.[0];
  const storeName = settings?.store.name ?? 'THE STRIP';

  return (
    <>
      <Hero banner={hero} storeName={storeName} />

      <div className="border-y-2 border-ink bg-lime py-4 font-display text-3xl uppercase text-ink sm:text-5xl">
        <Marquee items={['Nuevo drop', 'Envíos a todo el país', 'Paga en cuotas', 'Cambios fáciles', 'Hecho con actitud']} separator="●" speed="fast" />
      </div>

      {/* Categorías */}
      {!!categories?.length && (
        <section className="mx-auto max-w-[1500px] px-4 py-20 sm:px-8">
          <Reveal>
            <p className="label-mono text-mute">01 — Explora</p>
            <h2 className="mt-2 font-display text-6xl uppercase leading-none sm:text-8xl">Categorías</h2>
          </Reveal>
          <ul className="mt-10 divide-y divide-ink/15 border-y border-ink/15">
            {categories.map((c, i) => (
              <li key={c.id}>
                <Link href={`/categoria/${c.slug}`} className="group flex items-center justify-between gap-4 py-5 transition-all hover:bg-ink hover:px-6 hover:text-paper">
                  <span className="label-mono w-10 text-mute group-hover:text-lime">{String(i + 1).padStart(2, '0')}</span>
                  <span className="flex-1 font-display text-5xl uppercase leading-none sm:text-7xl">{c.name}</span>
                  <span className="label-mono hidden text-mute sm:block group-hover:text-paper/70">{c.productCount} productos</span>
                  <ArrowUpRight className="shrink-0 transition group-hover:rotate-45 group-hover:text-lime" size={32} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Nuevo drop */}
      {!!newest?.items.length && (
        <section className="mx-auto max-w-[1500px] px-4 pb-20 sm:px-8">
          <Reveal className="mb-10 flex items-end justify-between gap-6">
            <div>
              <p className="label-mono text-mute">02 — Recién llegado</p>
              <h2 className="mt-2 font-display text-6xl uppercase leading-none sm:text-8xl">Nuevo drop</h2>
            </div>
            <Link href="/tienda?sort=new" className="btn-ghost hidden sm:inline-flex">
              Ver todo <ArrowUpRight size={16} />
            </Link>
          </Reveal>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {newest.items.map((p, i) => (
              <ProductCard key={p.id} product={p} priority={i < 4} />
            ))}
          </div>
        </section>
      )}

      {/* Campaña / promo */}
      {promo && (
        <section className="bg-ink text-paper">
          <div className="mx-auto grid max-w-[1500px] items-center gap-10 px-4 py-20 sm:px-8 lg:grid-cols-2">
            <Reveal>
              <p className="label-mono text-lime">Campaña activa</p>
              <h2 className="mt-3 font-display text-6xl uppercase leading-[0.9] sm:text-8xl">{promo.title}</h2>
              <p className="mt-5 max-w-md whitespace-pre-line text-paper/70">{promo.body}</p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link href={`/campana/${promo.slug}`} className="btn-lime">
                  {promo.ctaLabel ?? 'Descubrir'} <ArrowUpRight size={18} />
                </Link>
                {promo.couponCode && (
                  <span className="rounded-full border border-dashed border-lime px-5 py-3 font-mono text-sm font-bold tracking-widest text-lime">{promo.couponCode}</span>
                )}
              </div>
            </Reveal>
            <Reveal delay={0.1} className="relative aspect-[5/4] overflow-hidden rounded-[2rem] bg-lime">
              {promo.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={promo.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <>
                  <div className="stripes absolute inset-0 text-ink/90" />
                  <span className="absolute bottom-4 left-6 font-display text-[9rem] uppercase leading-none text-lime mix-blend-difference sm:text-[12rem]">%</span>
                </>
              )}
            </Reveal>
          </div>
        </section>
      )}

      {/* Colecciones */}
      {!!collections?.length && (
        <section className="mx-auto max-w-[1500px] px-4 py-20 sm:px-8">
          <Reveal>
            <p className="label-mono text-mute">03 — Selecciones</p>
            <h2 className="mt-2 font-display text-6xl uppercase leading-none sm:text-8xl">Colecciones</h2>
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {collections.map((c, i) => (
              <Reveal key={c.id} delay={i * 0.08}>
                <Link href={`/coleccion/${c.slug}`} className={`group relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-[2rem] p-6 ${['bg-lime', 'bg-smoke', 'bg-ink text-paper'][i % 3]}`}>
                  {c.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.image} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  )}
                  <span className="label-mono relative">{String(i + 1).padStart(2, '0')}</span>
                  <div className="relative">
                    <h3 className="font-display text-6xl uppercase leading-[0.9]">{c.name}</h3>
                    <p className="mt-2 max-w-[18rem] text-sm opacity-70">{c.description}</p>
                    <span className="mt-5 inline-flex items-center gap-2 label-mono">
                      Explorar <ArrowUpRight size={16} className="transition group-hover:rotate-45" />
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Destacados */}
      {!!featured?.items.length && (
        <section className="mx-auto max-w-[1500px] px-4 pb-20 sm:px-8">
          <Reveal className="mb-10">
            <p className="label-mono text-mute">04 — Favoritos de la casa</p>
            <h2 className="mt-2 font-display text-6xl uppercase leading-none sm:text-8xl">Destacados</h2>
          </Reveal>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {featured.items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Beneficios */}
      <section className="mx-auto max-w-[1500px] px-4 pb-20 sm:px-8">
        <div className="grid gap-px overflow-hidden rounded-3xl border border-ink/15 bg-ink/15 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Package, t: 'Domicilios', d: 'Envíos a todo Colombia. Gratis sobre cierto valor.' },
            { icon: CreditCard, t: 'Paga en cuotas', d: 'Con Addi, tarjetas, PSE, Nequi o contra entrega.' },
            { icon: RefreshCcw, t: 'Cambios fáciles', d: 'Si no te queda, lo cambiamos sin drama.' },
            { icon: ShieldCheck, t: 'Compra segura', d: 'Pagos protegidos y datos cifrados.' },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="bg-paper p-8 transition hover:bg-lime">
              <Icon size={28} strokeWidth={1.6} />
              <h3 className="mt-6 font-display text-2xl uppercase">{t}</h3>
              <p className="mt-2 text-sm text-ink/70">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Boletín */}
      {settings?.newsletter.enabled && (
        <section className="mx-4 mb-4 overflow-hidden rounded-[2rem] bg-lime sm:mx-8">
          <div className="mx-auto grid max-w-[1500px] items-center gap-8 px-6 py-14 sm:px-12 lg:grid-cols-2">
            <div>
              <p className="label-mono">Lista privada</p>
              <h2 className="mt-3 font-display text-5xl uppercase leading-[0.92] sm:text-7xl">{settings.newsletter.title}</h2>
              <p className="mt-4 max-w-md text-sm text-ink/70">{settings.newsletter.subtitle}</p>
            </div>
            <NewsletterForm />
          </div>
        </section>
      )}
    </>
  );
}
