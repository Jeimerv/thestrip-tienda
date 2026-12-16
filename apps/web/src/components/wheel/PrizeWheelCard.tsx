'use client';
import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { api, fetcher } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { dateShort, money } from '@/lib/format';
import { Spinner } from '../ui';
import { WheelBadge, WheelFace, type Segment } from './Wheel';

interface Spin {
  label: string;
  type: 'PERCENT' | 'FIXED' | 'FREE_SHIPPING' | 'GIFT' | 'NONE';
  couponCode: string | null;
  redeemed: boolean;
  expiresAt: string | null;
  minSubtotal: number;
  active: boolean;
}
interface State {
  show: boolean;
  title: string;
  subtitle: string;
  eligible: boolean;
  reason?: string | null;
  spin: Spin | null;
  prizes: Segment[];
}

export function PrizeWheelCard({ orderId, orderNumber }: { orderId: string; orderNumber: number }) {
  const { data, mutate } = useSWR<State>(`/orders/${orderId}/wheel`, fetcher, { refreshInterval: (d) => (d?.show && !d.spin && !d.eligible ? 8000 : 0) });
  const rotation = useMotionValue(0);
  const reduce = useReducedMotion();
  const setCoupon = useCart((s) => s.setCoupon);
  const [segments, setSegments] = useState<Segment[] | null>(null);
  const [result, setResult] = useState<Spin | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState('');

  if (!data?.show) return null;
  const prize = result ?? data.spin;
  const wheel = segments ?? data.prizes;

  async function spin() {
    setSpinning(true);
    setError('');
    try {
      const r = await api<{ prizes: Segment[]; winnerId: string; spin: Spin }>(`/orders/${orderId}/spin`, { method: 'POST', body: {} });
      setSegments(r.prizes);
      // El servidor ya decidió: la ruleta frena justo en ese segmento
      const a = 360 / r.prizes.length;
      const center = r.prizes.findIndex((p) => p.id === r.winnerId) * a + a / 2;
      const jitter = (Math.random() - 0.5) * a * 0.6;
      await animate(rotation, 360 * (reduce ? 1 : 7) - center + jitter, { duration: reduce ? 0.4 : 6, ease: [0.12, 0.7, 0.08, 1] });
      setResult(r.spin);
      mutate();
    } catch (e: any) {
      setError(e.message);
      mutate();
    } finally {
      setSpinning(false);
    }
  }

  return (
    <section className="mt-8 overflow-hidden rounded-[2rem] bg-ink p-6 text-center text-white sm:p-10" aria-label="Ruleta de premios">
      <h2 className="font-display text-5xl uppercase leading-none sm:text-7xl">{data.title}</h2>
      <p className="mx-auto mt-3 max-w-md text-sm text-white/70">{data.subtitle}</p>

      {wheel.length > 1 && (
        <div className="relative mx-auto mt-8 aspect-square w-full max-w-[26rem]">
          <div className="absolute left-1/2 top-[-10px] z-10 h-0 w-0 -translate-x-1/2 border-l-[16px] border-r-[16px] border-t-[30px] border-l-transparent border-r-transparent border-t-white drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" aria-hidden />
          <motion.div style={{ rotate: rotation }} className="h-full w-full">
            <WheelFace segments={wheel} />
          </motion.div>
          <WheelBadge />
        </div>
      )}

      <div aria-live="polite">
        {prize && !spinning ? (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 16 }} className="mt-8 rounded-3xl bg-white p-6 text-ink">
            {prize.type === 'NONE' ? (
              <>
                <p className="font-display text-4xl uppercase">{prize.label}</p>
                <p className="mt-2 text-sm text-mute">Gracias por tu compra. ¡La próxima puede ser!</p>
              </>
            ) : (
              <>
                <p className="label-mono text-mute">¡Ganaste!</p>
                <p className="mt-1 font-display text-5xl uppercase">{prize.label}</p>
                {prize.couponCode && (
                  <>
                    <button onClick={() => { navigator.clipboard?.writeText(prize.couponCode!).catch(() => {}); setCoupon(prize.couponCode!); }} className="mt-4 rounded-full border-2 border-dashed border-ink px-6 py-3 font-mono text-lg font-bold tracking-widest hover:bg-ink hover:text-white" title="Copiar y aplicar">
                      {prize.couponCode}
                    </button>
                    <p className="mt-3 text-xs text-mute">
                      {prize.active ? 'Tócalo para aplicarlo a tu próxima compra. ' : 'Este cupón ya fue usado o anulado. '}
                      {prize.minSubtotal > 0 && `Compra mínima ${money(prize.minSubtotal)}. `}
                      {prize.expiresAt && `Vence el ${dateShort(prize.expiresAt)}.`}
                    </p>
                    <Link href="/tienda" className="btn-ink mt-4">Usarlo ahora</Link>
                  </>
                )}
                {prize.type === 'GIFT' && (
                  <p className="mt-3 text-sm">
                    {prize.redeemed ? 'Ya te lo entregamos. ¡Disfrútalo!' : `Reclámalo en la tienda o te lo enviamos: muestra tu pedido #${orderNumber}.`}
                  </p>
                )}
              </>
            )}
          </motion.div>
        ) : data.eligible || spinning ? (
          <button onClick={spin} disabled={spinning} className="btn mt-8 bg-white !px-12 !py-5 text-lg text-ink hover:bg-lime">
            {spinning ? <Spinner /> : 'Girar la ruleta'}
          </button>
        ) : (
          <p className="mt-8 inline-block rounded-full border border-white/30 px-6 py-3 text-sm">{data.reason}</p>
        )}
        {error && <p className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
      </div>
    </section>
  );
}
