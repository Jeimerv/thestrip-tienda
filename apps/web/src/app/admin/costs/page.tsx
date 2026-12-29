'use client';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Badge, Card, DataTable, NumberField, PageHeader, toast, toastError } from '@/components/admin/kit';
import { api, fetcher } from '@/lib/api';
import { marginPct, type FinanceProduct, type FinanceSettings } from '@/lib/finance';
import { money } from '@/lib/format';

export default function CostsPage() {
  const { data, error, mutate } = useSWR<FinanceProduct[]>('/admin/finance/products', fetcher, { revalidateOnFocus: false });
  // Solo lo que se ha tocado y falta guardar
  const [draft, setDraft] = useState<Record<string, number | null>>({});
  const [q, setQ] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = Object.keys(draft).length;

  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);

  const missing = data?.filter((p) => p.cost == null).length ?? 0;
  const rows = data?.filter((p) => (!onlyMissing || p.cost == null) && p.name.toLowerCase().includes(q.trim().toLowerCase()));

  async function save() {
    setBusy(true);
    try {
      await api('/admin/finance/costs', { method: 'PUT', body: { items: Object.entries(draft).map(([id, cost]) => ({ id, cost })) } });
      await mutate();
      setDraft({});
      toast('Costos guardados');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="rounded-2xl bg-flare/10 p-6 text-sm font-semibold text-flare">{error.message}</p>;

  return (
    <>
      <PageHeader
        title="Costos"
        subtitle="Escribe cuánto te cuesta cada prenda puesta en la tienda (compra, estampado, flete). Es privado: el cliente nunca lo ve."
        actions={<button onClick={save} disabled={!pending || busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : pending ? `Guardar ${pending} ${pending === 1 ? 'cambio' : 'cambios'}` : 'Guardar'}</button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar prenda…" aria-label="Buscar" className="field max-w-xs !rounded-full" />
        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="h-4 w-4 accent-ink" /> Solo sin costo
        </label>
        <span className="label-mono text-mute">{data ? (missing ? `${missing} sin costo` : 'Todas tienen costo') : '…'}</span>
      </div>
      <DataTable
        rows={rows}
        empty="No hay prendas con ese filtro"
        columns={[
          { key: 'name', label: 'Prenda', render: (p) => (
            <div className="flex items-center gap-3">
              <div className="h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-smoke">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image && <img src={p.image} alt="" className="h-full w-full object-cover" />}
              </div>
              <span><b>{p.name}</b>{!p.active && <Badge tone="ml-2 bg-smoke">Oculta</Badge>}<br /><span className="label-mono text-mute">{p.stock} uds</span></span>
            </div>
          ) },
          { key: 'price', label: 'Precio', render: (p) => <span className="font-mono">{money(p.price)}</span> },
          { key: 'cost', label: 'Te cuesta', render: (p) => (
            <input
              aria-label={`Costo de ${p.name}`}
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="Sin costo"
              value={(p.id in draft ? draft[p.id] : p.cost) ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))) }))}
              className={`field !w-32 !px-3 !py-2 font-mono ${p.id in draft ? '!border-ink' : ''}`}
            />
          ) },
          { key: 'profit', label: 'Ganas por unidad', render: (p) => {
            const cost = p.id in draft ? draft[p.id] : p.cost;
            if (cost == null) return <span className="text-mute">—</span>;
            const gain = p.price - cost;
            return <span className={gain < 0 ? 'font-semibold text-flare' : ''}><b className="font-mono">{money(gain)}</b> · {marginPct(p.price, cost)}%{gain < 0 && ' (pierdes)'}</span>;
          } },
        ]}
      />
      <Fees />
    </>
  );
}

function Fees() {
  const { data, mutate } = useSWR<FinanceSettings>('/admin/finance/settings', fetcher, { revalidateOnFocus: false });
  const [form, setForm] = useState<FinanceSettings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(data); }, [data]);
  if (!form) return null;

  async function save() {
    setBusy(true);
    try {
      const { goal, wompiPct, wompiFixed, addiPct } = form!;
      await api('/admin/finance/settings', { method: 'PUT', body: { goal, wompiPct, wompiFixed, addiPct } });
      await mutate();
      toast('Comisiones guardadas');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Comisiones por cobrar en línea" className="mt-6" actions={<button onClick={save} disabled={busy} className="btn-ghost btn-sm">Guardar comisiones</button>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField label="Wompi (%)" step="0.01" min={0} max={100} value={form.wompiPct} onChange={(v) => setForm({ ...form, wompiPct: v ?? 0 })} />
        <NumberField label="Wompi, fijo por venta" min={0} value={form.wompiFixed} onChange={(v) => setForm({ ...form, wompiFixed: v ?? 0 })} />
        <NumberField label="Addi (%)" step="0.01" min={0} max={100} value={form.addiPct} onChange={(v) => setForm({ ...form, addiPct: v ?? 0 })} />
      </div>
      <p className="mt-3 text-xs text-mute">Copia los valores de tu contrato, con IVA incluido. En 0 no se descuenta nada.</p>
    </Card>
  );
}
