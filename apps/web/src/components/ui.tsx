'use client';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Cinta infinita de texto. `items` se repite para que el bucle sea continuo. */
export function Marquee({
  items,
  className = '',
  speed = 'normal',
  separator = '✦',
}: {
  items: string[];
  className?: string;
  speed?: 'normal' | 'fast';
  separator?: string;
}) {
  const row = (key: string) => (
    <div key={key} className="flex shrink-0 items-center" aria-hidden={key === 'b'}>
      {items.map((t, i) => (
        <span key={i} className="flex items-center">
          <span className="whitespace-nowrap px-6">{t}</span>
          <span className="text-lime">{separator}</span>
        </span>
      ))}
    </div>
  );
  return (
    <div className={`flex overflow-hidden ${className}`}>
      <div className={`flex shrink-0 ${speed === 'fast' ? 'animate-marquee-fast' : 'animate-marquee'}`} style={{ width: 'max-content' }}>
        {row('a')}
        {row('b')}
        {row('c')}
        {row('d')}
      </div>
    </div>
  );
}

export function Logo({ name = 'THE STRIP', className = '' }: { name?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display uppercase leading-none tracking-[0.06em] ${className}`}>
      <span className="flex h-[0.95em] items-stretch gap-[3px]" aria-hidden>
        <i className="block w-[0.14em] bg-current" />
        <i className="block w-[0.14em] bg-current" />
        <i className="block w-[0.14em] bg-lime" style={{ boxShadow: '0 0 0 1px currentColor' }} />
      </span>
      {name}
    </span>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-ink/25 px-6 py-20 text-center">
      <p className="font-display text-4xl uppercase">{title}</p>
      {children && <div className="mt-3 max-w-md text-sm text-mute">{children}</div>}
    </div>
  );
}
