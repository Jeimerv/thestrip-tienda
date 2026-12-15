'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';

export default function CollectionsPage() {
  return (
    <CrudPage<any>
      title="Colecciones"
      subtitle="Agrupa productos a mano o con una regla automática por etiqueta. Se muestran en la portada y en /coleccion/…"
      endpoint="/admin/collections"
      noun="Colección"
      wide
      defaults={{ name: '', slug: '', description: '', image: null, ruleTag: '', featured: false, active: true, position: 0, productIds: [] }}
      fromRow={(r) => ({ ...r, ruleTag: r.ruleTag ?? '', productIds: r.productIds ?? [] })}
      columns={[
        { key: 'name', label: 'Nombre', render: (r) => <b>{r.name}</b> },
        { key: 'slug', label: 'URL', render: (r) => <span className="font-mono text-xs text-mute">/coleccion/{r.slug}</span> },
        { key: 'rule', label: 'Contenido', render: (r) => <span className="text-xs">{r.productIds?.length ?? 0} manuales{r.ruleTag ? ` + etiqueta “${r.ruleTag}”` : ''}</span> },
        { key: 'featured', label: 'Portada', render: (r) => (r.featured ? <Badge tone="bg-lime">Destacada</Badge> : '—') },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activa' : 'Oculta'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre', type: 'text', required: true },
        { key: 'slug', label: 'URL (opcional)', type: 'text' },
        { key: 'description', label: 'Descripción', type: 'textarea', span: 2 },
        { key: 'image', label: 'Imagen', type: 'image', span: 2 },
        { key: 'ruleTag', label: 'Regla automática: etiqueta', type: 'text', hint: 'Incluye todo producto con esta etiqueta', span: 2 },
        { key: 'productIds', label: 'Productos seleccionados a mano', type: 'products', span: 2 },
        { key: 'position', label: 'Orden', type: 'number' },
        { key: 'featured', label: 'Mostrar en la portada', type: 'toggle' },
        { key: 'active', label: 'Visible', type: 'toggle', span: 2 },
      ]}
    />
  );
}
