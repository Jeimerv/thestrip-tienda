'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { api } from '@/lib/api';

export default function TrackingPage() {
  const router = useRouter();
  const [number, setNumber] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api<{ publicId: string }>('/orders/lookup', { body: { number: Number(number), email } });
      router.push(`/pedido/${r.publicId}`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <p className="label-mono text-mute">Tu pedido</p>
      <h1 className="mt-2 font-display text-6xl uppercase leading-[0.95] sm:text-7xl">Rastrear, cambiar o girar</h1>
      <p className="mt-4 text-sm text-mute">Con tu número de pedido y tu correo puedes ver el envío, pedir un cambio o devolución y usar tu giro en la ruleta.</p>
      <form onSubmit={submit} className="mt-8 space-y-4 rounded-3xl bg-white/70 p-6">
        <label className="block">
          <span className="label-mono mb-1.5 block text-mute">Número de pedido</span>
          <input required inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ''))} className="field font-mono" placeholder="Ej: 12" />
        </label>
        <label className="block">
          <span className="label-mono mb-1.5 block text-mute">Correo de la compra</span>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="email" />
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-flare">{error}</p>}
        <button disabled={busy} className="btn-ink w-full">{busy ? <Spinner /> : 'Ver mi pedido'}</button>
      </form>
    </div>
  );
}
