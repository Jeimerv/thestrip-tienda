'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useCart } from '@/lib/cart';

/** Código de cupón: al hacer clic se copia y se aplica automáticamente en el carrito. */
export function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  const setCoupon = useCart((s) => s.setCoupon);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(code).catch(() => {});
        setCoupon(code);
        setDone(true);
        setTimeout(() => setDone(false), 2200);
      }}
      className="inline-flex items-center gap-3 rounded-full border border-dashed border-lime px-5 py-3 font-mono text-sm font-bold tracking-widest text-lime transition hover:bg-lime hover:text-ink"
      title="Copiar y aplicar cupón"
    >
      {code} {done ? <Check size={16} /> : <Copy size={16} />}
      <span className="sr-only">{done ? 'Cupón aplicado' : 'Copiar cupón'}</span>
    </button>
  );
}
