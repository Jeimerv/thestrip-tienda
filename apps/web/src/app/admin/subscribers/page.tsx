'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Download, Trash2 } from 'lucide-react';
import { Badge, DataTable, PageHeader, Pagination, toast, toastError } from '@/components/admin/kit';
import { api, fetcher } from '@/lib/api';
import { dateShort } from '@/lib/format';

interface Row { id: string; email: string; name: string | null; source: string; couponCode: string | null; subscribed: boolean; createdAt: string }

export default function SubscribersPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, mutate } = useSWR<{ items: Row[]; total: number; active: number; pages: number }>(`/admin/subscribers?page=${page}${q ? `&q=${encodeURIComponent(q)}` : ''}`, fetcher, { keepPreviousData: true });

  return (
    <>
      <PageHeader
        title="Suscriptores"
        subtitle={`${data?.active ?? '…'} activos recibiendo novedades y promociones. Cada nuevo suscriptor recibe su cupón de bienvenida automáticamente (se configura en Configuración → Boletín).`}
        actions={<a href="/api/admin/subscribers/export" className="btn-ghost btn-sm"><Download size={14} /> Exportar CSV</a>}
      />
      <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar correo…" aria-label="Buscar" className="field mb-4 max-w-xs !rounded-full" />
      <DataTable
        rows={data?.items}
        columns={[
          { key: 'email', label: 'Correo', render: (r) => <b>{r.email}</b> },
          { key: 'coupon', label: 'Cupón de bienvenida', render: (r) => (r.couponCode ? <code className="font-mono text-xs">{r.couponCode}</code> : '—') },
          { key: 'createdAt', label: 'Desde', render: (r) => dateShort(r.createdAt) },
          { key: 'subscribed', label: 'Estado', render: (r) => <Badge tone={r.subscribed ? 'bg-lime' : 'bg-smoke'}>{r.subscribed ? 'Activo' : 'Dado de baja'}</Badge> },
          { key: 'a', label: '', className: 'text-right', render: (r) => (
            <button aria-label="Eliminar" onClick={async () => { if (!confirm(`¿Eliminar a ${r.email}?`)) return; try { await api(`/admin/subscribers/${r.id}`, { method: 'DELETE' }); toast('Eliminado'); mutate(); } catch (e) { toastError(e); } }} className="rounded-full p-2 text-flare hover:bg-flare hover:text-white"><Trash2 size={15} /></button>
          ) },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />
    </>
  );
}
