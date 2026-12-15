'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { money } from '@/lib/format';
import type { Category, FilterFacets, ProductList } from '@/lib/types';
import { ProductCard } from './ProductCard';
import { Empty, Spinner } from './ui';

interface Props {
  title?: string;
  description?: string | null;
  fixedCategory?: string;
  fixedCollection?: string;
}

const SORTS = [
  { v: 'new', l: 'Más nuevos' },
  { v: 'featured', l: 'Destacados' },
  { v: 'price_asc', l: 'Precio: menor a mayor' },
  { v: 'price_desc', l: 'Precio: mayor a menor' },
];

export function CatalogView({ title, description, fixedCategory, fixedCollection }: Props) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);

  const category = fixedCategory ?? sp.get('category') ?? undefined;
  const csv = (k: string) => (sp.get(k) ?? '').split(',').filter(Boolean);
  const sizes = csv('sizes');
  const colors = csv('colors');
  const sort = sp.get('sort') ?? 'new';
  const page = Number(sp.get('page') ?? 1);
  const offers = sp.get('offers') === '1';
  const q = sp.get('q') ?? '';
  const minPrice = sp.get('minPrice') ?? '';
  const maxPrice = sp.get('maxPrice') ?? '';
  const attrs = [...sp.entries()].filter(([k]) => k.startsWith('a_'));

  const qs = new URLSearchParams();
  if (category) qs.set('category', category);
  if (fixedCollection) qs.set('collection', fixedCollection);
  ['q', 'sizes', 'colors', 'minPrice', 'maxPrice', 'offers', 'sort', 'page'].forEach((k) => sp.get(k) && qs.set(k, sp.get(k)!));
  attrs.forEach(([k, v]) => qs.set(k, v));
  qs.set('pageSize', '12');

  const facetQs = new URLSearchParams();
  if (category) facetQs.set('category', category);
  if (fixedCollection) facetQs.set('collection', fixedCollection);

  const { data, isLoading } = useSWR<ProductList>(`/products?${qs}`, fetcher, { keepPreviousData: true });
  const { data: facets } = useSWR<FilterFacets>(`/filters?${facetQs}`, fetcher, { revalidateOnFocus: false });
  const { data: categories } = useSWR<Category[]>('/categories', fetcher, { revalidateOnFocus: false });

  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
  }, [drawer]);

  function update(mutate: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(sp.toString());
    mutate(p);
    p.delete('page');
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }
  const toggle = (key: string, value: string) =>
    update((p) => {
      const cur = (p.get(key) ?? '').split(',').filter(Boolean);
      const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
      next.length ? p.set(key, next.join(',')) : p.delete(key);
    });
  const setParam = (key: string, value?: string) => update((p) => (value ? p.set(key, value) : p.delete(key)));
  const goPage = (n: number) => {
    const p = new URLSearchParams(sp.toString());
    n > 1 ? p.set('page', String(n)) : p.delete('page');
    router.replace(`${pathname}?${p}`, { scroll: true });
  };
  const clearAll = () => router.replace(pathname, { scroll: false });

  const activeCount = sizes.length + colors.length + attrs.length + (offers ? 1 : 0) + (minPrice || maxPrice ? 1 : 0) + (q ? 1 : 0);
  const heading = title ?? (category ? categories?.find((c) => c.slug === category)?.name : undefined) ?? (q ? `“${q}”` : offers ? 'Ofertas' : 'Tienda');

  const Filters = (
    <div className="space-y-8">
      {!fixedCollection && !!categories?.length && (
        <FilterBlock title="Categoría">
          <ul className="space-y-1.5 text-sm">
            <li>
              <Link href="/tienda" className={`block rounded-lg px-3 py-1.5 ${!category ? 'bg-ink text-paper' : 'hover:bg-smoke'}`}>
                Todo
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/categoria/${c.slug}`} className={`flex justify-between rounded-lg px-3 py-1.5 ${category === c.slug ? 'bg-ink text-paper' : 'hover:bg-smoke'}`}>
                  {c.name} <span className="font-mono text-xs opacity-60">{c.productCount}</span>
                </Link>
              </li>
            ))}
          </ul>
        </FilterBlock>
      )}

      {!!facets?.sizes.length && (
        <FilterBlock title="Talla">
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <button key={s} onClick={() => toggle('sizes', s)} aria-pressed={sizes.includes(s)} className={`chip ${sizes.includes(s) ? 'chip-on' : 'chip-off'}`}>
                {s}
              </button>
            ))}
          </div>
        </FilterBlock>
      )}

      {!!facets?.colors.length && (
        <FilterBlock title="Color">
          <div className="flex flex-wrap gap-2.5">
            {facets.colors.map((c) => (
              <button
                key={c.name}
                title={c.name}
                aria-label={c.name}
                aria-pressed={colors.includes(c.name)}
                onClick={() => toggle('colors', c.name)}
                className={`h-8 w-8 rounded-full border-2 transition ${colors.includes(c.name) ? 'scale-110 border-ink ring-2 ring-lime ring-offset-2 ring-offset-paper' : 'border-ink/20 hover:border-ink'}`}
                style={{ background: c.hex ?? '#ccc' }}
              />
            ))}
          </div>
        </FilterBlock>
      )}

      <FilterBlock title="Precio">
        <PriceRange key={`${minPrice}-${maxPrice}`} min={minPrice} max={maxPrice} placeholderMin={facets?.price.min} placeholderMax={facets?.price.max} onApply={(a, b) => update((p) => { a ? p.set('minPrice', a) : p.delete('minPrice'); b ? p.set('maxPrice', b) : p.delete('maxPrice'); })} />
      </FilterBlock>

      {facets?.groups.map((g) => {
        const key = `a_${g.key}`;
        const sel = csv(key);
        return (
          <FilterBlock key={g.key} title={g.name}>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => (
                <button key={o} onClick={() => toggle(key, o)} aria-pressed={sel.includes(o)} className={`chip ${sel.includes(o) ? 'chip-on' : 'chip-off'}`}>
                  {o}
                </button>
              ))}
            </div>
          </FilterBlock>
        );
      })}

      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-ink/20 px-4 py-3 text-sm font-semibold">
        Solo ofertas
        <input type="checkbox" checked={offers} onChange={(e) => setParam('offers', e.target.checked ? '1' : undefined)} className="h-5 w-5 accent-ink" />
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-10 pt-10 sm:px-8">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="label-mono text-mute">{data ? `${data.total} productos` : 'Cargando…'}</p>
          <h1 className="mt-2 font-display text-6xl uppercase leading-[0.9] sm:text-8xl">{heading}</h1>
          {description && <p className="mt-3 max-w-lg text-sm text-mute">{description}</p>}
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setDrawer(true)} className="btn-ghost btn-sm lg:hidden">
            <SlidersHorizontal size={14} /> Filtros {activeCount > 0 && `(${activeCount})`}
          </button>
          <label className="flex items-center gap-2 text-sm">
            <span className="label-mono hidden sm:inline">Ordenar</span>
            <select value={sort} onChange={(e) => setParam('sort', e.target.value === 'new' ? undefined : e.target.value)} className="rounded-full border border-ink/30 bg-transparent px-4 py-2.5 text-sm font-semibold outline-none focus:border-ink">
              {SORTS.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.l}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {activeCount > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {q && <Pill label={`Búsqueda: ${q}`} onRemove={() => setParam('q')} />}
          {sizes.map((s) => <Pill key={s} label={`Talla ${s}`} onRemove={() => toggle('sizes', s)} />)}
          {colors.map((c) => <Pill key={c} label={c} onRemove={() => toggle('colors', c)} />)}
          {attrs.flatMap(([k, v]) => v.split(',').map((val) => <Pill key={k + val} label={`${k.slice(2)}: ${val}`} onRemove={() => toggle(k, val)} />))}
          {(minPrice || maxPrice) && <Pill label={`${minPrice ? money(+minPrice) : '$0'} – ${maxPrice ? money(+maxPrice) : '∞'}`} onRemove={() => update((p) => { p.delete('minPrice'); p.delete('maxPrice'); })} />}
          {offers && <Pill label="Ofertas" onRemove={() => setParam('offers')} />}
          <button onClick={clearAll} className="label-mono ml-1 underline underline-offset-4">Limpiar todo</button>
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-3">{Filters}</div>
        </aside>

        <section aria-live="polite">
          {isLoading && !data ? (
            <div className="grid place-items-center py-32"><Spinner className="h-8 w-8" /></div>
          ) : data && data.items.length ? (
            <>
              <div className={`grid grid-cols-2 gap-x-4 gap-y-10 transition-opacity xl:grid-cols-3 ${isLoading ? 'opacity-50' : ''}`}>
                {data.items.map((p, i) => (
                  <ProductCard key={p.id} product={p} priority={i < 3} />
                ))}
              </div>
              {data.pages > 1 && (
                <nav className="mt-14 flex items-center justify-center gap-2" aria-label="Paginación">
                  <button disabled={page <= 1} onClick={() => goPage(page - 1)} className="btn-ghost btn-sm" aria-label="Página anterior"><ChevronLeft size={16} /></button>
                  {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => (
                    <button key={n} onClick={() => goPage(n)} aria-current={n === page} className={`grid h-10 w-10 place-items-center rounded-full font-mono text-sm ${n === page ? 'bg-ink text-paper' : 'hover:bg-smoke'}`}>
                      {n}
                    </button>
                  ))}
                  <button disabled={page >= data.pages} onClick={() => goPage(page + 1)} className="btn-ghost btn-sm" aria-label="Página siguiente"><ChevronRight size={16} /></button>
                </nav>
              )}
            </>
          ) : (
            <Empty title="Sin resultados">
              Prueba quitando algún filtro.{' '}
              <button onClick={clearAll} className="font-semibold underline">Limpiar filtros</button>
            </Empty>
          )}
        </section>
      </div>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-[70] bg-ink/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label="Filtros" className="fixed inset-y-0 left-0 z-[71] flex w-[86%] max-w-sm flex-col bg-paper" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
                <h2 className="font-display text-3xl uppercase">Filtros</h2>
                <button onClick={() => setDrawer(false)} aria-label="Cerrar filtros"><X /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5">{Filters}</div>
              <div className="border-t border-ink/10 p-5">
                <button onClick={() => setDrawer(false)} className="btn-ink w-full">Ver {data?.total ?? ''} productos</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function FilterBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="label-mono mb-3 text-mute">{title}</h3>
      {children}
    </div>
  );
}

function Pill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button onClick={onRemove} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper hover:bg-flare">
      {label} <X size={12} />
    </button>
  );
}

function PriceRange({ min, max, placeholderMin, placeholderMax, onApply }: { min: string; max: string; placeholderMin?: number; placeholderMax?: number; onApply: (a: string, b: string) => void }) {
  const [a, setA] = useState(min);
  const [b, setB] = useState(max);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onApply(a, b); }} className="flex items-center gap-2">
      <input inputMode="numeric" value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ''))} placeholder={placeholderMin ? String(placeholderMin) : 'Mín'} aria-label="Precio mínimo" className="field !px-3 !py-2 font-mono" />
      <span>–</span>
      <input inputMode="numeric" value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ''))} placeholder={placeholderMax ? String(placeholderMax) : 'Máx'} aria-label="Precio máximo" className="field !px-3 !py-2 font-mono" />
      <button className="btn-ink btn-sm !px-3" aria-label="Aplicar precio">OK</button>
    </form>
  );
}
