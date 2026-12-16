'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type { Category } from '@/lib/types';
import { cutoutUrl } from './cutout';

/** En computador, bajar la página desliza las categorías de lado. En el celular se deslizan con el dedo. */
export function CategoryRail({ categories }: { categories: Category[] }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [distance, setDistance] = useState(0);

  useEffect(() => {
    const measure = () => {
      const t = track.current;
      if (!t || window.innerWidth < 1024) return setDistance(0);
      setDistance(Math.max(0, t.scrollWidth - window.innerWidth));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [categories.length]);

  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });
  const x = useTransform(smooth, [0, 1], [0, -distance]);

  if (!categories.length) return null;

  return (
    <section ref={section} style={distance ? { height: `calc(100svh + ${distance}px)` } : undefined} className="bg-ink text-white">
      <div className={distance ? 'sticky top-16 flex h-[calc(100svh-4rem)] flex-col justify-center overflow-hidden' : 'py-16'}>
        <div className="mb-8 flex items-end justify-between px-4 sm:px-8">
          <h2 className="font-display text-6xl uppercase leading-none sm:text-8xl">Explora</h2>
          <p className="label-mono flex items-center gap-2 text-white/60">Desliza <ArrowRight size={14} /></p>
        </div>
        <motion.ul
          ref={track}
          style={distance ? { x } : undefined}
          className={`flex gap-4 px-4 sm:px-8 ${distance ? 'w-max' : 'no-scrollbar snap-x snap-mandatory overflow-x-auto pb-4'}`}
        >
          {categories.map((c, i) => {
            const art = cutoutUrl(c.image);
            return (
              <motion.li key={c.id} whileHover={{ y: -14 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="shrink-0 snap-start">
                <Link href={`/categoria/${c.slug}`} className={`group relative flex h-[58svh] max-h-[34rem] w-[72vw] max-w-[23rem] flex-col justify-between overflow-hidden rounded-[2rem] p-6 ${i % 2 ? 'bg-white text-ink' : 'bg-smoke text-ink'}`}>
                  <div className="flex items-start justify-between">
                    <span className="font-display text-6xl leading-none text-ink/15">{String(i + 1).padStart(2, '0')}</span>
                    <span className="rounded-full border border-ink p-2 transition group-hover:rotate-45 group-hover:bg-ink group-hover:text-white"><ArrowUpRight size={20} /></span>
                  </div>
                  {art && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={art} alt="" loading="lazy" className="pointer-events-none mx-auto h-[52%] w-[82%] object-contain drop-shadow-[0_18px_18px_rgba(0,0,0,0.2)] transition duration-500 group-hover:-rotate-6 group-hover:scale-110" />
                  )}
                  <div>
                    <h3 className="font-display text-5xl uppercase leading-[0.92]">{c.name}</h3>
                    <p className="label-mono mt-2 text-mute">{c.productCount} productos</p>
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      </div>
    </section>
  );
}
