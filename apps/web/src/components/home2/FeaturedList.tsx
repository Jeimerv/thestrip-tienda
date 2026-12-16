'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { cutoutFor } from '@/components/home/cutout';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';

/** Lista numerada; en computador la foto aparece y sigue al mouse. */
export function FeaturedList({ products }: { products: Product[] }) {
  const [active, setActive] = useState<Product | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 220, damping: 22 });
  const sy = useSpring(y, { stiffness: 220, damping: 22 });
  const preview = active && cutoutFor(active);

  return (
    <div
      onPointerMove={(e) => {
        x.set(e.clientX);
        y.set(e.clientY);
      }}
      onPointerLeave={() => setActive(null)}
    >
      <ul className="border-t-2 border-ink">
        {products.map((p, i) => (
          <motion.li key={p.id} initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="border-b-2 border-ink">
            <Link href={`/producto/${p.slug}`} onPointerEnter={() => setActive(p)} onFocus={() => setActive(null)} className="group flex items-center gap-3 py-4 transition-colors hover:bg-ink hover:text-white sm:gap-8 sm:px-4 sm:py-6">
              <span className="w-10 shrink-0 font-mono text-sm sm:w-16">{String(i + 1).padStart(2, '0')}</span>
              {cutoutFor(p) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cutoutFor(p)!} alt="" loading="lazy" className="h-16 w-16 shrink-0 object-contain lg:hidden" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-display text-2xl uppercase leading-[1.1] transition-transform duration-300 group-hover:translate-x-3 sm:text-5xl sm:leading-[1.1]">{p.name}</span>
                <span className="label-mono opacity-60">{p.category?.name}</span>
              </span>
              <span className="shrink-0 text-right font-mono text-sm font-bold sm:text-lg">{money(p.price)}</span>
              <ArrowUpRight className="hidden shrink-0 transition-transform duration-300 group-hover:rotate-45 sm:block" size={32} />
            </Link>
          </motion.li>
        ))}
      </ul>

      <motion.div style={{ x: sx, y: sy }} className="pointer-events-none fixed left-0 top-0 z-30 hidden lg:block" aria-hidden>
        <AnimatePresence mode="popLayout">
          {preview && (
            <motion.div key={active!.id} initial={{ opacity: 0, scale: 0.6, rotate: -12 }} animate={{ opacity: 1, scale: 1, rotate: 4 }} exit={{ opacity: 0, scale: 0.6 }} className="absolute -top-32 left-8 h-64 w-56 rounded-2xl border-2 border-ink bg-white p-4 shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" className="h-full w-full object-contain" />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
