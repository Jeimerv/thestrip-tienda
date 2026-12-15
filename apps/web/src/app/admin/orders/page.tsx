'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Badge, DataTable, PageHeader, Pagination } from '@/components/admin/kit';
import { fetcher } from '@/lib/api';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, dateTime, money } from '@/lib/format';

interface Row { id: string; number: number; name: string; email: string; total: number; status: string; paymentMethod: string; paymentStatus: string; itemCount: number; createdAt: string }

function Inner() {
  const router = useRouter();
  const sp = useSearchParams();
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [method, setMethod] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data } = useSWR<{ items: Row[]; total: number; pages: number }>(`/admin/orders?page=${page}${status ? `&status=${status}` : ''}${method ? `&paymentMethod=${method}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, fetcher, { keepPreviousData: true, refreshInterval: 30_000 });

  return (
    <>
      <PageHeader title="Pedidos" subtitle={`${data?.total ?? '…'} pedidos`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[['', 'Todos'], ...Object.entries(ORDER_STATUS).map(([k, v]) => [k, v.label])].map(([k, l]) => (
          <button key={k} onClick={() => { setStatus(k); setPage(1); }} aria-pressed={status === k} className={`rounded-full border px-4 py-2 text-xs font-bold ${status === k ? 'border-ink bg-ink text-paper' : 'border-ink/20 bg-white hover:border-ink'}`}>{l}</button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar # pedido, nombre o correo…" aria-label="Buscar" className="field max-w-xs !rounded-full" />
        <select value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }} aria-label="Medio de pago" className="field max-w-[14rem] !rounded-full">
          <option value="">Todos los medios de pago</option>
          {Object.entries(PAYMENT_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <DataTable
        rows={data?.items}
        onRowClick={(r) => router.push(`/admin/orders/${r.id}`)}
        empty="No hay pedidos con estos filtros"
        columns={[
          { key: 'number', label: '#', render: (r) => <b className="font-mono">#{r.number}</b> },
          { key: 'name', label: 'Cliente', render: (r) => <span><b>{r.name}</b><br /><span className="text-xs text-mute">{r.email}</span></span> },
          { key: 'createdAt', label: 'Fecha', render: (r) => <span className="text-xs">{dateTime(r.createdAt)}</span> },
          { key: 'items', label: 'Uds', render: (r) => r.itemCount },
          { key: 'total', label: 'Total', render: (r) => <b className="font-mono">{money(r.total)}</b> },
          { key: 'pay', label: 'Pago', render: (r) => <span className="text-xs">{PAYMENT_METHOD[r.paymentMethod].split(' (')[0]}<br /><span className={r.paymentStatus === 'APPROVED' ? 'font-bold text-emerald-700' : 'text-mute'}>{PAYMENT_STATUS[r.paymentStatus]}</span></span> },
          { key: 'status', label: 'Estado', render: (r) => <Badge tone={ORDER_STATUS[r.status].tone}>{ORDER_STATUS[r.status].label}</Badge> },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />
    </>
  );
}

export default function OrdersAdminPage() {
  return <Suspense><Inner /></Suspense>;
}
