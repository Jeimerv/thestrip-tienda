'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, ShoppingBag, X, Disc3 } from 'lucide-react';
import { fetcher, useSettings } from '@/lib/api';
import { cartCount, useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { useQuote } from '@/lib/useQuote';
import { ProductArt } from './ProductArt';

export function CartDrawer() {
  const { items, open, setOpen, setQty, remove, couponCode } = useCart();
  const { quote } = useQuote({ items, couponCode, method: 'PICKUP' });
  const wheel = useSettings()?.wheel;
  const { data: zones } = useSWR<{ freeOver: number | null }[]>('/shipping-zones', fetcher, { revalidateOnFocus: false });

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, setOpen]);

  const freeOver = Math.min(...(zones ?? []).map((z) => z.freeOver ?? Infinity));
  const subtotal = quote?.subtotal ?? items.reduce((s, i) => s + i.price * i.qty, 0);
  const net = subtotal - (quote?.discount ?? 0);
  const progress = Number.isFinite(freeOver) ? Math.min(100, (net / freeOver) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[70] bg-ink/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Carrito de compras"
            className="fixed right-0 top-0 z-[71] flex h-full w-full max-w-md flex-col bg-paper shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          >
            <header className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
              <h2 className="font-display text-3xl uppercase">Tu carrito ({cartCount(items)})</h2>
              <button onClick={() => setOpen(false)} aria-label="Cerrar carrito" className="rounded-full p-2 hover:bg-ink hover:text-paper">
                <X size={20} />
              </button>
            </header>

            {items.length === 0 ? (
              <div className="grid flex-1 place-items-center px-8 text-center">
                <div>
                  <ShoppingBag className="mx-auto mb-4" size={40} strokeWidth={1.5} />
                  <p className="font-display text-3xl uppercase">Está vacío</p>
                  <p className="mt-2 text-sm text-mute">Agrega algo con actitud.</p>
                  <Link href="/tienda" onClick={() => setOpen(false)} className="btn-ink mt-6">
                    Ir a la tienda
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {Number.isFinite(freeOver) && (
                  <div className="border-b border-ink/10 px-6 py-4">
                    <p className="text-xs font-semibold">
                      {net >= freeOver ? '🎉 ¡Tu domicilio es gratis!' : `Te faltan ${money(freeOver - net)} para domicilio gratis`}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
                      <motion.div className="h-full bg-ink" animate={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}

                {wheel?.enabled && (
                  <p className="flex items-center gap-2 border-b border-ink/10 bg-ink px-6 py-2.5 text-xs font-semibold text-white">
                    <Disc3 size={15} className="shrink-0" />
                    {net >= wheel.minPurchase ? '¡Tienes giro en la ruleta al pagar este pedido!' : `Te faltan ${money(wheel.minPurchase - net)} para girar la ruleta de premios`}
                  </p>
                )}

                {quote && quote.issues.length > 0 && (
                  <div className="mx-6 mt-4 rounded-xl bg-flare/10 p-3 text-xs font-semibold text-flare">
                    {quote.issues.map((m) => (
                      <p key={m}>{m}</p>
                    ))}
                  </div>
                )}

                <ul className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                  {items.map((it) => {
                    const line = quote?.lines.find((l) => l.variantId === it.variantId);
                    const unavailable = !!quote && !line;
                    return (
                      <li key={it.variantId} className={`flex gap-4 ${unavailable ? 'opacity-50' : ''}`}>
                        <Link href={`/producto/${it.slug}`} onClick={() => setOpen(false)} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-smoke">
                          {it.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={it.image} alt={it.name} className="h-full w-full object-cover" />
                          ) : (
                            <ProductArt name={it.name} colors={it.colorHex ? [it.colorHex] : []} />
                          )}
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{it.name}</p>
                              <p className="label-mono mt-1 text-mute">
                                {[it.size, it.color].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                            <button onClick={() => remove(it.variantId)} aria-label={`Quitar ${it.name}`} className="self-start p-1 text-mute hover:text-ink">
                              <X size={16} />
                            </button>
                          </div>
                          <div className="mt-auto flex items-end justify-between">
                            <div className="flex items-center rounded-full border border-ink/25">
                              <button onClick={() => setQty(it.variantId, it.qty - 1)} aria-label="Disminuir" className="p-2 hover:text-flare">
                                <Minus size={14} />
                              </button>
                              <span className="w-6 text-center font-mono text-sm">{it.qty}</span>
                              <button onClick={() => setQty(it.variantId, it.qty + 1)} aria-label="Aumentar" className="p-2 hover:text-flare">
                                <Plus size={14} />
                              </button>
                            </div>
                            <div className="text-right">
                              <p className="font-mono text-sm font-bold">{money((line?.unitPrice ?? it.price) * it.qty)}</p>
                              {line && line.unitPrice < line.basePrice && <p className="font-mono text-xs text-mute line-through">{money(line.basePrice * it.qty)}</p>}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <footer className="space-y-3 border-t border-ink/10 bg-white/60 px-6 py-5">
                  <div className="flex justify-between text-sm">
                    <span>Subtotal</span>
                    <span className="font-mono font-bold">{money(subtotal)}</span>
                  </div>
                  {quote && quote.discount > 0 && (
                    <div className="flex justify-between text-sm text-emerald-700">
                      <span>Cupón {quote.coupon?.code}</span>
                      <span className="font-mono font-bold">−{money(quote.discount)}</span>
                    </div>
                  )}
                  <p className="text-xs text-mute">El domicilio y los descuentos se calculan en el checkout.</p>
                  <Link href="/checkout" onClick={() => setOpen(false)} className="btn-lime w-full" aria-disabled={!!quote?.issues.length}>
                    Finalizar compra
                  </Link>
                  <Link href="/carrito" onClick={() => setOpen(false)} className="block text-center text-xs font-semibold underline underline-offset-4">
                    Ver carrito completo
                  </Link>
                </footer>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
