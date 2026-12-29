'use client';
import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { AlertTriangle } from 'lucide-react';
import { Card, PageHeader } from '@/components/admin/kit';
import { fetcher } from '@/lib/api';
import { shiftDays, today, type FinanceProduct, type Report } from '@/lib/finance';
import { money } from '@/lib/format';

const now = today();
const RANGES: { label: string; from: string; to: string }[] = [
  { label: 'Este mes', from: now.slice(0, 8) + '01', to: now },
  { label: '30 días', from: shiftDays(now, -29), to: now },
  { label: '90 días', from: shiftDays(now, -89), to: now },
  { label: 'Este año', from: now.slice(0, 5) + '01-01', to: now },
];

export default function ProfitPage() {
  const [range, setRange] = useState({ from: RANGES[0].from, to: RANGES[0].to });
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const { data, error } = useSWR<Report>(valid ? `/admin/finance/report?from=${range.from}&to=${range.to}` : null, fetcher, { keepPreviousData: true });
  const { data: products } = useSWR<FinanceProduct[]>('/admin/finance/products', fetcher);
  const t = data?.totals;

  const stock = products?.reduce(
    (s, p) => {
      if (p.cost == null) return { ...s, missing: s.missing + p.stock };
      return { ...s, cost: s.cost + p.stock * p.cost, profit: s.profit + p.stockValue - p.stock * p.cost };
    },
    { cost: 0, profit: 0, missing: 0 },
  );

  return (
    <>
      <PageHeader
        title="Ganancias"
        subtitle="Lo que de verdad te queda después de pagar la mercancía, las comisiones y los gastos."
        actions={
          <>
            <div className="flex rounded-full border border-ink/20 bg-white p-1">
              {RANGES.map((r) => {
                const on = r.from === range.from && r.to === range.to;
                return <button key={r.label} onClick={() => setRange({ from: r.from, to: r.to })} aria-pressed={on} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${on ? 'bg-ink text-paper' : ''}`}>{r.label}</button>;
              })}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input type="date" aria-label="Desde" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} className="field !w-auto !px-3 !py-2" />
              <span>a</span>
              <input type="date" aria-label="Hasta" value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })} className="field !w-auto !px-3 !py-2" />
            </div>
          </>
        }
      />

      {error && <p className="mb-6 rounded-2xl bg-flare/10 p-5 text-sm font-semibold text-flare">{error.message}</p>}
      {!!t?.unitsWithoutCost && (
        <p className="mb-6 flex items-start gap-3 rounded-2xl bg-amber-200 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span><b>La ganancia real es menor.</b> {t.unitsWithoutCost} {t.unitsWithoutCost === 1 ? 'prenda vendida no tiene' : 'prendas vendidas no tienen'} costo y se está contando como si fuera $0. <Link href="/admin/costs" className="font-bold underline">Completar costos</Link></span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t && t.profit < 0 ? 'Pérdida' : 'Ganancia'} value={t && money(t.profit)} hint={data && <Change now={data.totals.profit} before={data.previous.profit} days={data.days} />} dark />
        <Stat label="Vendiste" value={t && money(t.revenue)} hint={t && `${t.units} prendas en ${t.orders} pedidos, sin domicilios`} />
        <Stat label="Te costó vender" value={t && money(t.spent)} hint="Prendas, comisiones y gastos" />
        <Stat label="Por cada $1.000 gastados" value={t && (t.spent > 0 ? money((t.profit / t.spent) * 1000) : '—')} hint={t && t.profit < 0 ? 'es lo que perdiste' : 'es lo que ganaste'} />
      </div>

      <div className="mt-6 grid gap-6 [&>*]:min-w-0 xl:grid-cols-[3fr_2fr]">
        <Card title={data && data.days > 62 ? 'Ganancia por mes' : 'Ganancia por día'}>{data && <ProfitChart series={data.series} />}</Card>
        <Card title="¿A dónde se va la plata?">{data && <Breakdown r={data} />}</Card>
      </div>

      <div className="mt-6 grid gap-6 [&>*]:min-w-0 xl:grid-cols-[3fr_2fr]">
        <Card title="Ganancia por prenda" actions={<Link href="/admin/costs" className="text-xs font-bold underline">Editar costos</Link>}>
          {data && <ProductsTable rows={data.products} />}
        </Card>
        <Card title="Tu inversión en mercancía">
          <dl className="divide-y divide-ink/10 text-sm">
            <Line label="Guardado hoy en inventario" value={stock && money(stock.cost)} />
            <Line label="Ganarías si lo vendes todo" note="A precio normal, antes de gastos" value={stock && money(stock.profit)} />
            <Line label="Mercancía que entró en este periodo" note="Stock inicial y reposiciones, al costo actual" value={t && money(t.purchased)} />
          </dl>
          {!!stock?.missing && <p className="mt-3 text-xs text-mute">No incluye {stock.missing} unidades sin costo.</p>}
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, hint, dark }: { label: string; value?: string; hint?: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`rounded-2xl border border-ink/10 p-5 ${dark ? 'bg-ink text-paper' : 'bg-white'}`}>
      <p className={`label-mono ${dark ? 'text-paper/70' : 'text-mute'}`}>{label}</p>
      <p className="mt-2 font-display text-4xl leading-none">{value ?? '…'}</p>
      {hint && <p className={`mt-2 text-xs ${dark ? 'text-paper/70' : 'text-mute'}`}>{hint}</p>}
    </div>
  );
}

function Change({ now, before, days }: { now: number; before: number; days: number }) {
  const diff = now - before;
  const span = days === 1 ? 'el día anterior' : `los ${days} días anteriores`;
  return <>{diff === 0 ? `Igual que ${span}` : `${money(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que ${span}`}</>;
}

function Line({ label, note, value }: { label: string; note?: string; value?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt><span className="font-semibold">{label}</span>{note && <span className="block text-xs text-mute">{note}</span>}</dt>
      <dd className="font-mono font-bold">{value ?? '…'}</dd>
    </div>
  );
}

const label = (d: string) =>
  new Date(d.length === 7 ? `${d}-01` : d).toLocaleDateString('es-CO', { timeZone: 'UTC', month: 'short', ...(d.length === 7 ? { year: 'numeric' } : { day: 'numeric' }) });

function ProfitChart({ series }: { series: Report['series'] }) {
  const max = Math.max(0, ...series.map((s) => s.profit));
  const min = Math.min(0, ...series.map((s) => s.profit));
  const span = max - min;
  if (!span) return <p className="grid h-56 place-items-center text-sm text-mute">Aún no hay ventas ni gastos en este periodo.</p>;
  const zero = (max / span) * 100;
  return (
    <>
      <div className="relative flex h-56 gap-[2px]" role="img" aria-label={`Ganancia entre ${label(series[0].date)} y ${label(series.at(-1)!.date)}. Máximo ${money(max)}, mínimo ${money(min)}.`}>
        <div className="absolute inset-x-0 h-px bg-ink/30" style={{ top: `${zero}%` }} />
        {series.map((s, i) => (
          <div key={s.date} className="group relative flex-1 hover:bg-smoke/70">
            {s.profit !== 0 && (
              <div
                className={`absolute left-1/2 w-full max-w-6 -translate-x-1/2 ${s.profit > 0 ? 'rounded-t bg-ink' : 'rounded-b bg-flare'}`}
                style={{ top: `${s.profit > 0 ? zero - (s.profit / span) * 100 : zero}%`, height: `max(2px, ${(Math.abs(s.profit) / span) * 100}%)` }}
              />
            )}
            <div className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-paper group-hover:block ${i > series.length / 2 ? 'right-full' : 'left-full'}`}>
              {label(s.date)}<br /><b>{money(s.profit)}</b>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-mute"><span>{label(series[0].date)}</span><span>{label(series.at(-1)!.date)}</span></div>
      <p className="mt-3 flex gap-4 text-xs text-mute">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-ink" /> Ganaste</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-flare" /> Perdiste (hacia abajo)</span>
      </p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs font-semibold underline">Ver en tabla</summary>
        <table className="mt-2 w-full"><tbody>{series.filter((s) => s.profit).map((s) => <tr key={s.date} className="border-t border-ink/10"><td className="py-1.5">{label(s.date)}</td><td className="py-1.5 text-right font-mono">{money(s.profit)}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}

function Breakdown({ r }: { r: Report }) {
  const t = r.totals;
  const rows = [
    { name: 'Costo de las prendas', amount: t.cogs },
    { name: 'Comisiones de pago', amount: t.fees },
    { name: 'Mercancía dañada', amount: t.damaged },
    ...r.expensesByCategory.map((e) => ({ name: e.category, amount: e.amount })),
  ].filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  if (!rows.length) return <p className="text-sm text-mute">Nada todavía. Agrega los <Link href="/admin/costs" className="font-semibold underline">costos</Link> y los <Link href="/admin/expenses" className="font-semibold underline">gastos</Link>.</p>;
  const top = rows[0].amount;
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((x) => (
        <li key={x.name}>
          <div className="flex justify-between gap-3"><span className="font-semibold">{x.name}</span><span className="font-mono">{money(x.amount)}</span></div>
          <div className="mt-1 h-2 rounded-r bg-ink" style={{ width: `max(2px, ${(x.amount / top) * 100}%)` }} />
        </li>
      ))}
    </ul>
  );
}

function ProductsTable({ rows }: { rows: Report['products'] }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-mute">Aún no hay ventas en este periodo.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead><tr className="label-mono text-left text-mute"><th className="pb-2">Prenda</th><th className="pb-2 text-right">Vendidas</th><th className="pb-2 text-right">Ventas</th><th className="pb-2 text-right">Ganancia</th><th className="pb-2 text-right">Margen</th></tr></thead>
        <tbody>
          {(all ? rows : rows.slice(0, 10)).map((p) => (
            <tr key={p.id} className="border-t border-ink/10">
              <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
              <td className="py-2.5 text-right font-mono">{p.units}</td>
              <td className="py-2.5 text-right font-mono">{money(p.revenue)}</td>
              <td className={`py-2.5 text-right font-mono font-bold ${p.profit != null && p.profit < 0 ? 'text-flare' : ''}`}>{p.profit == null ? <span className="font-sans font-normal text-mute">Falta costo</span> : money(p.profit)}</td>
              <td className="py-2.5 text-right font-mono">{p.profit != null && p.revenue > 0 ? `${Math.round((p.profit / p.revenue) * 100)}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-mute">Ya descuenta cupones, promociones y devoluciones. No descuenta comisiones ni gastos.</p>
      {rows.length > 10 && <button onClick={() => setAll(!all)} className="btn-ghost btn-sm mt-3">{all ? 'Ver menos' : `Ver las ${rows.length}`}</button>}
    </div>
  );
}
