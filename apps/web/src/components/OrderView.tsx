'use client';
import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Check } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { PAYMENT_METHOD, PAYMENT_STATUS, ORDER_STATUS, dateTime, money } from '@/lib/format';
import type { PublicOrder } from '@/lib/types';
import { ProductArt } from './ProductArt';
import { ReturnsCard } from './ReturnsCard';
import { PrizeWheelCard } from './wheel/PrizeWheelCard';
import { Spinner } from './ui';

const STEPS = [
  { k: 'PENDING', l: 'Recibido' },
  { k: 'PAID', l: 'Pagado' },
  { k: 'PROCESSING', l: 'Preparando' },
  { k: 'SHIPPED', l: 'Enviado' },
  { k: 'DELIVERED', l: 'Entregado' },
];

export function OrderView({ id, fresh }: { id: string; fresh?: boolean }) {
  const { data: o, error, mutate } = useSWR<PublicOrder>(`/orders/${id}`, fetcher, {
    refreshInterval: (d) => (d && d.status === 'PENDING' && (d.paymentMethod === 'WOMPI' || d.paymentMethod === 'ADDI') ? 6000 : 0),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (error) return <p className="py-32 text-center font-display text-4xl uppercase">Pedido no encontrado</p>;
  if (!o) return <div className="grid place-items-center py-40"><Spinner className="h-8 w-8" /></div>;

  const idx = STEPS.findIndex((s) => s.k === o.status);
  const cancelled = o.status === 'CANCELLED' || o.status === 'REFUNDED';
  const needsPayment = o.status === 'PENDING' && (o.paymentMethod === 'WOMPI' || o.paymentMethod === 'ADDI') && o.paymentStatus !== 'APPROVED';

  async function retry(method?: 'WOMPI' | 'ADDI') {
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ payment: { redirectUrl?: string } }>(`/orders/${id}/pay`, { body: { paymentMethod: method } });
      if (r.payment.redirectUrl) window.location.href = r.payment.redirectUrl;
      else mutate();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-10 pt-10 sm:px-8">
      <p className="label-mono text-mute">{fresh ? '¡Gracias por tu compra!' : 'Seguimiento de pedido'}</p>
      <h1 className="mt-2 font-display text-6xl uppercase leading-none sm:text-8xl">Pedido #{o.number}</h1>
      <p className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
        <span className="text-mute">{dateTime(o.createdAt)} · {PAYMENT_METHOD[o.paymentMethod]} · Pago {PAYMENT_STATUS[o.paymentStatus].toLowerCase()}</span>
      </p>

      {!cancelled && (
        <ol className="mt-10 grid grid-cols-5 gap-1" aria-label="Progreso del pedido">
          {STEPS.map((s, i) => {
            const done = i <= idx;
            return (
              <li key={s.k} className="text-center">
                <div className={`mx-auto grid h-9 w-9 place-items-center rounded-full border-2 ${done ? 'border-ink bg-lime' : 'border-ink/20'}`}>{done && <Check size={16} />}</div>
                <p className={`label-mono mt-2 !text-[10px] ${done ? '' : 'text-mute'}`}>{s.l}</p>
              </li>
            );
          })}
        </ol>
      )}

      {needsPayment && (
        <div className="mt-8 rounded-3xl bg-lime p-6">
          <p className="font-display text-3xl uppercase">Falta completar tu pago</p>
          <p className="mt-1 text-sm">Reservamos tu pedido por un tiempo limitado.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={() => retry()} disabled={busy} className="btn-ink">{busy ? <Spinner /> : `Pagar con ${o.paymentMethod === 'ADDI' ? 'Addi' : 'Wompi'}`}</button>
            {o.paymentMethod === 'ADDI' && <button onClick={() => retry('WOMPI')} disabled={busy} className="btn-ghost">Pagar con tarjeta / PSE</button>}
          </div>
          {err && <p className="mt-3 text-sm font-semibold text-flare">{err}</p>}
        </div>
      )}

      {o.paymentMethod === 'TRANSFER' && o.status === 'PENDING' && (
        <div className="mt-8 rounded-3xl border-2 border-ink p-6">
          <p className="font-display text-2xl uppercase">Pago por transferencia</p>
          <p className="mt-2 text-sm">{o.transferInstructions}</p>
          <p className="mt-2 text-sm font-semibold">Referencia: pedido #{o.number} · Valor: {money(o.total)}</p>
        </div>
      )}
      {o.paymentMethod === 'COD' && o.status === 'PENDING' && (
        <p className="mt-8 rounded-3xl bg-smoke p-6 text-sm">Pagarás <b>{money(o.total)}</b> en efectivo al recibir tu pedido. Te contactaremos para confirmar el envío.</p>
      )}

      <PrizeWheelCard orderId={id} orderNumber={o.number} />

      {o.trackingNumber && (
        <div className="mt-8 rounded-3xl bg-ink p-6 text-paper">
          <p className="label-mono text-lime">Guía de envío</p>
          <p className="mt-2 font-display text-4xl">{o.carrier} · {o.trackingNumber}</p>
        </div>
      )}

      <div className="mt-10 grid gap-8 md:grid-cols-[1fr_300px]">
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {o.items.map((i, k) => (
            <li key={k} className="flex gap-4 py-4">
              <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-smoke">
                {i.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ProductArt name={i.name} colors={[]} />
                )}
              </div>
              <div className="flex-1 text-sm">
                <p className="font-semibold">{i.name}</p>
                <p className="label-mono text-mute">{[i.size, i.color].filter(Boolean).join(' · ')} × {i.qty}</p>
              </div>
              <p className="font-mono text-sm font-bold">{money(i.unitPrice * i.qty)}</p>
            </li>
          ))}
        </ul>
        <div className="space-y-4 text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-mono">{money(o.subtotal)}</dd></div>
            {o.discount > 0 && <div className="flex justify-between text-emerald-700"><dt>Descuento {o.couponCode}</dt><dd className="font-mono">−{money(o.discount)}</dd></div>}
            <div className="flex justify-between"><dt>Domicilio</dt><dd className="font-mono">{o.shipping ? money(o.shipping) : 'Gratis'}</dd></div>
            <div className="flex justify-between border-t border-ink/10 pt-2 text-base font-bold"><dt>Total</dt><dd className="font-mono">{money(o.total)}</dd></div>
          </dl>
          <div className="rounded-2xl bg-white/70 p-4">
            <p className="label-mono mb-1 text-mute">{o.shipMethod === 'PICKUP' ? 'Retiro en tienda' : 'Entrega'}</p>
            {o.shipMethod === 'DELIVERY' ? <p>{o.shipAddress}<br />{o.shipCity}, {o.shipDepartment}</p> : <p>Te avisaremos cuando esté listo.</p>}
          </div>
        </div>
      </div>

      <ReturnsCard orderId={id} />

      <div className="mt-10 flex gap-3">
        <Link href="/tienda" className="btn-ink">Seguir comprando</Link>
        <Link href="/cuenta" className="btn-ghost">Mis pedidos</Link>
      </div>
    </div>
  );
}
