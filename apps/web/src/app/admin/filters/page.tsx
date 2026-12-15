'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';

export default function FiltersPage() {
  return (
    <CrudPage<any>
      title="Filtros del catálogo"
      subtitle="Crea filtros propios (Material, Corte, Temporada…). Se llenan con el campo “Atributos” de cada producto y aparecen en la barra lateral de la tienda. Talla, color y precio ya existen por defecto."
      endpoint="/admin/filters"
      noun="Filtro"
      defaults={{ name: '', key: '', options: [], position: 0, active: true }}
      columns={[
        { key: 'name', label: 'Nombre', render: (r) => <b>{r.name}</b> },
        { key: 'key', label: 'Atributo', render: (r) => <code className="font-mono text-xs">{r.key}</code> },
        { key: 'options', label: 'Opciones', render: (r) => <span className="text-xs">{(r.options ?? []).join(', ') || '—'}</span> },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activo' : 'Oculto'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre visible', type: 'text', required: true, placeholder: 'Material' },
        { key: 'key', label: 'Clave del atributo', type: 'text', required: true, hint: 'Igual al atributo del producto', placeholder: 'Material' },
        { key: 'options', label: 'Opciones disponibles', type: 'tags', span: 2 },
        { key: 'position', label: 'Orden', type: 'number' },
        { key: 'active', label: 'Mostrar en la tienda', type: 'toggle' },
      ]}
    />
  );
}
