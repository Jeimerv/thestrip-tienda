'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { AnimatePresence, animate, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { ChevronLeft, ChevronRight, Shuffle, ShoppingBag } from 'lucide-react';
import { api } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import type { Product, ProductList } from '@/lib/types';
import { cutoutFor, shownVariants } from './cutout';
import { loadOutfit, type OutfitData } from './outfit-data';

/** Cada "slot" del estrén: de dónde salen las prendas, dónde quedan y desde dónde llegan. */
const SLOTS = [
  { id: 'cabeza', label: 'Gorra', box: { top: '0%', height: '14%', width: '40%', z: 40 }, from: { x: 0, y: -520, rotate: -35 }, window: [0.04, 0.17] },
  { id: 'ojos', label: 'Gafas', box: { top: '13.5%', height: '7%', width: '34%', z: 50 }, from: { x: 560, y: -40, rotate: 25 }, window: [0.15, 0.28] },
  { id: 'torso', label: 'Arriba', box: { top: '20.5%', height: '33%', width: '78%', z: 30 }, from: { x: -640, y: 60, rotate: -20 }, window: [0.26, 0.42] },
  { id: 'piernas', label: 'Abajo', box: { top: '51%', height: '36%', width: '62%', z: 20 }, from: { x: 640, y: 80, rotate: 18 }, window: [0.4, 0.56] },
  { id: 'pies', label: 'Tenis', box: { top: '87%', height: '13%', width: '82%', z: 35 }, from: { x: 0, y: 420, rotate: 0 }, window: [0.54, 0.7] },
] as const;

type Slot = (typeof SLOTS)[number];
export function OutfitStory({ initial }: { initial?: OutfitData }) {
  const ready = !!initial && initial.every((l) => l.length > 0);
  const { data } = useSWR<OutfitData>('outfit', () => loadOutfit((p) => api<ProductList>(p)), {
    fallbackData: ready ? initial : undefined,
    revalidateOnFocus: false,
  });
  if (!data || data.every((l) => !l.length)) return null;
  return <Stage data={data} />;
}

