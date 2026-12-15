'use client';
import { useState } from 'react';
import { useCart } from '@/lib/cart';

export function CouponBox({ error, applied }: { error?: string; applied?: string | null }) {
  const { couponCode, setCoupon } = useCart();
  const [value, setValue] = useState(couponCode);

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setCoupon(value.trim().toUpperCase());
        }}
        className="flex gap-2"
      >
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Código de descuento" aria-label="Código de descuento" className="field !rounded-full font-mono uppercase" />
        <button type="submit" className="btn-ghost btn-sm shrink-0">Aplicar</button>
      </form>
      {applied && (
        <p className="mt-2 flex items-center justify-between text-xs font-semibold text-emerald-700">
          Cupón {applied} aplicado
          <button type="button" onClick={() => { setCoupon(''); setValue(''); }} className="underline">Quitar</button>
        </p>
      )}
      {error && couponCode && <p className="mt-2 text-xs font-semibold text-flare">{error}</p>}
    </div>
  );
}
