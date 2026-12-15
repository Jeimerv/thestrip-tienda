'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { ArrowLeft } from 'lucide-react';
import { Badge, Card, PageHeader, SelectField, TextArea, TextField, toast, toastError } from '@/components/admin/kit';
import { Spinner } from '@/components/ui';
import { api, fetcher, useSession, can } from '@/lib/api';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, dateTime, money } from '@/lib/format';

const FLOW = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useSession();
  const { data: o, mutate } = useSWR<any>(`/admin/orders/${id}`, fetcher);
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const canManage = can(user, 'orders.manage');

  useEffect(() => {
    if (o) {
      setCarrier(o.carrier ?? '');
      setTracking(o.trackingNumber ?? '');
      setNotes(o.adminNotes ?? '');
    }
  }, [o?.id, o?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  async function patch(body: Record<string, unknown>, ok = 'Pedido actualizado') {
    setBusy(true);
    try {
      await api(`/admin/orders/${id}`, { method: 'PATCH', body });
      toast(ok);
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!o) return <div className="grid place-items-center py-32"><Spinner className="h-8 w-8" /></div>;
  const next = FLOW[FLOW.indexOf(o.status) + 1];
  const closed = o.status === 'CANCELLED' || o.status === 'REFUNDED';

  return (
    <>
      <Link href="/admin/orders" className="label-mono mb-4 inline-flex items-center gap-1.5 text-mute hover:text-ink"><ArrowLeft size={14} /> Pedidos</Link>
      <PageHeader
        title={`Pedido #${o.number}`}
        subtitle={`${dateTime(o.createdAt)} · ${PAYMENT_METHOD[o.paymentMethod]}`}
        actions={<><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge><Badge tone={o.paymentStatus === 'APPROVED' ? 'bg-lime' : 'bg-smoke'}>Pago: {PAYMENT_STATUS[o.paymentStatus]}</Badge></>}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Productos">
            <ul className="divide-y divide-ink/10">
              {o.items.map((i: any) => (
                <li key={i.id} className="flex items-center gap-4 py-3 text-sm">
                  <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-smoke">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.image && <img src={i.image} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="flex-1"><b>{i.name}</b><br /><span className="label-mono text-mute">{[i.size, i.color].filter(Boolean).join(' · ')} · {i.sku}</span></div>
                  <span className="font-mono">{money(i.unitPrice)} × {i.qty}</span>
                  <b className="w-28 text-right font-mono">{money(i.unitPrice * i.qty)}</b>
                </li>
              ))}
            </ul>
            <dl className="ml-auto mt-4 max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-mono">{money(o.subtotal)}</dd></div>
              {o.discount > 0 && <div className="flex justify-between text-emerald-700"><dt>Descuento {o.couponCode}</dt><dd className="font-mono">−{money(o.discount)}</dd></div>}
              <div className="flex justify-between"><dt>Domicilio</dt><dd className="font-mono">{money(o.shipping)}</dd></div>
              <div className="flex justify-between border-t border-ink/10 pt-2 text-base font-bold"><dt>Total</dt><dd className="font-mono">{money(o.total)}</dd></div>
            </dl>
          </Card>

          <Card title="Pagos registrados">
            {o.payments.length === 0 ? <p className="text-sm text-mute">Sin intentos de pago registrados todavía.</p> : (
              <ul className="divide-y divide-ink/10 text-sm">
                {o.payments.map((p: any) => (
                  <li key={p.id} className="flex items-center justify-between py-2.5">
                    <span><b>{PAYMENT_METHOD[p.provider]}</b> <span className="font-mono text-xs text-mute">{p.providerRef}</span><br /><span className="text-xs text-mute">{dateTime(p.createdAt)}</span></span>
                    <span className="flex items-center gap-3"><Badge tone={p.status === 'APPROVED' ? 'bg-lime' : 'bg-smoke'}>{PAYMENT_STATUS[p.status]}</Badge><b className="font-mono">{money(p.amount)}</b></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {canManage && !closed && (
            <Card title="Gestionar">
              <div className="space-y-3">
                {next && <button disabled={busy} onClick={() => patch({ status: next })} className="btn-lime w-full">Marcar como {ORDER_STATUS[next].label.toLowerCase()}</button>}
                <SelectField label="Cambiar estado" value={o.status} onChange={(v) => patch({ status: v })} options={Object.entries(ORDER_STATUS).map(([value, s]) => ({ value, label: s.label }))} />
                {o.paymentMethod === 'TRANSFER' && o.paymentStatus !== 'APPROVED' && <button disabled={busy} onClick={() => patch({ status: 'PAID' }, 'Pago confirmado')} className="btn-ink w-full">Confirmar transferencia recibida</button>}
                <button disabled={busy} onClick={() => confirm('¿Cancelar el pedido y devolver el stock al inventario?') && patch({ status: 'CANCELLED' }, 'Pedido cancelado')} className="btn-ghost w-full !border-flare text-flare hover:!bg-flare hover:text-white">Cancelar pedido</button>
              </div>
            </Card>
          )}

          <Card title="Cliente y entrega">
            <p className="text-sm"><b>{o.name}</b><br />{o.email}<br />{o.phone}{o.docNumber && <><br />{o.docType} {o.docNumber}</>}</p>
            <div className="mt-4 rounded-xl bg-smoke p-3 text-sm">
              <p className="label-mono mb-1 text-mute">{o.shipMethod === 'PICKUP' ? 'Retiro en tienda' : 'Domicilio'}</p>
              {o.shipMethod === 'DELIVERY' && <p>{o.shipAddress}<br />{o.shipCity}, {o.shipDepartment}{o.shipNotes && <><br /><i>{o.shipNotes}</i></>}</p>}
            </div>
          </Card>

          {canManage && (
            <Card title="Despacho y notas">
              <div className="space-y-3">
                <TextField label="Transportadora" value={carrier} onChange={setCarrier} placeholder="Servientrega, Coordinadora…" />
                <TextField label="Número de guía" value={tracking} onChange={setTracking} />
                <TextArea label="Notas internas" value={notes} onChange={setNotes} rows={3} />
                <button disabled={busy} onClick={() => patch({ carrier, trackingNumber: tracking, adminNotes: notes }, 'Guardado')} className="btn-ink btn-sm">Guardar</button>
                <p className="text-xs text-mute">Al marcar “Enviado” el cliente recibe un correo con la guía.</p>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
