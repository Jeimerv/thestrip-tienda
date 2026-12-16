'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Banknote, Check, Repeat, Ticket } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { dateShort, money, RETURN_STATUS, RESOLUTION } from '@/lib/format';
import { Spinner } from './ui';

interface Data {
  eligible: boolean;
  reason: string | null;
  policy: string;
  windowDays: number;
  reasons: string[];
  resolutions: ('CREDIT' | 'MONEY' | 'EXCHANGE')[];
  items: { id: string; name: string; size: string | null; color: string | null; unitPrice: number; qty: number; available: number }[];
  requests: { number: number; status: string; resolution: string; amount: number; couponCode: string | null; createdAt: string; items: { name: string; qty: number }[] }[];
}

const OPTIONS = {
  EXCHANGE: { icon: Repeat, title: 'Cambio de talla o color', desc: 'Te enviamos la que sí es.' },
  CREDIT: { icon: Ticket, title: 'Saldo a favor', desc: 'Lo más rápido: un cupón por el valor.' },
  MONEY: { icon: Banknote, title: 'Reembolso de dinero', desc: 'Coordinamos por WhatsApp.' },
};

export function ReturnsCard({ orderId }: { orderId: string }) {
  const { data, mutate } = useSWR<Data>(`/orders/${orderId}/returns`, fetcher);
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [resolution, setResolution] = useState<'CREDIT' | 'MONEY' | 'EXCHANGE' | ''>('');
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!data || (!data.eligible && !data.requests.length)) return null;
  const chosen = data.items.filter((i) => (qty[i.id] ?? 0) > 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!chosen.length) return setError('Marca al menos un producto');
    if (!resolution) return setError('Elige qué prefieres');
    setBusy(true);
    try {
      await api(`/orders/${orderId}/returns`, {
        body: { items: chosen.map((i) => ({ orderItemId: i.id, qty: qty[i.id] })), resolution, reason, comment: comment || undefined, exchangeNote: resolution === 'EXCHANGE' ? note || undefined : undefined },
      });
      setOpen(false);
      setQty({});
      mutate();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 rounded-3xl border border-ink/15 bg-white/70 p-6" aria-label="Devoluciones y cambios">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl uppercase">Cambios y devoluciones</h2>
        {data.eligible && !open && <button onClick={() => setOpen(true)} className="btn-ghost btn-sm">Devolver o cambiar</button>}
      </div>

      {data.requests.map((r) => (
        <div key={r.number} className="mt-4 rounded-2xl bg-smoke p-4 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <b>Solicitud #{r.number}</b>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${RETURN_STATUS[r.status].tone}`}>{RETURN_STATUS[r.status].label}</span>
            <span className="text-mute">{RESOLUTION[r.resolution]} · {money(r.amount)} · {dateShort(r.createdAt)}</span>
          </p>
          <p className="mt-1 text-mute">{r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</p>
          {r.couponCode && <p className="mt-2">Tu saldo: <code className="rounded-lg bg-ink px-2 py-1 font-mono text-white">{r.couponCode}</code></p>}
        </div>
      ))}

      {open && (
        <form onSubmit={submit} className="mt-5 space-y-5">
          <fieldset>
            <legend className="label-mono mb-2 text-mute">1 · ¿Qué quieres devolver?</legend>
            {data.items.filter((i) => i.available > 0).map((i) => (
              <label key={i.id} className={`mb-2 flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 text-sm ${qty[i.id] ? 'border-ink bg-white' : 'border-ink/10'}`}>
                <input type="checkbox" checked={!!qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: e.target.checked ? 1 : 0 })} className="h-5 w-5 accent-ink" />
                <span className="flex-1"><b>{i.name}</b><br /><span className="label-mono text-mute">{[i.size, i.color].filter(Boolean).join(' · ')}</span></span>
                {i.available > 1 && !!qty[i.id] && (
                  <select aria-label="Cantidad" value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })} className="rounded-full border border-ink/20 bg-white px-2 py-1 font-mono">
                    {Array.from({ length: i.available }, (_, k) => <option key={k + 1}>{k + 1}</option>)}
                  </select>
                )}
                <span className="font-mono font-bold">{money(i.unitPrice)}</span>
              </label>
            ))}
          </fieldset>

          <label className="block">
            <span className="label-mono mb-2 block text-mute">2 · Motivo</span>
            <select required value={reason} onChange={(e) => setReason(e.target.value)} className="field">
              <option value="">Selecciona…</option>
              {data.reasons.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>

          <fieldset>
            <legend className="label-mono mb-2 text-mute">3 · ¿Qué prefieres?</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {data.resolutions.map((k) => {
                const { icon: Icon, title, desc } = OPTIONS[k];
                return (
                  <button type="button" key={k} onClick={() => setResolution(k)} aria-pressed={resolution === k} className={`relative rounded-2xl border-2 p-4 text-left ${resolution === k ? 'border-ink bg-white' : 'border-ink/15'}`}>
                    {resolution === k && <Check size={16} className="absolute right-3 top-3" />}
                    <Icon size={22} strokeWidth={1.6} />
                    <span className="mt-2 block text-sm font-semibold">{title}</span>
                    <span className="text-xs text-mute">{desc}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {resolution === 'EXCHANGE' && (
            <label className="block">
              <span className="label-mono mb-2 block text-mute">¿Qué talla o color quieres?</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="field" placeholder="Ej: talla L, color negro" />
            </label>
          )}
          <label className="block">
            <span className="label-mono mb-2 block text-mute">Comentario (opcional)</span>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={400} rows={2} className="field" />
          </label>

          <p className="text-xs text-mute">{data.policy} Tienes {data.windowDays} días desde la entrega.</p>
          {error && <p role="alert" className="text-sm font-semibold text-flare">{error}</p>}
          <div className="flex gap-3">
            <button disabled={busy} className="btn-ink">{busy ? <Spinner /> : 'Enviar solicitud'}</button>
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost">Cancelar</button>
          </div>
        </form>
      )}
    </section>
  );
}
