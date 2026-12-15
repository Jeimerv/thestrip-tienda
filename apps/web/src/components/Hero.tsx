'use client';
import Link from 'next/link';
import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { Banner } from '@/lib/types';

export function Hero({ banner, storeName }: { banner?: Banner; storeName: string }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y1 = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const y2 = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const rot = useTransform(scrollYProgress, [0, 1], [0, 140]);

  const title = banner?.title ?? 'Nuevo drop. Nuevas reglas.';
  const subtitle = banner?.subtitle ?? 'Piezas oversize, cortes boxy y básicos que sí duran.';
  const words = storeName.toUpperCase().split(' ');
  const top = words.length > 1 ? words[0] : words[0].slice(0, Math.ceil(words[0].length / 2));
  const bottom = words.length > 1 ? words.slice(1).join(' ') : words[0].slice(Math.ceil(words[0].length / 2));

  return (
    <section ref={ref} className="relative isolate overflow-hidden">
      {/* Franjas de fondo: el "strip" */}
      <motion.div style={{ y: y2 }} className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[34%] lg:block" aria-hidden>
        <div className="flex h-full gap-3 pl-8">
          {[0.9, 0.55, 1, 0.7, 0.4, 0.85].map((o, i) => (
            <div key={i} className={`h-full flex-1 ${i === 2 ? 'bg-lime' : 'bg-ink'}`} style={{ opacity: i === 2 ? 1 : o, clipPath: `inset(${i * 5}% 0 0 0)` }} />
          ))}
        </div>
      </motion.div>

      <div className="mx-auto grid min-h-[calc(100svh-6.5rem)] max-w-[1500px] grid-rows-[1fr_auto] px-4 pb-8 pt-6 sm:px-8">
        <div className="flex flex-col justify-center">
          <p className="label-mono mb-6 flex items-center gap-3">
            <span className="h-px w-10 bg-ink" /> Colección {new Date().getFullYear()}
          </p>
          <motion.h1 style={{ y: y1 }} className="font-display text-[min(24vw,30vh)] uppercase leading-[0.88] tracking-[-0.01em]" aria-label={storeName}>
            <motion.span initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="outline-text block">
              {top}
            </motion.span>
            <motion.span initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.8, delay: 0.12, ease: [0.22, 1, 0.36, 1] }} className="block">
              {bottom}
              <span className="ml-[0.06em] inline-block h-[0.14em] w-[0.14em] rounded-full bg-lime align-baseline" aria-hidden />
            </motion.span>
          </motion.h1>
        </div>

        <div className="mt-10 grid items-end gap-8 lg:grid-cols-[1fr_auto]">
          <div className="max-w-md">
            <h2 className="font-display text-3xl uppercase leading-none sm:text-4xl">{title}</h2>
            <p className="mt-3 text-sm text-ink/70 lg:max-w-sm">{subtitle}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={banner?.ctaUrl ?? '/tienda'} className="btn-ink">
                {banner?.ctaLabel ?? 'Comprar ahora'} <ArrowUpRight size={18} />
              </Link>
              <Link href="/tienda?offers=1" className="btn-ghost">
                Ofertas
              </Link>
            </div>
          </div>
          <div className="hidden items-center gap-6 lg:flex">
            <span className="label-mono flex items-center gap-2 text-paper">
              Scroll <ArrowDownRight size={16} />
            </span>
          </div>
        </div>
      </div>

      {/* Sello giratorio */}
      <motion.div style={{ rotate: rot }} className="absolute right-[6%] top-[14%] hidden h-40 w-40 lg:block" aria-hidden>
        <svg viewBox="0 0 160 160" className="h-full w-full">
          <defs>
            <path id="circ" d="M80,80 m-62,0 a62,62 0 1,1 124,0 a62,62 0 1,1 -124,0" />
          </defs>
          <circle cx="80" cy="80" r="78" fill="#d7ff3a" stroke="#0b0b0c" strokeWidth="2" />
          <text fontFamily="var(--font-mono)" fontSize="11.5" letterSpacing="3.2" fill="#0b0b0c">
            <textPath href="#circ">NUEVO DROP ✦ ENVÍOS A TODO EL PAÍS ✦ ADDI ✦</textPath>
          </text>
          <text x="80" y="92" textAnchor="middle" fontFamily="var(--font-display)" fontSize="40" fill="#0b0b0c">
            →
          </text>
        </svg>
      </motion.div>
    </section>
  );
}
