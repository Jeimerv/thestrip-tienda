'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Minus, Plus, Truck } from 'lucide-react';
import { useSettings } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';
import { ProductArt } from './ProductArt';

export function ProductView({ product: p }: { product: Product }) {
  const settings = useSettings();
  const add = useCart((s) => s.add);

  const colors = useMemo(() => {
    const m = new Map<string, string | null>();
    p.variants.forEach((v) => v.color && !m.has(v.color) && m.set(v.color, v.colorHex));
    return [...m].map(([name, hex]) => ({ name, hex, available: p.variants.some((v) => v.color === name && v.stock > 0) }));
  }, [p.variants]);

  const [color, setColor] = useState<string | null>(colors.find((c) => c.available)?.name ?? colors[0]?.name ?? null);
  const sizesForColor = p.variants.filter((v) => (color ? v.color === color : true));
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [added, setAdded] = useState(false);
  const [open, setOpen] = useState<string | null>('desc');

  const needsSize = sizesForColor.some((v) => v.size);
  // Con una sola talla (p. ej. "Única") no hace falta que el cliente la elija
  const effectiveSize = size ?? (sizesForColor.length === 1 ? sizesForColor[0].size : null);
  const variant = sizesForColor.find((v) => (needsSize ? v.size === effectiveSize : true));
  const price = variant?.price ?? p.price;
  const base = variant?.basePrice ?? p.comparePrice ?? null;
  const compare = p.comparePrice && p.comparePrice > price ? p.comparePrice : base && base > price ? base : null;
  const canBuy = !!variant && variant.stock > 0;
  const artColors = colors.map((c) => c.hex).filter(Boolean) as string[];
  const selectedHex = colors.find((c) => c.name === color)?.hex;
  const image = p.images[imgIdx];

  function handleAdd() {
    if (!variant || !canBuy) return;
    add(
      { variantId: variant.id, productId: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, size: variant.size, color: variant.color, colorHex: variant.colorHex, price: variant.price, maxStock: variant.stock },
      qty,
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  }

  const addi = settings?.payments.addi && price >= (settings.payments.addiMin ?? 0);

  const sections = [
    { id: 'desc', t: 'Descripción', body: p.description || 'Pronto más detalles de esta pieza.' },
    { id: 'ship', t: 'Envíos y cambios', body: 'Enviamos a todo Colombia. Si no es tu talla o no te convence, tienes 15 días para solicitar un cambio con la prenda sin usar y con etiquetas.' },
    { id: 'pay', t: 'Medios de pago', body: 'Tarjetas débito y crédito, PSE, Nequi, Bancolombia, Addi (cuotas), contra entrega y transferencia, según disponibilidad.' },
  ];

  return (
    <div className="mx-auto grid max-w-[1500px] gap-10 px-4 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      {/* Galería */}
      <div className="grid gap-3 lg:grid-cols-[88px_1fr]">
        <div className="order-2 flex gap-3 overflow-x-auto lg:order-1 lg:flex-col no-scrollbar">
          {(p.images.length ? p.images : [null]).map((img, i) => (
            <button key={i} onClick={() => setImgIdx(i)} aria-label={`Ver imagen ${i + 1}`} className={`aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-xl border-2 lg:w-full ${i === imgIdx ? 'border-ink' : 'border-transparent opacity-60 hover:opacity-100'}`}>
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <ProductArt name={p.name} colors={artColors} />
              )}
            </button>
          ))}
        </div>
        <div className="order-1 lg:order-2">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-smoke">
            <AnimatePresence mode="wait">
              <motion.div key={imgIdx + (selectedHex ?? '')} initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="absolute inset-0">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image.url} alt={image.alt ?? p.name} className="h-full w-full object-cover" />
                ) : (
                  <ProductArt name={p.name} colors={selectedHex ? [selectedHex, ...artColors] : artColors} label={p.category?.name} />
                )}
              </motion.div>
            </AnimatePresence>
            {p.discountPercent > 0 && <span className="label-mono absolute left-4 top-4 rounded-full bg-ink px-3 py-1.5 text-white">−{p.discountPercent}%</span>}
          </div>
        </div>
      </div>

      {/* Info */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <nav className="label-mono mb-4 text-mute" aria-label="Ruta">
          <Link href="/tienda" className="hover:text-ink">Tienda</Link>
          {p.category && <> / <Link href={`/categoria/${p.category.slug}`} className="hover:text-ink">{p.category.name}</Link></>}
        </nav>
        <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">{p.name}</h1>
        <div className="mt-4 flex items-baseline gap-3">
          <span className="font-mono text-2xl font-bold">{money(price)}</span>
          {compare && <span className="font-mono text-base text-mute line-through">{money(compare)}</span>}
        </div>
        {addi && <p className="mt-2 text-sm text-mute">Compra ahora y paga después con <b className="text-ink">Addi</b> en el checkout.</p>}

        {colors.length > 0 && (
          <div className="mt-8">
            <p className="label-mono mb-3">Color: <span className="text-mute">{color}</span></p>
            <div className="flex flex-wrap gap-3">
              {colors.map((c) => (
                <button key={c.name} onClick={() => { setColor(c.name); setSize(null); setQty(1); }} title={c.name} aria-label={c.name} aria-pressed={color === c.name} className={`relative h-10 w-10 rounded-full border-2 transition ${color === c.name ? 'border-ink ring-2 ring-lime ring-offset-2 ring-offset-paper' : 'border-ink/20 hover:border-ink'} ${!c.available ? 'opacity-40' : ''}`} style={{ background: c.hex ?? '#ccc' }}>
                  {!c.available && <span className="absolute inset-0 grid place-items-center text-lg text-ink">/</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {needsSize && (
          <div className="mt-6">
            <p className="label-mono mb-3">Talla</p>
            <div className="flex flex-wrap gap-2">
              {sizesForColor.map((v) => (
                <button key={v.id} disabled={v.stock < 1} onClick={() => { setSize(v.size); setQty(1); }} aria-pressed={effectiveSize === v.size} className={`chip !min-w-[3.25rem] !py-3 ${effectiveSize === v.size ? 'chip-on' : 'chip-off'} ${v.stock < 1 ? 'cursor-not-allowed line-through opacity-35' : ''}`}>
                  {v.size}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center gap-3">
          <div className="flex items-center rounded-full border border-ink/30">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos" className="p-3.5"><Minus size={16} /></button>
            <span className="w-8 text-center font-mono">{qty}</span>
            <button onClick={() => setQty((q) => Math.min(variant?.stock ?? 1, 10, q + 1))} aria-label="Más" className="p-3.5"><Plus size={16} /></button>
          </div>
          <button onClick={handleAdd} disabled={!canBuy} className="btn-ink flex-1 !py-4">
            {added ? <><Check size={18} /> Agregado</> : !variant ? 'Elige tu talla' : canBuy ? 'Agregar al carrito' : 'Agotado'}
          </button>
        </div>
        {variant && variant.stock > 0 && variant.stock <= 5 && <p className="mt-3 text-sm font-semibold text-flare">¡Últimas {variant.stock} unidades!</p>}

        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-lime/60 px-4 py-3 text-sm font-semibold">
          <Truck size={18} /> Envíos a todo el país. Domicilio gratis según tu ciudad y valor de compra.
        </div>

        <div className="mt-8 divide-y divide-ink/15 border-y border-ink/15">
          {sections.map((s) => (
            <div key={s.id}>
              <button onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id} className="flex w-full items-center justify-between py-4 text-left font-semibold">
                {s.t}
                <ChevronDown size={18} className={`transition ${open === s.id ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence initial={false}>
                {open === s.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <p className="whitespace-pre-line pb-5 text-sm leading-relaxed text-ink/75">{s.body}</p>
                    {s.id === 'desc' && Object.keys(p.attributes).length > 0 && (
                      <dl className="mb-5 grid grid-cols-2 gap-2 text-sm">
                        {Object.entries(p.attributes).map(([k, v]) => (
                          <div key={k} className="rounded-xl bg-smoke px-3 py-2"><dt className="label-mono text-mute">{k}</dt><dd className="font-semibold">{v}</dd></div>
                        ))}
                      </dl>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
        <p className="label-mono mt-4 text-mute">SKU {variant?.sku ?? '—'}</p>
      </div>
    </div>
  );
}
