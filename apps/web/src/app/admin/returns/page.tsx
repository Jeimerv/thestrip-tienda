'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Banknote, MessageCircle, Plus, Repeat, Ticket } from 'lucide-react';
import { Badge, Card, Modal, NumberField, PageHeader, SelectField, TextArea, TextField, Toggle, toast, toastError } from '@/components/admin/kit';
import { api, can, fetcher, useSession } from '@/lib/api';
import { PAYMENT_METHOD, RESOLUTION, RETURN_STATUS, dateTime, money } from '@/lib/format';

interface Item { orderItemId: string; variantId: string | null; name: string; size: string | null; color: string | null; qty: number; unitPrice: number }
interface Ret {
  id: string; number: number; status: string; resolution: 'CREDIT' | 'MONEY' | 'EXCHANGE'; reason: string; comment: string | null; exchangeNote: string | null;
  items: Item[]; amount: number; couponCode: string | null; refundReference: string | null; adminNotes: string | null; restocked: boolean; createdAt: string;
  order: { id: string; number: number; name: string; email: string; phone: string; total: number; paymentMethod: string; paymentRef: string | null };
}
type Options = Record<string, { id: string; size: string | null; color: string | null; stock: number }[]>;

const ICON = { CREDIT: Ticket, MONEY: Banknote, EXCHANGE: Repeat };
const variantName = (v: { size: string | null; color: string | null }) => [v.size, v.color].filter(Boolean).join(' · ') || 'Única';

