'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { Spinner } from '@/components/ui';
import type { PublicOrder } from '@/lib/types';

function Result() {
  const sp = useSearchParams();
  const orderId = sp.get('pedido');
  const txId = sp.get('id');
  const clearCart = useCart((s) => s.clear);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [tries, setTries] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) return;
    let stop = false;
    (async () => {
      try {
        // Wompi devuelve el id de la transacción: se confirma contra su API.
        if (txId) await api('/payments/wompi/confirm', { body: { transactionId: txId, orderPublicId: orderId } }).catch(() => {});
        for (let i = 0; i < 10 && !stop; i++) {
          const o = await api<PublicOrder>(`/orders/${orderId}`);
          setOrder(o);
          setTries(i + 1);
          if (o.status !== 'PENDING' || o.paymentStatus === 'DECLINED' || o.paymentStatus === 'ERROR') {
            if (o.paymentStatus === 'APPROVED') clearCart();
            break;
          }
          await new Promise((r) => setTimeout(r, 3000));
        }
      } catch (e: any) {
        setError(e.message);
      }
    })();
    return () => {
      stop = true;
    };
  }, [orderId, txId, clearCart]);

  if (!orderId || error) {
    return <Box tone="bg-ink text-paper" title="No encontramos tu pedido"><Link href="/cuenta" className="btn-lime mt-6">Ir a mis pedidos</Link></Box>;
  }
  if (!order) return <div className="grid place-items-center py-40"><Spinner className="h-8 w-8" /></div>;

  if (order.paymentStatus === 'APPROVED') {
    return (
      <Box tone="bg-lime" title="¡Pago aprobado!" sub={`Pedido #${order.number} confirmado. Te enviamos el detalle a ${order.email}.`}>
        <Link href={`/pedido/${order.publicId}?nuevo=1`} className="btn-ink mt-6">Ver mi pedido</Link>
      </Box>
    );
  }
  if (order.paymentStatus === 'DECLINED' || order.paymentStatus === 'ERROR' || order.status === 'CANCELLED') {
    return (
      <Box tone="bg-flare text-white" title="No se pudo completar el pago" sub="Puedes intentarlo de nuevo con el mismo pedido o con otro medio de pago.">
        <Link href={`/pedido/${order.publicId}`} className="btn-ink mt-6">Reintentar pago</Link>
      </Box>
    );
  }
  return (
    <Box tone="bg-smoke" title="Estamos confirmando tu pago" sub={tries >= 10 ? 'Está tardando más de lo normal. Te avisaremos por correo apenas se confirme.' : 'Esto toma unos segundos…'}>
      {tries < 10 ? <Spinner className="mt-6 h-7 w-7" /> : null}
      <Link href={`/pedido/${order.publicId}`} className="btn-ghost mt-6">Ver estado del pedido</Link>
    </Box>
  );
}

function Box({ tone, title, sub, children }: { tone: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <div className={`rounded-[2rem] p-10 text-center ${tone}`}>
        <h1 className="font-display text-5xl uppercase leading-none sm:text-7xl">{title}</h1>
        {sub && <p className="mx-auto mt-4 max-w-md text-sm">{sub}</p>}
        <div className="flex flex-col items-center">{children}</div>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense>
      <Result />
    </Suspense>
  );
}
