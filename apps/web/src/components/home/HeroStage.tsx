'use client';
import Link from 'next/link';
import { useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { Banner } from '@/lib/types';
import { Badge } from '../Brand';
import { Marquee } from '../ui';

// Prendas que orbitan el sello. depth = cuánto se mueven con el cursor.
const FLOATERS = [
  { src: '/cutouts/hero-gorra.svg', alt: 'Gorra', pos: 'left-[4%] top-[12%] w-[24vw] sm:w-[15vw]', depth: 40, rot: -14, delay: 0.5 },
  { src: '/cutouts/hero-gafas.svg', alt: 'Gafas', pos: 'right-[5%] top-[11%] w-[24vw] sm:w-[14vw]', depth: 70, rot: 12, delay: 0.62 },
  { src: '/cutouts/hero-camiseta.svg', alt: 'Camiseta', pos: 'left-[2%] top-[43%] hidden w-[17vw] sm:block', depth: 26, rot: 8, delay: 0.74 },
  { src: '/cutouts/hero-tenis.svg', alt: 'Tenis', pos: 'right-[2%] top-[79%] w-[24vw] sm:top-[48%] sm:right-[3%] sm:w-[18vw]', depth: 55, rot: -10, delay: 0.86 },
  { src: '/cutouts/hero-reloj.svg', alt: 'Reloj', pos: 'left-[20%] top-[68%] hidden w-[6vw] lg:block', depth: 90, rot: 18, delay: 0.98 },
  { src: '/cutouts/hero-morral.svg', alt: 'Bolso', pos: 'right-[21%] top-[70%] hidden w-[8vw] lg:block', depth: 34, rot: -8, delay: 1.1 },
];

export function HeroStage({ banner }: { banner?: Banner }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 18 });
  const sy = useSpring(my, { stiffness: 60, damping: 18 });
  const px = useTransform(sx, [-0.5, 0.5], ['20%', '80%']);
  const py = useTransform(sy, [-0.5, 0.5], ['20%', '80%']);
  const spotlight = useMotionTemplate`radial-gradient(38rem circle at ${px} ${py}, rgba(255,255,255,0.16), transparent 60%)`;

  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const badgeScale = useTransform(scrollYProgress, [0, 1], [1, 1.5]);
  const badgeRotate = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const spread = useTransform(scrollYProgress, [0, 1], [1, 3.2]);

  const title = banner?.title ?? 'Nacidos para el éxito';

  return (
    <section
      ref={ref}
      onPointerMove={(e) => {
        if (reduce) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      className="relative isolate overflow-hidden bg-ink text-white"
    >
      <motion.div aria-hidden style={{ background: spotlight }} className="pointer-events-none absolute inset-0 -z-10" />

      {/* Tipografía cinética de fondo */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 flex select-none flex-col justify-between py-4 font-display text-[17vh] uppercase leading-none text-white/[0.06] [&_.text-lime]:text-white/10">
        <Marquee items={['The Strip', 'Store', 'Medellín']} separator="✦" />
        <div className="[&>div>div]:[animation-direction:reverse]"><Marquee items={['Nuevo drop', 'Cada semana', 'Streetwear']} separator="✦" /></div>
        <Marquee items={['Estrena', 'The Strip', 'Con actitud']} separator="✦" />
      </div>

      {FLOATERS.map((f) => (
        <Floater key={f.src} {...f} sx={sx} sy={sy} spread={spread} />
      ))}

      <div className="relative mx-auto flex min-h-[calc(100svh-6.5rem)] max-w-[1500px] flex-col items-center justify-center px-4 py-8 text-center">
        <motion.div style={{ scale: badgeScale, rotate: badgeRotate, opacity: fade }} className="w-[min(62vw,23rem,40svh)]">
          <motion.div initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 90, damping: 14, delay: 0.1 }}>
            <Badge className="h-auto w-full rounded-full shadow-[0_0_110px_rgba(255,255,255,0.18)]" />
          </motion.div>
        </motion.div>

        <h1 className="mt-6 max-w-4xl font-display text-[clamp(2.6rem,7vw,6.5rem)] uppercase leading-[0.92]" aria-label={title}>
          {title.split(' ').map((w, i) => (
            // El relleno superior evita que se corten las tildes (É, Á)
            <span key={i} className="-mt-[0.18em] mr-[0.22em] inline-block overflow-hidden pb-[0.06em] pt-[0.18em] align-top" aria-hidden>
              <motion.span className="inline-block" initial={{ y: '115%', rotate: 8 }} animate={{ y: 0, rotate: 0 }} transition={{ duration: 0.8, delay: 0.35 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}>
                {w}
              </motion.span>
            </span>
          ))}
        </h1>
        {banner?.subtitle && <p className="mt-4 max-w-md text-sm text-white/70">{banner.subtitle}</p>}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={banner?.ctaUrl ?? '/tienda'} className="btn-lime">
            {banner?.ctaLabel ?? 'Comprar ahora'} <ArrowUpRight size={18} />
          </Link>
          <Link href="/tienda?offers=1" className="btn border border-white/70 text-white hover:bg-white hover:text-ink">Ofertas</Link>
        </motion.div>
        <motion.p animate={{ y: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 1.6 }} className="label-mono mt-6 flex items-center gap-2 text-white/50">
          Baja y arma tu estrén <ArrowDown size={14} />
        </motion.p>
      </div>
    </section>
  );
}

function Floater({ src, alt, pos, depth, rot, delay, sx, sy, spread }: (typeof FLOATERS)[number] & { sx: MotionValue<number>; sy: MotionValue<number>; spread: MotionValue<number> }) {
  const x = useTransform(sx, (v) => v * depth * 2);
  const y = useTransform(sy, (v) => v * depth * 2);
  return (
    <motion.div style={{ x, y, scale: spread }} className={`pointer-events-none absolute z-0 ${pos}`}>
      <motion.div initial={{ scale: 0, opacity: 0, rotate: rot - 60 }} animate={{ scale: 1, opacity: 1, rotate: rot }} transition={{ type: 'spring', stiffness: 120, damping: 13, delay }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full animate-floaty drop-shadow-[0_18px_30px_rgba(255,255,255,0.18)]" style={{ animationDelay: `${delay}s` }} />
      </motion.div>
    </motion.div>
  );
}
