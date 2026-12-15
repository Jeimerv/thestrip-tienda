'use client';
import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Badge, Card, PageHeader } from '@/components/admin/kit';
import { fetcher } from '@/lib/api';
import { ORDER_STATUS, dateTime, money } from '@/lib/format';

interface Dash {
  days: number;
  revenue: number;
  orders: number;
  avgTicket: number;
  pendingOrders: number;
  subscribers: number;
  series: { date: string; total: number; orders: number }[];
  topProducts: { name: string; qty: number }[];
  lowStock: { id: string; sku: string; size: string | null; color: string | null; stock: number; name: string }[];
  recentOrders: { id: string; number: number; name: string; total: number; status: string; paymentMethod: string; createdAt: string }[];
}

export default function DashboardPage() {
  const [days, setDays] = useState(30);
  const { data, error } = useSWR<Dash>(`/admin/dashboard?days=${days}`, fetcher, { refreshInterval: 60_000 });

  if (error) return <p className="rounded-2xl bg-flare/10 p-6 text-sm font-semibold text-flare">{error.message}</p>;
  const max = Math.max(1, ...(data?.series.map((s) => s.total) ?? [1]));

  return (
    <>
      <PageHeader
        title="Resumen"
        subtitle="Cómo va la tienda."
        actions={
          <div className="flex rounded-full border border-ink/20 bg-white p-1">
            {[7, 30, 90].map((d) => (
              <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={`rounded-full px-4 py-1.5 text-xs font-bold ${days === d ? 'bg-ink text-paper' : ''}`}>{d} días</button>
            ))}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Ventas" value={data ? money(data.revenue) : '…'} tone="bg-lime" />
        <Kpi label="Pedidos" value={data ? String(data.orders) : '…'} />
        <Kpi label="Ticket promedio" value={data ? money(data.avgTicket) : '…'} />
        <Kpi label="Por atender" value={data ? String(data.pendingOrders) : '…'} hint={`${data?.subscribers ?? 0} suscriptores`} href="/admin/orders?status=PENDING" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card title={`Ventas por día · últimos ${days} días`}>
          <div className="flex h-56 items-end gap-[3px]" role="img" aria-label="Gráfico de ventas diarias">
            {data?.series.map((s) => (
              <div key={s.date} className="group relative flex h-full flex-1 items-end">
                <div className="w-full rounded-t bg-ink transition group-hover:bg-lime" style={{ height: `${Math.max(2, (s.total / max) * 100)}%` }} />
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-paper group-hover:block">
                  {s.date}<br /><b>{money(s.total)}</b> · {s.orders} pedidos
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[10px] text-mute"><span>{data?.series[0]?.date}</span><span>{data?.series.at(-1)?.date}</span></div>
        </Card>

        <Card title="Más vendidos">
          <ol className="space-y-3">
            {data?.topProducts.map((p, i) => (
              <li key={p.name} className="flex items-center gap-3 text-sm">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-ink font-mono text-xs text-lime">{i + 1}</span>
                <span className="flex-1 truncate font-semibold">{p.name}</span>
                <span className="font-mono">{p.qty} uds</span>
              </li>
            ))}
            {data && !data.topProducts.length && <p className="text-sm text-mute">Aún no hay ventas en este periodo.</p>}
          </ol>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Pedidos recientes" actions={<Link href="/admin/orders" className="text-xs font-bold underline">Ver todos</Link>}>
          <ul className="divide-y divide-ink/10">
            {data?.recentOrders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-lime/30">
                  <span><b className="font-mono">#{o.number}</b> {o.name}<br /><span className="text-xs text-mute">{dateTime(o.createdAt)}</span></span>
                  <span className="flex items-center gap-3"><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge><b className="font-mono">{money(o.total)}</b></span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Stock bajo" actions={<Link href="/admin/inventory?low=1" className="text-xs font-bold underline">Ir a inventario</Link>}>
          <ul className="divide-y divide-ink/10">
            {data?.lowStock.map((v) => (
              <li key={v.id} className="flex items-center justify-between py-3 text-sm">
                <span><b>{v.name}</b><br /><span className="label-mono text-mute">{[v.size, v.color].filter(Boolean).join(' · ')} · {v.sku}</span></span>
                <Badge tone={v.stock === 0 ? 'bg-flare text-white' : 'bg-amber-200 text-amber-900'}>{v.stock === 0 ? 'Agotado' : `${v.stock} uds`}</Badge>
              </li>
            ))}
            {data && !data.lowStock.length && <p className="py-3 text-sm text-mute">Todo el inventario está sano.</p>}
          </ul>
        </Card>
      </div>
    </>
  );
}

function Kpi({ label, value, tone = 'bg-white', hint, href }: { label: string; value: string; tone?: string; hint?: string; href?: string }) {
  const body = (
    <div className={`rounded-2xl border border-ink/10 p-5 ${tone}`}>
      <p className="label-mono text-ink/60">{label}</p>
      <p className="mt-2 font-display text-5xl leading-none">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink/60">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
