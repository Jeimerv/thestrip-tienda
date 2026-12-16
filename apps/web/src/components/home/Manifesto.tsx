'use client';
import { useRef } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion';

const TEXT = 'Nacidos para el éxito. Ropa que se nota, gorras, tenis y accesorios para estrenar. Desde Medellín, con nuevos lanzamientos cada semana.';

/** El texto se "enciende" palabra por palabra al bajar. */
export function Manifesto() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.55'] });
  const words = TEXT.split(' ');
  return (
    <section ref={ref} className="mx-auto max-w-[1300px] px-4 py-28 sm:px-8 sm:py-40">
      <p className="label-mono mb-8 text-mute">The Strip Store</p>
      <p className="font-display text-[clamp(2.6rem,7vw,6.5rem)] uppercase leading-[1.02]">
        {words.map((w, i) => (
          <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
            {w}
          </Word>
        ))}
      </p>
    </section>
  );
}

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.1, 1]);
  const y = useTransform(progress, range, [14, 0]);
  return (
    <motion.span style={{ opacity, y }} className="mr-[0.24em] inline-block">
      {children}
    </motion.span>
  );
}
