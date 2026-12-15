'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { Plus } from 'lucide-react';
import { Badge, DataTable, PageHeader, Pagination, toast, toastError } from '@/components/admin/kit';
import { api, fetcher } from '@/lib/api';
import { money } from '@/lib/format';

interface Row {
  id: string;
  name: string;
  slug: string;
  price: number;
  active: boolean;
  featured: boolean;
  category: { name: string } | null;
  images: { url: string }[];
  variants: { stock: number; active: boolean }[];
}

export default function ProductsAdminPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string[]>([]);
  const { data, mutate } = useSWR<{ items: Row[]; pages: number; total: number }>(`/admin/products?page=${page}&pageSize=20${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}`, fetcher, { keepPreviousData: true });

  async function bulk(action: string) {
    try {
      await api('/admin/products/bulk', { body: { ids: sel, action } });
      toast('Productos actualizados');
      setSel([]);
      mutate();
    } catch (e) {
      toastError(e);
    }
  }

  return (
    <>
      <PageHeader title="Productos" subtitle={`${data?.total ?? '…'} productos en el catálogo`} actions={<Link href="/admin/products/nuevo" className="btn-ink btn-sm"><Plus size={14} /> Nuevo producto</Link>} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar por nombre o SKU…" aria-label="Buscar" className="field max-w-xs !rounded-full" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Estado" className="field max-w-[11rem] !rounded-full">
          <option value="">Todos</option><option value="active">Activos</option><option value="inactive">Ocultos</option>
        </select>
        {sel.length > 0 && (
          <div className="flex items-center gap-2 rounded-full bg-ink px-3 py-1.5 text-xs text-paper">
            <b>{sel.length} seleccionados</b>
            <button onClick={() => bulk('activate')} className="rounded-full bg-lime px-3 py-1 font-bold text-ink">Publicar</button>
            <button onClick={() => bulk('deactivate')} className="rounded-full bg-paper/20 px-3 py-1 font-bold">Ocultar</button>
            <button onClick={() => bulk('feature')} className="rounded-full bg-paper/20 px-3 py-1 font-bold">Destacar</button>
          </div>
        )}
      </div>

      <DataTable
        rows={data?.items}
        onRowClick={(r) => router.push(`/admin/products/${r.id}`)}
        columns={[
          { key: 'sel', label: '', className: 'w-10', render: (r) => <input type="checkbox" aria-label={`Seleccionar ${r.name}`} checked={sel.includes(r.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} className="h-4 w-4 accent-ink" /> },
          { key: 'name', label: 'Producto', render: (r) => (
            <div className="flex items-center gap-3">
              <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-smoke">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.images[0] && <img src={r.images[0].url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div><b>{r.name}</b><br /><span className="text-xs text-mute">{r.category?.name ?? 'Sin categoría'}</span></div>
            </div>
          ) },
          { key: 'price', label: 'Precio', render: (r) => <span className="font-mono">{money(r.price)}</span> },
          { key: 'stock', label: 'Stock', render: (r) => { const s = r.variants.filter((v) => v.active).reduce((n, v) => n + v.stock, 0); return <Badge tone={s === 0 ? 'bg-flare text-white' : s < 5 ? 'bg-amber-200 text-amber-900' : 'bg-smoke'}>{s} uds · {r.variants.filter((v) => v.active).length} var.</Badge>; } },
          { key: 'status', label: 'Estado', render: (r) => <span className="flex gap-1.5"><Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activo' : 'Oculto'}</Badge>{r.featured && <Badge tone="bg-ink text-lime">★</Badge>}</span> },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />
    </>
  );
}
