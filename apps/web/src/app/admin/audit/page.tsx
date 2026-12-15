'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { DataTable, PageHeader, Pagination } from '@/components/admin/kit';
import { fetcher } from '@/lib/api';
import { dateTime } from '@/lib/format';

interface Row { id: string; userName: string | null; action: string; entity: string; entityId: string | null; meta: any; createdAt: string }

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const { data } = useSWR<{ items: Row[]; pages: number; total: number }>(`/admin/audit?page=${page}`, fetcher, { keepPreviousData: true });
  return (
    <>
      <PageHeader title="Actividad" subtitle="Registro de quién cambió qué en el panel." />
      <DataTable
        rows={data?.items}
        columns={[
          { key: 'createdAt', label: 'Fecha', render: (r) => <span className="text-xs">{dateTime(r.createdAt)}</span> },
          { key: 'userName', label: 'Usuario', render: (r) => <b>{r.userName ?? 'Sistema'}</b> },
          { key: 'action', label: 'Acción', render: (r) => <span>{r.action} <span className="rounded-full bg-smoke px-2 py-0.5 text-xs">{r.entity}</span></span> },
          { key: 'meta', label: 'Detalle', render: (r) => <code className="block max-w-md truncate font-mono text-xs text-mute">{r.meta ? JSON.stringify(r.meta) : ''}</code> },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />
    </>
  );
}
