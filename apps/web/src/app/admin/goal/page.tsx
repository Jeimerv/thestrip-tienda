'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Badge, Card, NumberField, PageHeader, SelectField, toast, toastError } from '@/components/admin/kit';
import { Spinner } from '@/components/ui';
import { api, fetcher } from '@/lib/api';
import { averageUnit, marginPct, shiftDays, today, unitsFor, type FinanceProduct, type FinanceSettings, type Report } from '@/lib/finance';
import { money } from '@/lib/format';

const now = today();
const num = (n: number) => n.toLocaleString('es-CO');
const prendas = (n: number) => `${num(n)} ${n === 1 ? 'prenda' : 'prendas'}`;

export default function GoalPage() {
  const { data: cfg, error: e1, mutate } = useSWR<FinanceSettings>('/admin/finance/settings', fetcher, { revalidateOnFocus: false });
  const { data: products, error: e2 } = useSWR<FinanceProduct[]>('/admin/finance/products', fetcher, { revalidateOnFocus: false });
  const { data: month, error: e3 } = useSWR<Report>(`/admin/finance/report?from=${now.slice(0, 8)}01&to=${now}`, fetcher);
  const { data: recent, error: e4 } = useSWR<Report>(`/admin/finance/report?from=${shiftDays(now, -89)}&to=${now}`, fetcher);
  const error = e1 ?? e2 ?? e3 ?? e4;

  if (error) return <p className="rounded-2xl bg-flare/10 p-6 text-sm font-semibold text-flare">{error.message}</p>;
  if (!cfg || !products || !month || !recent) return <div className="grid place-items-center py-32"><Spinner className="h-8 w-8" /></div>;
  const unit = averageUnit(recent, products);

  return (
    <>
      <PageHeader title="Meta y simulador" subtitle="Dinos cuánto quieres ganar y te mostramos cuánto tienes que vender. Aquí puedes mover todo: nada cambia en la tienda." />
      {unit ? (
        <>
          <Simulator cfg={cfg} unit={unit} month={month} products={products} onSaved={() => mutate()} />
          <PriceLab products={products} />
        </>
      ) : (
        <Card>
          <p className="font-display text-3xl uppercase">Falta un paso</p>
          <p className="mt-2 max-w-lg text-sm text-mute">Para calcular tu meta necesitamos saber cuánto te cuesta al menos una prenda.</p>
          <Link href="/admin/costs" className="btn-ink btn-sm mt-4">Agregar costos</Link>
        </Card>
      )}
    </>
  );
}

