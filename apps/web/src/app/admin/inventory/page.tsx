'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { History, SlidersHorizontal } from 'lucide-react';
import { Badge, DataTable, Modal, NumberField, PageHeader, Pagination, SelectField, TextField, toast, toastError } from '@/components/admin/kit';
import { api, fetcher } from '@/lib/api';
import { dateTime } from '@/lib/format';

interface Row { id: string; sku: string; size: string | null; color: string | null; stock: number; lowStockAt: number; active: boolean; name: string; image: string | null }
interface Movement { id: string; delta: number; stockAfter: number; reason: string; note: string | null; createdAt: string; variant: { sku: string; product: { name: string } } }

const REASON: Record<string, string> = { INITIAL: 'Stock inicial', RESTOCK: 'Reposición', ADJUSTMENT: 'Ajuste', SALE: 'Venta', CANCELLATION: 'Cancelación', RETURN: 'Devolución', DAMAGED: 'Daño / pérdida' };

function Inner() {
  const sp = useSearchParams();
  const [q, setQ] = useState('');
  const [low, setLow] = useState(sp.get('low') === '1');
  const [page, setPage] = useState(1);
  const { data, mutate } = useSWR<{ items: Row[]; total: number; pages: number }>(`/admin/inventory?page=${page}${q ? `&q=${encodeURIComponent(q)}` : ''}${low ? '&low=1' : ''}`, fetcher, { keepPreviousData: true });
  const [adj, setAdj] = useState<Row | null>(null);
  const [hist, setHist] = useState<Row | null>(null);
  const [form, setForm] = useState({ mode: 'add', quantity: 0, reason: 'RESTOCK', note: '' });
  const [busy, setBusy] = useState(false);
  const { data: moves } = useSWR<Movement[]>(hist ? `/admin/inventory/movements?variantId=${hist.id}` : null, fetcher);

  function openAdjust(r: Row) {
    setForm({ mode: 'add', quantity: 0, reason: 'RESTOCK', note: '' });
    setAdj(r);
  }

  async function save() {
    if (!adj) return;
    setBusy(true);
    try {
      await api(`/admin/inventory/${adj.id}/adjust`, { body: { ...form, note: form.note || undefined } });
      toast('Inventario actualizado');
      setAdj(null);
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const preview = adj ? (form.mode === 'add' ? adj.stock + form.quantity : form.quantity) : 0;

  return (
    <>
      <PageHeader title="Inventario" subtitle="Existencias por variante con historial completo de movimientos. Las ventas descuentan solas y las cancelaciones devuelven el stock." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar producto o SKU…" aria-label="Buscar" className="field max-w-xs !rounded-full" />
        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold">
          <input type="checkbox" checked={low} onChange={(e) => { setLow(e.target.checked); setPage(1); }} className="h-4 w-4 accent-ink" /> Solo stock bajo
        </label>
        <span className="label-mono text-mute">{data?.total ?? '…'} variantes</span>
      </div>

      <DataTable
        rows={data?.items}
        columns={[
          { key: 'name', label: 'Producto', render: (r) => (
            <div className="flex items-center gap-3">
              <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-smoke">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.image && <img src={r.image} alt="" className="h-full w-full object-cover" />}
              </div>
              <div><b>{r.name}</b>{!r.active && <Badge tone="ml-2 bg-smoke">Inactiva</Badge>}<br /><span className="label-mono text-mute">{[r.size, r.color].filter(Boolean).join(' · ') || 'Única'}</span></div>
            </div>
          ) },
          { key: 'sku', label: 'SKU', render: (r) => <code className="font-mono text-xs">{r.sku}</code> },
          { key: 'stock', label: 'Stock', render: (r) => <Badge tone={r.stock === 0 ? 'bg-flare text-white' : r.stock <= r.lowStockAt ? 'bg-amber-200 text-amber-900' : 'bg-lime'}>{r.stock === 0 ? 'Agotado' : `${r.stock} uds`}</Badge> },
          { key: 'low', label: 'Alerta en', render: (r) => <span className="font-mono text-xs text-mute">≤ {r.lowStockAt}</span> },
          { key: 'a', label: '', className: 'text-right whitespace-nowrap', render: (r) => (
            <div className="flex justify-end gap-2">
              <button onClick={() => setHist(r)} className="btn-ghost btn-sm" aria-label="Ver historial"><History size={14} /></button>
              <button onClick={() => openAdjust(r)} className="btn-ink btn-sm"><SlidersHorizontal size={14} /> Ajustar</button>
            </div>
          ) },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />

      <Modal open={!!adj} onClose={() => setAdj(null)} title="Ajustar inventario" footer={<><button onClick={() => setAdj(null)} className="btn-ghost btn-sm">Cancelar</button><button onClick={save} disabled={busy || (form.mode === 'add' && form.quantity === 0)} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Aplicar'}</button></>}>
        {adj && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-sm sm:col-span-2"><b>{adj.name}</b> · {[adj.size, adj.color].filter(Boolean).join(' · ')}<br /><span className="text-mute">Stock actual: <b className="font-mono text-ink">{adj.stock}</b></span></p>
            <SelectField label="Tipo de ajuste" value={form.mode} onChange={(v) => setForm({ ...form, mode: v, quantity: 0 })} options={[{ value: 'add', label: 'Sumar / restar unidades' }, { value: 'set', label: 'Fijar cantidad exacta (conteo)' }]} />
            <NumberField label={form.mode === 'add' ? 'Unidades (negativo resta)' : 'Nueva cantidad'} value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v ?? 0 })} />
            <SelectField label="Motivo" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} options={['RESTOCK', 'ADJUSTMENT', 'RETURN', 'DAMAGED'].map((r) => ({ value: r, label: REASON[r] }))} />
            <TextField label="Nota (opcional)" value={form.note} onChange={(v) => setForm({ ...form, note: v })} maxLength={200} />
            <p className={`rounded-xl px-4 py-3 text-sm font-semibold sm:col-span-2 ${preview < 0 ? 'bg-flare/10 text-flare' : 'bg-lime/40'}`}>Quedará en: <span className="font-mono">{preview}</span> unidades{preview < 0 && ' (no puede ser negativo)'}</p>
          </div>
        )}
      </Modal>

      <Modal open={!!hist} onClose={() => setHist(null)} title="Historial de movimientos" wide>
        {hist && <p className="mb-4 text-sm"><b>{hist.name}</b> · <span className="font-mono">{hist.sku}</span></p>}
        <DataTable
          rows={moves}
          empty="Sin movimientos"
          columns={[
            { key: 'createdAt', label: 'Fecha', render: (m) => <span className="text-xs">{dateTime(m.createdAt)}</span> },
            { key: 'reason', label: 'Motivo', render: (m) => REASON[m.reason] ?? m.reason },
            { key: 'delta', label: 'Cambio', render: (m) => <b className={`font-mono ${m.delta > 0 ? 'text-emerald-700' : 'text-flare'}`}>{m.delta > 0 ? '+' : ''}{m.delta}</b> },
            { key: 'stockAfter', label: 'Quedó en', render: (m) => <span className="font-mono">{m.stockAfter}</span> },
            { key: 'note', label: 'Nota', render: (m) => <span className="text-xs text-mute">{m.note ?? ''}</span> },
          ]}
        />
      </Modal>
    </>
  );
}

export default function InventoryPage() {
  return <Suspense><Inner /></Suspense>;
}
