'use client';
import Link from 'next/link';
import { Minus, Plus, X } from 'lucide-react';
import { CouponBox } from '@/components/CouponBox';
import { ProductArt } from '@/components/ProductArt';
import { Empty } from '@/components/ui';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { useQuote } from '@/lib/useQuote';

export default function CartPage() {
  const { items, setQty, remove, couponCode } = useCart();
  const { quote } = useQuote({ items, couponCode, method: 'PICKUP' });
  const subtotal = quote?.subtotal ?? items.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <div className="mx-auto max-w-[1300px] px-4 pb-10 pt-10 sm:px-8">
      <h1 className="font-display text-6xl uppercase leading-none sm:text-8xl">Tu carrito</h1>
      {items.length === 0 ? (
        <div className="mt-10">
          <Empty title="Aún no hay nada aquí">
            <Link href="/tienda" className="btn-ink mt-4">Explorar la tienda</Link>
          </Empty>
        </div>
      ) : (
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div>
            {quote?.issues.map((m) => (
              <p key={m} className="mb-3 rounded-xl bg-flare/10 p-3 text-sm font-semibold text-flare">{m}</p>
            ))}
            <ul className="divide-y divide-ink/15 border-y border-ink/15">
              {items.map((it) => {
                const line = quote?.lines.find((l) => l.variantId === it.variantId);
                return (
                  <li key={it.variantId} className="flex gap-5 py-6">
                    <Link href={`/producto/${it.slug}`} className="h-36 w-28 shrink-0 overflow-hidden rounded-2xl bg-smoke">
                      {it.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.image} alt={it.name} className="h-full w-full object-cover" />
                      ) : (
                        <ProductArt name={it.name} colors={it.colorHex ? [it.colorHex] : []} />
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col">
                      <div className="flex justify-between gap-4">
                        <div>
                          <Link href={`/producto/${it.slug}`} className="text-lg font-semibold hover:underline">{it.name}</Link>
                          <p className="label-mono mt-1 text-mute">{[it.size, it.color].filter(Boolean).join(' · ')}</p>
                        </div>
                        <button onClick={() => remove(it.variantId)} aria-label={`Quitar ${it.name}`} className="self-start p-1 text-mute hover:text-ink"><X size={18} /></button>
                      </div>
                      <div className="mt-auto flex items-end justify-between">
                        <div className="flex items-center rounded-full border border-ink/25">
                          <button onClick={() => setQty(it.variantId, it.qty - 1)} aria-label="Menos" className="p-2.5"><Minus size={14} /></button>
                          <span className="w-8 text-center font-mono">{it.qty}</span>
                          <button onClick={() => setQty(it.variantId, it.qty + 1)} aria-label="Más" className="p-2.5"><Plus size={14} /></button>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-lg font-bold">{money((line?.unitPrice ?? it.price) * it.qty)}</p>
                          {line && line.unitPrice < line.basePrice && <p className="font-mono text-xs text-mute line-through">{money(line.basePrice * it.qty)}</p>}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <aside className="h-fit space-y-5 rounded-3xl bg-white/70 p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-3xl uppercase">Resumen</h2>
            <CouponBox error={quote?.couponError} applied={quote?.coupon?.code} />
            <dl className="space-y-2 border-t border-ink/10 pt-4 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-mono font-bold">{money(subtotal)}</dd></div>
              {!!quote?.discount && <div className="flex justify-between text-emerald-700"><dt>Descuento</dt><dd className="font-mono font-bold">−{money(quote.discount)}</dd></div>}
              <div className="flex justify-between text-mute"><dt>Domicilio</dt><dd>Se calcula en el checkout</dd></div>
            </dl>
            <Link href="/checkout" className="btn-lime w-full">Ir a pagar</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