function Simulator({ cfg, unit, month, products, onSaved }: { cfg: FinanceSettings; unit: NonNullable<ReturnType<typeof averageUnit>>; month: Report; products: FinanceProduct[]; onSaved: () => void }) {
  const [goal, setGoal] = useState(cfg.goal || 2_000_000);
  const [fixed, setFixed] = useState(cfg.monthlyFixed);
  const [price, setPrice] = useState(0);
  const [cost, setCost] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => setFixed(cfg.monthlyFixed), [cfg.monthlyFixed]);

  const p = unit.price * (1 + price / 100);
  const c = unit.cost * (1 + cost / 100);
  const gain = p - c;
  const units = unitsFor(goal + fixed, gain);
  const even = unitsFor(fixed, gain);

  async function saveGoal() {
    setBusy(true);
    try {
      const { wompiPct, wompiFixed, addiPct } = cfg;
      await api('/admin/finance/settings', { method: 'PUT', body: { goal, wompiPct, wompiFixed, addiPct } });
      onSaved();
      toast('Meta guardada');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {cfg.goal > 0 && <Progress cfg={cfg} month={month} gain={unit.price - unit.cost} />}

      <div className="grid gap-6 xl:grid-cols-[2fr_3fr]">
        <Card title="Tu plan del mes">
          <div className="space-y-5">
            <NumberField label="Quiero ganar al mes" min={0} step={100000} value={goal} onChange={(v) => setGoal(Math.max(0, v ?? 0))} />
            <NumberField label="Gastos fijos al mes" hint="Tomado de Gastos" min={0} step={50000} value={fixed} onChange={(v) => setFixed(Math.max(0, v ?? 0))} />
            <Slider label="¿Y si cambio los precios?" value={price} onChange={setPrice} min={-40} max={40} />
            <Slider label="¿Y si cambia lo que me cuestan?" value={cost} onChange={setCost} min={-40} max={40} />
            <div className="flex flex-wrap gap-2">
              <button onClick={saveGoal} disabled={busy || goal === cfg.goal} className="btn-ink btn-sm">{goal === cfg.goal ? 'Meta guardada' : 'Guardar como mi meta'}</button>
              {(price !== 0 || cost !== 0) && <button onClick={() => { setPrice(0); setCost(0); }} className="btn-ghost btn-sm">Volver a lo actual</button>}
            </div>
          </div>
        </Card>

        <div className="rounded-2xl bg-ink p-6 text-paper" aria-live="polite">
          {units == null ? (
            <>
              <p className="label-mono text-paper/70">Así no se puede</p>
              <p className="mt-3 font-display text-4xl uppercase leading-tight">Pierdes plata con cada prenda</p>
              <p className="mt-3 text-sm text-paper/70">Vender más solo aumenta la pérdida. Sube el precio o baja el costo.</p>
            </>
          ) : (
            <>
              <p className="label-mono text-paper/70">Para ganar {money(goal)} tienes que vender</p>
              <p className="mt-3 font-display text-7xl leading-none">{num(units)}</p>
              <p className="mt-1 text-lg font-semibold">{units === 1 ? 'prenda' : 'prendas'} al mes</p>
              <dl className="mt-6 grid gap-4 border-t border-paper/20 pt-5 text-sm sm:grid-cols-3">
                <div><dt className="text-paper/70">Por día</dt><dd className="mt-1 font-mono text-xl font-bold">{(units / 30).toLocaleString('es-CO', { maximumFractionDigits: 1 })}</dd></div>
                <div><dt className="text-paper/70">En ventas</dt><dd className="mt-1 font-mono text-xl font-bold">{money(units * p)}</dd></div>
                <div><dt className="text-paper/70">Para no perder</dt><dd className="mt-1 font-mono text-xl font-bold">{prendas(even ?? 0)}</dd></div>
              </dl>
            </>
          )}
          <p className="mt-6 text-xs text-paper/70">
            Prenda promedio: la vendes a {money(p)}, te cuesta {money(c)} y te deja {money(gain)}.{' '}
            {unit.source === 'sales' ? 'Sale de tus ventas de los últimos 90 días, con comisiones y descuentos.' : 'Sale del catálogo, porque aún no hay suficientes ventas con costo. No incluye comisiones.'}
          </p>
        </div>
      </div>

      <Paths products={products} target={goal + fixed} priceChange={price} costChange={cost} />
    </>
  );
}

function Progress({ cfg, month, gain }: { cfg: FinanceSettings; month: Report; gain: number }) {
  const profit = month.totals.profit;
  const pct = Math.max(0, Math.min(100, Math.round((profit / cfg.goal) * 100)));
  const left = cfg.goal - profit + cfg.pendingThisMonth;
  const [y, m, d] = now.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
  const units = unitsFor(left, gain);
  return (
    <Card title="Cómo vas este mes" className="mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p><span className="font-display text-4xl">{money(profit)}</span> <span className="text-sm text-mute">de {money(cfg.goal)}</span></p>
        <p className="font-mono font-bold">{pct}%</p>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-smoke" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de la meta"><div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} /></div>
      <p className="mt-3 text-sm">
        {left <= 0 ? <b>¡Meta cumplida!</b> : units == null ? 'Tu prenda promedio no deja ganancia: revisa precios y costos.' : <>Te faltan unas <b>{prendas(units)}</b> y {days === 1 ? 'solo queda hoy' : `quedan ${days} días`}: cerca de <b>{Math.ceil(units / days)} por día</b>.</>}
        {cfg.pendingThisMonth > 0 && <span className="text-mute"> Ya cuenta {money(cfg.pendingThisMonth)} en gastos que faltan por pagar este mes.</span>}
        {month.totals.unitsWithoutCost > 0 && <span className="text-mute"> Hay ventas sin costo, así que la ganancia real es menor.</span>}
      </p>
    </Card>
  );
}

