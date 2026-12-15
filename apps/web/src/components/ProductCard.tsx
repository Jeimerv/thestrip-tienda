'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';
import { ProductArt } from './ProductArt';

const isNew = (p: Product) => p.tags.includes('nuevo') || Date.now() - new Date(p.createdAt).getTime() < 14 * 86400000;

export function ProductCard({ product: p, priority = false }: { product: Product; priority?: boolean }) {
  const colors = [...new Map(p.variants.filter((v) => v.colorHex).map((v) => [v.color, v.colorHex!])).values()];
  const [img1, img2] = p.images;

  return (
    <motion.article initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5 }}>
      <Link href={`/producto/${p.slug}`} className="group block" aria-label={p.name}>
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-smoke">
          {img1 ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img1.url} alt={img1.alt ?? p.name} loading={priority ? 'eager' : 'lazy'} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              {img2 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img2.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:opacity-100" />
              )}
            </>
          ) : (
            <div className="h-full w-full transition duration-700 group-hover:scale-105">
              <ProductArt name={p.name} colors={colors} label={p.category?.name} />
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {p.discountPercent > 0 && <span className="label-mono rounded-full bg-flare px-2.5 py-1 text-white">−{p.discountPercent}%</span>}
            {isNew(p) && p.discountPercent === 0 && <span className="label-mono rounded-full bg-lime px-2.5 py-1 text-ink">Nuevo</span>}
          </div>

          {!p.inStock && (
            <div className="absolute inset-0 grid place-items-center bg-paper/70 backdrop-blur-[2px]">
              <span className="label-mono rounded-full bg-ink px-4 py-2 text-paper">Agotado</span>
            </div>
          )}

          <div className="absolute inset-x-3 bottom-3 translate-y-3 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
            <span className="btn-ink btn-sm w-full">Ver producto →</span>
          </div>
        </div>

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold leading-tight">{p.name}</h3>
            <div className="mt-1.5 flex items-center gap-1.5">
              {colors.slice(0, 5).map((c) => (
                <span key={c} className="h-3 w-3 rounded-full border border-ink/30" style={{ background: c }} />
              ))}
              {colors.length > 5 && <span className="label-mono text-mute">+{colors.length - 5}</span>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-mono text-sm font-bold">{money(p.price)}</div>
            {p.comparePrice && <div className="font-mono text-xs text-mute line-through">{money(p.comparePrice)}</div>}
          </div>
        </div>
      </Link>
    </motion.article>
  );
}
