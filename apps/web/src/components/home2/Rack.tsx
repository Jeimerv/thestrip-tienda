'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { motion, useReducedMotion, useScroll, useSpring, useTransform, useVelocity, type MotionValue } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cutoutFor } from '@/components/home/cutout';
import { fetcher } from '@/lib/api';
import { money } from '@/lib/format';
import type { Product, ProductList } from '@/lib/types';

type Kind = 'hanger' | 'clips' | 'string';

/** Cómo se cuelga cada categoría: pantalones con pinzas, ropa en gancho y accesorios de un cordón. */
function kindOf(slug: string): Kind {
  if (/pantalon|jean|short|falda|jogger/.test(slug)) return 'clips';
  if (/camiseta|hoodie|chaqueta|buzo|top|vestido|polo|saco/.test(slug)) return 'hanger';
  return 'string';
}

const BOX: Record<Kind, string> = {
  hanger: '-mt-4 max-h-[clamp(11rem,34svh,18rem)]',
  clips: '-mt-2 max-h-[clamp(12rem,38svh,21rem)]',
  string: '-mt-1 max-h-[clamp(8rem,22svh,12rem)]',
};

function Hanger({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 200 66" className="relative h-[66px] w-[200px] max-w-full shrink-0" fill="none" stroke="#0a0a0a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M100 38 V30 C100 24 114 22 114 13 C114 5 108 2 100 2 C92 2 87 7 87 14" />
      {kind === 'hanger' && <path d="M100 38 L172 60 Q178 64 170 64 H30 Q22 64 28 60 Z" strokeWidth="5" />}
      {kind === 'clips' && (
        <>
          <path d="M100 38 L152 52 H48 Z" />
          <path d="M54 52 V64 M146 52 V64" strokeWidth="11" />
        </>
      )}
      {kind === 'string' && <path d="M100 38 V66" strokeWidth="2" />}
    </svg>
  );
}

function Piece({ product: p, kind, index, push, still }: { product: Product; kind: Kind; index: number; push: MotionValue<number>; still: boolean }) {
  // Cada prenda tiene un peso un poco distinto para que no se muevan todas igual
  const swing = useSpring(push, { stiffness: 110 + (index % 4) * 25, damping: 5 + (index % 3) });
  const img = cutoutFor(p);
  const cutout = img?.startsWith('/cutouts/');
  return (
    <motion.li
      initial={still ? false : { opacity: 0, rotate: index % 2 ? -11 : 11 }}
      animate={{ opacity: 1, rotate: 0 }}
      transition={{ rotate: { type: 'spring', stiffness: 70, damping: 5, delay: index * 0.05 }, opacity: { delay: index * 0.05 } }}
      style={{ transformOrigin: '50% 6px' }}
      className="w-44 shrink-0 sm:w-60"
    >
      <motion.div style={still ? undefined : { rotate: swing, transformOrigin: '50% 6px' }}>
        <Link href={`/producto/${p.slug}`} draggable={false} className="group flex flex-col items-center">
          <Hanger kind={kind} />
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt={p.name} draggable={false} className={`relative w-full object-top transition duration-300 group-hover:scale-105 ${BOX[kind]} ${cutout ? 'h-auto object-contain drop-shadow-[0_18px_14px_rgba(0,0,0,0.18)]' : 'aspect-[4/5] rounded-2xl object-cover'}`} />
          )}
          {/* Etiqueta de almacén */}
          <div className="relative mt-5 w-full max-w-[11rem] -rotate-2 rounded-md border border-ink bg-white px-3 py-2 text-center shadow-sm transition group-hover:rotate-2 group-hover:bg-ink group-hover:text-white">
            <span className="absolute -top-4 left-1/2 h-4 w-px bg-ink" aria-hidden />
            <p className="truncate text-xs font-semibold">{p.name}</p>
            <p className="font-mono text-sm font-bold">
              {money(p.price)}
              {p.comparePrice && <s className="ml-1.5 text-[11px] font-normal opacity-60">{money(p.comparePrice)}</s>}
            </p>
          </div>
        </Link>
      </motion.div>
    </motion.li>
  );
}

export function Rack({ categories, initial }: { categories: { slug: string; name: string }[]; initial: Product[] }) {
  const [slug, setSlug] = useState(categories[0]?.slug ?? '');
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, left: 0, moved: false });
  const still = !!useReducedMotion();

  const { data } = useSWR<ProductList>(slug ? `/products?category=${slug}&sort=featured&pageSize=12` : null, fetcher, {
    fallbackData: slug === categories[0]?.slug ? ({ items: initial } as ProductList) : undefined,
  });

  // La velocidad al deslizar empuja las prendas
  const { scrollX } = useScroll({ container: rail });
  const push = useTransform(useVelocity(scrollX), [-1800, 1800], [16, -16]);

  const move = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.7, behavior: 'smooth' });

  // En computador también se puede arrastrar con el mouse
  function grab(e: React.PointerEvent) {
    drag.current.moved = false;
    if (e.pointerType !== 'mouse' || e.button !== 0 || !rail.current) return;
    drag.current = { x: e.clientX, left: rail.current.scrollLeft, moved: false };
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - drag.current.x;
      if (Math.abs(dx) > 6) drag.current.moved = true;
      if (rail.current) rail.current.scrollLeft = drag.current.left - dx;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  if (!categories.length) return null;
  return (
    <div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2 sm:flex-wrap sm:justify-center sm:px-8" role="tablist" aria-label="Qué colgar en el perchero">
        {categories.map((c) => (
          <button
            key={c.slug}
            role="tab"
            aria-selected={slug === c.slug}
            onClick={() => {
              setSlug(c.slug);
              rail.current?.scrollTo({ left: 0 });
            }}
            className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${slug === c.slug ? 'border-ink bg-ink text-white' : 'border-ink/25 hover:border-ink'}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="relative mt-3">
        {/* El tubo */}
        <div className="absolute inset-x-0 top-[21px] h-3 bg-gradient-to-b from-neutral-400 via-ink to-neutral-600 shadow-[0_8px_14px_rgba(0,0,0,0.2)]" aria-hidden />
        <div ref={rail} onPointerDown={grab} onClickCapture={(e) => drag.current.moved && (e.preventDefault(), e.stopPropagation())} className="no-scrollbar relative cursor-grab select-none overflow-x-auto overflow-y-hidden pb-8 pt-4 active:cursor-grabbing">
          <ul key={slug} className="mx-auto flex w-max gap-3 px-6 sm:gap-6 sm:px-16">
            {data?.items.map((p, i) => <Piece key={p.id} product={p} kind={kindOf(slug)} index={i} push={push} still={still} />)}
            {!data && <li className="h-[20rem] w-60" aria-label="Cargando" />}
          </ul>
        </div>
        {([-1, 1] as const).map((dir) => (
          <button key={dir} onClick={() => move(dir)} aria-label={dir < 0 ? 'Prendas anteriores' : 'Más prendas'} className={`absolute top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-ink bg-white shadow-lg transition hover:bg-ink hover:text-white sm:grid ${dir < 0 ? 'left-4' : 'right-4'}`}>
            {dir < 0 ? <ChevronLeft /> : <ChevronRight />}
          </button>
        ))}
      </div>
    </div>
  );
}