/** Con qué prendas se llega a la meta y si el inventario de hoy alcanza. */
function Paths({ products, target, priceChange, costChange }: { products: FinanceProduct[]; target: number; priceChange: number; costChange: number }) {
  const known = products
    .filter((p) => p.active && p.cost != null)
    .map((p) => ({ ...p, gain: p.price * (1 + priceChange / 100) - p.cost! * (1 + costChange / 100) }));
  const all = known.reduce((s, p) => s + Math.max(0, p.gain) * p.stock, 0);
  const best = known.filter((p) => p.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 8);
  const missing = products.filter((p) => p.active && p.cost == null).length;
  if (!best.length || target <= 0) return null;
  return (
    <Card title="Caminos a tu meta" className="mt-6">
      <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${all >= target ? 'bg-lime/40' : 'bg-amber-200 text-amber-900'}`}>
        Si vendes todo tu inventario de hoy quedan <b>{money(all)}</b> antes de gastos. {all >= target ? 'Te alcanza para la meta.' : <>Para la meta y los gastos necesitas {money(target)}: <b>te falta surtir</b>.</>}
        {missing > 0 && ` No cuenta ${missing} ${missing === 1 ? 'producto' : 'productos'} sin costo.`}
      </p>
      <p className="mb-3 text-sm text-mute">Las prendas que más te dejan, y cuántas necesitarías si vendieras solo esa:</p>
      <ul className="divide-y divide-ink/10">
        {best.map((p) => {
          const n = unitsFor(target, p.gain)!;
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <span><b>{p.name}</b><br /><span className="text-mute">Deja {money(p.gain)} por unidad</span></span>
              <span className="flex items-center gap-3">
                <b className="font-mono">{num(n)} uds</b>
                <Badge tone={p.stock >= n ? 'bg-emerald-200 text-emerald-900' : 'bg-smoke text-ink'}>{p.stock >= n ? 'Te alcanza' : `Tienes ${num(p.stock)}`}</Badge>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function PriceLab({ products }: { products: FinanceProduct[] }) {
  const known = products.filter((p) => p.cost != null);
  const [id, setId] = useState(known[0]?.id ?? '');
  const [custom, setCustom] = useState<number | null>(null);
  const [off, setOff] = useState(0);
  const p = known.find((x) => x.id === id);
  if (!p) return null;
  const price = custom ?? p.price;
  const final = Math.round(price * (1 - off / 100));
  const before = price - p.cost!;
  const gain = final - p.cost!;
  const same = unitsFor(before * 10, gain);
  return (
    <Card title="Laboratorio de descuentos" className="mt-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <SelectField label="Prenda" value={id} onChange={(v) => { setId(v); setCustom(null); setOff(0); }} options={known.map((x) => ({ value: x.id, label: x.name }))} />
          <NumberField label="Precio" hint={`Hoy: ${money(p.price)}`} min={0} step={1000} value={price} onChange={(v) => setCustom(Math.max(0, v ?? 0))} />
          <Slider label="Descuento" value={off} onChange={setOff} min={0} max={70} plain />
        </div>
        <div className="flex flex-col justify-center rounded-2xl bg-smoke p-6" aria-live="polite">
          <p className="text-sm text-mute">El cliente paga {money(final)} y a ti te cuesta {money(p.cost)}</p>
          <p className={`mt-2 font-display text-5xl leading-none ${gain < 0 ? 'text-flare' : ''}`}>{gain < 0 ? `Pierdes ${money(-gain)}` : `Ganas ${money(gain)}`}</p>
          <p className="mt-2 text-sm">por unidad{gain > 0 && `, el ${marginPct(final, p.cost!)}% del precio`}. No incluye comisiones.</p>
          {off > 0 && before > 0 && (
            <p className="mt-4 border-t border-ink/15 pt-4 text-sm">
              {same == null ? 'Con este descuento no recuperas la prenda.' : <>Por cada 10 que vendías sin descuento, ahora tienes que vender <b>{num(same)}</b> para ganar lo mismo.</>}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

function Slider({ label, value, onChange, min, max, plain }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; plain?: boolean }) {
  return (
    <label className="block">
      <span className="mb-2 flex justify-between text-sm"><span className="font-semibold">{label}</span><b className="font-mono">{!plain && value > 0 ? '+' : ''}{value}%</b></span>
      <input type="range" min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-ink" />
    </label>
  );
}