export default function ReturnsAdminPage() {
  const { user } = useSession();
  const [status, setStatus] = useState('');
  const { data, mutate } = useSWR<{ items: Ret[]; options: Options; counts: Record<string, number> }>(`/admin/returns${status ? `?status=${status}` : ''}`, fetcher, { refreshInterval: 30000 });
  const [resolving, setResolving] = useState<Ret | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const manage = can(user, 'orders.manage');

  async function act(r: Ret, body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      await api(`/admin/returns/${r.id}`, { method: 'PATCH', body });
      toast(ok);
      setResolving(null);
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const whatsapp = (r: Ret) => {
    const phone = r.order.phone.replace(/\D/g, '').replace(/^57/, '');
    const text = `Hola ${r.order.name.split(' ')[0]}, te escribimos de The Strip por tu solicitud #${r.number} del pedido #${r.order.number}.`;
    return `https://wa.me/57${phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <>
      <PageHeader
        title="Devoluciones"
        subtitle="El cliente la pide desde la página de su pedido (ya entregado). Aquí la resuelves en uno o dos clics: el inventario, el cupón de saldo y el correo salen solos."
        actions={manage && <button onClick={() => setCreating(true)} className="btn-ink btn-sm"><Plus size={14} /> Registrar devolución</button>}
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {[['', 'Todas'], ...Object.entries(RETURN_STATUS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
          <button key={k} onClick={() => setStatus(k)} aria-pressed={status === k} className={`rounded-full border px-4 py-2 text-xs font-bold ${status === k ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}>
            {l}{k && data?.counts[k] ? ` · ${data.counts[k]}` : ''}
          </button>
        ))}
      </div>

      {data && !data.items.length && <Card><p className="py-6 text-center text-sm text-mute">No hay solicitudes aquí.</p></Card>}
      <div className="space-y-4">
        {data?.items.map((r) => {
          const Icon = ICON[r.resolution];
          const open = r.status !== 'RESOLVED' && r.status !== 'REJECTED';
          return (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <b className="font-display text-2xl uppercase">#{r.number}</b>
                    <Badge tone={RETURN_STATUS[r.status].tone}>{RETURN_STATUS[r.status].label}</Badge>
                    <Badge><span className="inline-flex items-center gap-1"><Icon size={12} /> {RESOLUTION[r.resolution]}</span></Badge>
                    <span className="text-xs text-mute">{dateTime(r.createdAt)}</span>
                  </p>
                  <p className="mt-2 text-sm">
                    <Link href={`/admin/orders/${r.order.id}`} className="font-semibold underline">Pedido #{r.order.number}</Link> · {r.order.name} · {r.order.phone}
                  </p>
                  <ul className="mt-2 text-sm">
                    {r.items.map((i) => <li key={i.orderItemId}>{i.qty} × <b>{i.name}</b> <span className="text-mute">{variantName(i)}</span></li>)}
                  </ul>
                  <p className="mt-2 text-sm text-mute">Motivo: {r.reason}{r.comment ? ` — “${r.comment}”` : ''}</p>
                  {r.exchangeNote && <p className="text-sm text-mute">Cambio: {r.exchangeNote}</p>}
                  {r.couponCode && <p className="mt-1 text-sm">Saldo entregado: <code className="font-mono font-bold">{r.couponCode}</code></p>}
                  {r.refundReference && <p className="mt-1 text-sm">Reembolso: <b>{r.refundReference}</b></p>}
                  {r.restocked && <p className="mt-1 text-xs text-emerald-700">Las prendas ya volvieron al inventario</p>}
                </div>
                <div className="text-right">
                  <p className="label-mono text-mute">Valor</p>
                  <p className="font-display text-4xl">{money(r.amount)}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-4">
                <a href={whatsapp(r)} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><MessageCircle size={14} /> WhatsApp</a>
                {manage && open && (
                  <>
                    {r.status === 'REQUESTED' && <button disabled={busy} onClick={() => act(r, { action: 'approve' }, 'Aprobada')} className="btn-ghost btn-sm">Aprobar</button>}
                    {r.status !== 'RECEIVED' && <button disabled={busy} onClick={() => act(r, { action: 'receive', restock: true }, 'Recibida y sumada al inventario')} className="btn-ghost btn-sm">Recibí las prendas</button>}
                    <button onClick={() => setResolving(r)} className="btn-ink btn-sm">Resolver</button>
                    <button disabled={busy} onClick={() => { const note = prompt('¿Por qué se rechaza? (el cliente lo recibe por correo)'); if (note !== null) act(r, { action: 'reject', adminNotes: note }, 'Rechazada'); }} className="btn-ghost btn-sm !border-flare text-flare">Rechazar</button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {resolving && <ResolveModal r={resolving} options={data?.options ?? {}} busy={busy} onClose={() => setResolving(null)} onResolve={(body) => act(resolving, { action: 'resolve', ...body }, 'Devolución resuelta')} />}
      {creating && <CreateModal onClose={() => setCreating(false)} onCreated={() => { setCreating(false); mutate(); }} />}
      {can(user, 'settings.manage') && <ReturnSettings />}
    </>
  );
}

function ResolveModal({ r, options, busy, onClose, onResolve }: { r: Ret; options: Options; busy: boolean; onClose: () => void; onResolve: (b: Record<string, unknown>) => void }) {
  const [restock, setRestock] = useState(!r.restocked && !/defecto/i.test(r.reason));
  const [reference, setReference] = useState('');
  const [reps, setReps] = useState<Record<string, string>>({});
  return (
    <Modal open onClose={onClose} title={`Resolver #${r.number}`} footer={<><button onClick={onClose} className="btn-ghost btn-sm">Cancelar</button><button disabled={busy} onClick={() => onResolve({ restock, refundReference: reference || undefined, replacements: r.resolution === 'EXCHANGE' ? Object.entries(reps).filter(([, v]) => v).map(([orderItemId, variantId]) => ({ orderItemId, variantId })) : undefined })} className="btn-ink btn-sm">{busy ? 'Procesando…' : r.resolution === 'CREDIT' ? `Entregar saldo de ${money(r.amount)}` : r.resolution === 'MONEY' ? 'Confirmar reembolso' : 'Confirmar cambio'}</button></>}>
      <div className="space-y-4 text-sm">
        {r.resolution === 'CREDIT' && <p>Se crea un cupón de <b>{money(r.amount)}</b> para <b>{r.order.email}</b> y se le envía por correo.</p>}
        {r.resolution === 'MONEY' && (
          <>
            <p className="rounded-xl bg-smoke p-3">
              Devuelve <b>{money(r.amount)}</b>. El pedido se pagó con <b>{PAYMENT_METHOD[r.order.paymentMethod]}</b>.
              {r.order.paymentMethod === 'WOMPI' && <> Busca la transacción <code className="font-mono">{r.order.paymentRef}</code> en el panel de Wompi para anularla, o transfiere el valor.</>}
              {r.order.paymentMethod === 'ADDI' && <> Para compras con Addi, gestiona la anulación desde el portal de aliados de Addi.</>}
              {(r.order.paymentMethod === 'COD' || r.order.paymentMethod === 'TRANSFER') && <> Pide el Nequi o la cuenta por WhatsApp y transfiere.</>}
            </p>
            <TextField label="Comprobante (medio y número)" value={reference} onChange={setReference} placeholder="Nequi · M123456" required />
          </>
        )}
        {r.resolution === 'EXCHANGE' && r.items.map((i) => (
          <SelectField key={i.orderItemId} label={`Enviar en lugar de ${i.name} (${variantName(i)})`} value={reps[i.orderItemId] ?? ''} onChange={(v) => setReps({ ...reps, [i.orderItemId]: v })} placeholder="Elige talla / color…" options={(options[i.variantId ?? ''] ?? []).filter((v) => v.stock >= i.qty).map((v) => ({ value: v.id, label: `${variantName(v)} — ${v.stock} disponibles` }))} />
        ))}
        {!r.restocked && <Toggle label="Devolver las prendas al inventario" hint="Desactívalo si llegaron dañadas" checked={restock} onChange={setRestock} />}
      </div>
    </Modal>
  );
}

function CreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [number, setNumber] = useState<number | null>(null);
  const [order, setOrder] = useState<any>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [resolution, setResolution] = useState('CREDIT');
  const [reason, setReason] = useState('');

  async function load() {
    try {
      setOrder(await api(`/admin/returns/order/${number}`));
    } catch (e) {
      setOrder(null);
      toastError(e);
    }
  }
  async function save() {
    try {
      await api('/admin/returns', { body: { orderId: order.orderId, resolution, reason: reason || 'Otro', items: Object.entries(qty).filter(([, n]) => n > 0).map(([orderItemId, n]) => ({ orderItemId, qty: n })) } });
      toast('Devolución registrada');
      onCreated();
    } catch (e) {
      toastError(e);
    }
  }

  return (
    <Modal open onClose={onClose} title="Registrar devolución" footer={<><button onClick={onClose} className="btn-ghost btn-sm">Cancelar</button><button onClick={save} disabled={!order} className="btn-ink btn-sm">Registrar</button></>}>
      <div className="space-y-4">
        <div className="flex items-end gap-2">
          <NumberField label="Número de pedido" value={number} nullable onChange={setNumber} className="flex-1" />
          <button onClick={load} disabled={!number} className="btn-ghost btn-sm !py-3">Buscar</button>
        </div>
        {order && (
          <>
            <p className="text-sm">Cliente: <b>{order.name}</b></p>
            {order.items.map((i: any) => (
              <div key={i.id} className="flex items-center justify-between gap-3 text-sm">
                <span><b>{i.name}</b> <span className="text-mute">{variantName(i)}</span><br /><span className="text-xs text-mute">{i.available} por devolver</span></span>
                <input aria-label={`Cantidad de ${i.name}`} type="number" min={0} max={i.available} value={qty[i.id] ?? 0} onChange={(e) => setQty({ ...qty, [i.id]: Math.max(0, Math.min(i.available, Number(e.target.value))) })} className="field !w-20 font-mono" />
              </div>
            ))}
            <SelectField label="Motivo" value={reason} onChange={setReason} placeholder="Selecciona…" options={order.reasons.map((x: string) => ({ value: x, label: x }))} />
            <SelectField label="Solución" value={resolution} onChange={setResolution} options={Object.entries(RESOLUTION).map(([value, label]) => ({ value, label }))} />
          </>
        )}
      </div>
    </Modal>
  );
}

function ReturnSettings() {
  const { data, mutate } = useSWR<any>('/admin/settings', fetcher, { revalidateOnFocus: false });
  const [cfg, setCfg] = useState<any>(null);
  useEffect(() => { if (data) setCfg(data.returns); }, [data]);
  if (!cfg) return null;
  const set = (k: string, v: unknown) => setCfg({ ...cfg, [k]: v });
  return (
    <Card title="Reglas de devoluciones" className="mt-10">
      <div className="grid gap-4 sm:grid-cols-2">
        <Toggle label="Permitir solicitudes en línea" checked={cfg.enabled} onChange={(v) => set('enabled', v)} className="sm:col-span-2" />
        <NumberField label="Días para solicitar (desde la entrega)" value={cfg.windowDays} onChange={(v) => set('windowDays', v ?? 15)} />
        <NumberField label="Vigencia del saldo a favor (días)" value={cfg.creditDays} onChange={(v) => set('creditDays', v ?? 180)} />
        <Toggle label="Cambio de talla o color" checked={cfg.allowExchange} onChange={(v) => set('allowExchange', v)} />
        <Toggle label="Saldo a favor" checked={cfg.allowCredit} onChange={(v) => set('allowCredit', v)} />
        <Toggle label="Reembolso de dinero" checked={cfg.allowMoney} onChange={(v) => set('allowMoney', v)} />
        <TextArea label="Condiciones que ve el cliente" value={cfg.policy} onChange={(v) => set('policy', v)} rows={2} className="sm:col-span-2" />
        <button onClick={async () => { try { await api('/admin/settings/returns', { method: 'PUT', body: cfg }); toast('Reglas guardadas'); mutate(); } catch (e) { toastError(e); } }} className="btn-ink btn-sm justify-self-start">Guardar reglas</button>
      </div>
    </Card>
  );
}
