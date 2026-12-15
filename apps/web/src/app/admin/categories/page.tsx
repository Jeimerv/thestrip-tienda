'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';

export default function CategoriesPage() {
  return (
    <CrudPage<any>
      title="Categorías"
      subtitle="Organiza el catálogo. Una categoría puede tener una categoría padre (subcategorías)."
      endpoint="/admin/categories"
      noun="Categoría"
      defaults={{ name: '', slug: '', description: '', image: null, position: 0, active: true, parentId: '' }}
      fromRow={(r) => ({ ...r, parentId: r.parentId ?? '' })}
      columns={[
        { key: 'name', label: 'Nombre', render: (r) => <b>{r.name}</b> },
        { key: 'slug', label: 'URL', render: (r) => <span className="font-mono text-xs text-mute">/categoria/{r.slug}</span> },
        { key: 'count', label: 'Productos', render: (r) => r._count?.products ?? 0 },
        { key: 'position', label: 'Orden' },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activa' : 'Oculta'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre', type: 'text', required: true },
        { key: 'slug', label: 'URL (opcional)', type: 'text', hint: 'Se genera sola' },
        { key: 'description', label: 'Descripción', type: 'textarea', span: 2 },
        { key: 'image', label: 'Imagen', type: 'image', span: 2 },
        { key: 'parentId', label: 'Categoría padre', type: 'select', options: { from: '/admin/categories' } },
        { key: 'position', label: 'Orden', type: 'number' },
        { key: 'active', label: 'Visible en la tienda', type: 'toggle', span: 2 },
      ]}
    />
  );
}