function Stage({ data }: { data: OutfitData }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.4 });

  const [idx, setIdx] = useState<number[]>(() => SLOTS.map(() => 0));
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [landed, setLanded] = useState(0);
  const [done, setDone] = useState(false);
  const add = useCart((s) => s.add);

  const count = (v: number) => (reduce ? SLOTS.length : SLOTS.filter((s) => v >= s.window[1] - 0.04).length);
  useMotionValueEvent(smooth, 'change', (v) => setLanded(count(v)));
  useEffect(() => setLanded(count(smooth.get())), []); // eslint-disable-line react-hooks/exhaustive-deps

  const picks = SLOTS.map((_, i) => data[i]?.[idx[i] % Math.max(1, data[i].length)]);
  const variantOf = (p: Product | undefined) => {
    if (!p) return undefined;
    const inStock = shownVariants(p);
    return inStock.find((v) => v.size === sizes[p.id]) ?? inStock[0];
  };
  const total = picks.reduce((sum, p, i) => sum + (i < landed ? (variantOf(p)?.price ?? p?.price ?? 0) : 0), 0);

  const move = (slot: number, d: number) => setIdx((cur) => cur.map((n, i) => (i === slot ? (n + d + data[i].length) % Math.max(1, data[i].length) : n)));
  const shuffle = () => setIdx((cur) => cur.map((_, i) => Math.floor(Math.random() * Math.max(1, data[i].length))));

  function addAll() {
    for (const p of picks) {
      const v = variantOf(p);
      if (!p || !v) continue;
      add({ variantId: v.id, productId: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, size: v.size, color: v.color, colorHex: v.colorHex, price: v.price, maxStock: v.stock });
    }
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  }

  const word = useTransform(smooth, [0, 1], ['4%', '-30%']);
  const bar = useTransform(smooth, [0, 0.72], [0, 1]);

  return (
    <section ref={ref} className={`relative bg-paper ${reduce ? '' : 'h-[460vh]'}`} aria-label="Arma tu estrén">
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] flex-col overflow-hidden">
        <motion.p style={{ x: word }} aria-hidden className="outline-text pointer-events-none absolute bottom-2 left-0 whitespace-nowrap font-display text-[26vh] uppercase leading-none opacity-[0.13]">
          Arma tu estrén · Arma tu estrén
        </motion.p>

        <div className="relative mx-auto grid min-h-0 w-full max-w-[1400px] flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 px-4 py-3 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1 lg:items-center lg:gap-8">
          <header>
            <p className="label-mono text-mute">Baja para armarlo</p>
            <h2 className="font-display text-4xl uppercase leading-[1.04] sm:text-5xl lg:mt-2 lg:text-7xl">
              Arma tu
              <br className="hidden lg:block" /> estrén
            </h2>
            <p className="mt-3 hidden max-w-xs text-sm text-mute lg:block">Cada pieza cae en su lugar mientras bajas. Al final cambia lo que quieras y llévate la pinta completa.</p>
            <div className="mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full bg-ink/10 lg:mt-6">
              <motion.div style={{ scaleX: reduce ? 1 : bar }} className="h-full w-full origin-left bg-ink" />
            </div>
          </header>

          {/* Escenario donde se ensambla la pinta */}
          <div className="relative mx-auto h-full w-full max-w-[24rem] lg:h-[calc(100svh-7rem)] lg:max-w-[28rem]">
            <motion.div aria-hidden className="absolute inset-x-6 bottom-0 h-5 rounded-[100%] bg-ink/15 blur-md" />
            {SLOTS.map((s, i) => (
              <Piece key={s.id} slot={s} product={picks[i]} progress={smooth} still={!!reduce} />
            ))}
          </div>

          {/* Panel: aparece fila por fila a medida que cae cada pieza */}
          <div className="min-w-0 rounded-3xl bg-white p-3 shadow-[0_20px_60px_rgba(0,0,0,0.08)] lg:p-5">
            <ul className="divide-y divide-ink/10">
              {SLOTS.map((s, i) => {
                const p = picks[i];
                const v = variantOf(p);
                const on = i < landed;
                const sizeList = p ? ([...new Set(shownVariants(p).map((x) => x.size).filter(Boolean))] as string[]) : [];
                return (
                  <motion.li key={s.id} animate={{ opacity: on ? 1 : 0.22, x: on ? 0 : 24 }} className="flex items-center gap-2 py-1.5 lg:py-3">
                    <button onClick={() => move(i, -1)} aria-label={`${s.label} anterior`} className="rounded-full border border-ink/20 p-1.5 hover:bg-ink hover:text-white"><ChevronLeft size={14} /></button>
                    <div className="min-w-0 flex-1">
                      <p className="label-mono !text-[9px] text-mute">
                        {s.label}
                        {v?.color ? ` · ${v.color}` : ''}
                      </p>
                      {p ? (
                        <Link href={`/producto/${p.slug}`} className="block truncate text-[13px] font-semibold hover:underline lg:text-sm">{p.name}</Link>
                      ) : (
                        <span className="text-sm text-mute">Sin productos</span>
                      )}
                    </div>
                    {sizeList.length > 1 && p && (
                      <select aria-label={`Talla de ${p.name}`} value={v?.size ?? ''} onChange={(e) => setSizes({ ...sizes, [p.id]: e.target.value })} className="rounded-full border border-ink/20 bg-transparent px-2 py-1 font-mono text-xs">
                        {sizeList.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    )}
                    <span className="w-[4.6rem] text-right font-mono text-xs font-bold lg:text-sm">{p ? money(v?.price ?? p.price) : ''}</span>
                    <button onClick={() => move(i, 1)} aria-label={`${s.label} siguiente`} className="rounded-full border border-ink/20 p-1.5 hover:bg-ink hover:text-white"><ChevronRight size={14} /></button>
                  </motion.li>
                );
              })}
            </ul>
            <div className="mt-2 flex items-end justify-between border-t-2 border-ink pt-2 lg:mt-3 lg:pt-4">
              <span className="label-mono">Tu pinta</span>
              <CountUp value={total} className="font-display text-3xl lg:text-5xl" />
            </div>
            <div className="mr-14 mt-2 flex gap-2 sm:mr-16 lg:mr-0 lg:mt-4">
              <motion.button whileTap={{ scale: 0.96 }} onClick={addAll} disabled={landed < SLOTS.length} className="btn-ink flex-1 !py-3">
                <ShoppingBag size={16} /> {done ? '¡Agregada!' : landed < SLOTS.length ? SLOTS.length - landed === 1 ? 'Falta 1 pieza' : `Faltan ${SLOTS.length - landed} piezas` : 'Llevar la pinta'}
              </motion.button>
              <motion.button whileTap={{ rotate: 180 }} onClick={shuffle} aria-label="Sorpréndeme con otra pinta" title="Sorpréndeme" className="btn-ghost !px-4 !py-3">
                <Shuffle size={16} />
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Piece({ slot, product, progress, still }: { slot: Slot; product?: Product; progress: MotionValue<number>; still: boolean }) {
  const [a, b] = slot.window;
  const x = useTransform(progress, [a, b], [slot.from.x, 0]);
  const y = useTransform(progress, [a, b], [slot.from.y, 0]);
  const rotate = useTransform(progress, [a, b], [slot.from.rotate, 0]);
  const scale = useTransform(progress, [a, b - 0.02, b, b + 0.03], [1.5, 1, 1.08, 1]);
  const opacity = useTransform(progress, [a, a + 0.04], [0, 1]);
  const flash = useTransform(progress, [b - 0.02, b, b + 0.08], [0, 0.55, 0]);
  const art = useMemo(() => cutoutFor(product), [product]);
  if (!product || !art) return null;
  const shoes = slot.id === 'pies';

  return (
    <motion.div
      style={still ? { top: slot.box.top, height: slot.box.height, width: slot.box.width, zIndex: slot.box.z } : { top: slot.box.top, height: slot.box.height, width: slot.box.width, zIndex: slot.box.z, x, y, rotate, scale, opacity }}
      className="absolute left-0 right-0 mx-auto"
    >
      {!still && <motion.span aria-hidden style={{ opacity: flash }} className="absolute inset-0 -z-10 rounded-full bg-white blur-2xl" />}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={product.id}
          initial={{ x: 180, opacity: 0, rotate: 14 }}
          animate={{ x: 0, opacity: 1, rotate: 0 }}
          exit={{ x: -180, opacity: 0, rotate: -14 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="flex h-full w-full items-center justify-center gap-1"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art} alt={product.name} className={`h-full object-contain drop-shadow-[0_14px_16px_rgba(0,0,0,0.22)] ${shoes ? 'w-1/2' : 'w-full'}`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shoes && <img src={art} alt="" className="h-full w-1/2 -scale-x-100 object-contain drop-shadow-[0_14px_16px_rgba(0,0,0,0.22)]" />}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const controls = animate(prev.current, value, { duration: 0.6, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) });
    prev.current = value;
    return () => controls.stop();
  }, [value]);
  return <span className={className}>{money(shown)}</span>;
}
