'use client';
import Link from 'next/link';
import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import type { Banner } from '@/lib/types';
import { Badge } from './Brand';

export function Hero({ banner }: { banner?: Banner }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const rot = useTransform(scrollYProgress, [0, 1], [0, 25]);

  const title = banner?.title ?? 'Nacidos para el éxito';
  const subtitle = banner?.subtitle ?? 'Streetwear, gorras, calzado y accesorios. Nuevos lanzamientos cada semana desde Medellín para todo el país.';

  return (
    <section ref={ref} className="relative isolate overflow-hidden bg-ink text-white">
      <div className="stripes pointer-events-none absolute inset-0 -z-10 text-white/[0.035]" aria-hidden />
      <div className="mx-auto grid min-h-[calc(100svh-6.5rem)] max-w-[1500px] items-center gap-10 px-4 py-12 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
        <motion.div style={{ y }} className="order-2 lg:order-1">
          <p className="label-mono mb-6 flex items-center gap-3 text-white/60">
            <span className="h-px w-10 bg-white/60" /> Medellín · Envíos a todo Colombia
          </p>
          <motion.h1
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl font-display text-[clamp(3.5rem,8.5vw,8.5rem)] uppercase leading-[0.9]"
          >
            {title}
          </motion.h1>
          <p className="mt-6 max-w-md text-base text-white/70">{subtitle}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={banner?.ctaUrl ?? '/tienda'} className="btn-lime">
              {banner?.ctaLabel ?? 'Comprar ahora'} <ArrowUpRight size={18} />
            </Link>
            <Link href="/tienda?offers=1" className="btn border border-white/70 text-white hover:bg-white hover:text-ink">
              Ofertas
            </Link>
          </div>
        </motion.div>

        <motion.div
          className="order-1 mx-auto w-[min(78vw,30rem,62svh)] lg:order-2"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <motion.div style={{ rotate: rot }}>
            <Badge className="h-auto w-full rounded-full shadow-[0_0_90px_rgba(255,255,255,0.14)]" />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
