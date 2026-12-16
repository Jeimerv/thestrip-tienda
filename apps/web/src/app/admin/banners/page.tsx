'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { HowTo } from '@/components/admin/HowTo';
import { Badge } from '@/components/admin/kit';

const PLACEMENT = { HERO: 'Portada (hero)', STRIP: 'Cinta superior', PROMO: 'Promocional' };

export default function BannersPage() {
  return (
    <CrudPage<any>
      intro={
        <HowTo
          steps={[
            ['Portada (hero)', 'El primer banner activo cambia el título grande de la portada, el texto y el botón.'],
            ['Cinta superior', 'Cada banner “Cinta” es un mensaje que pasa por la franja negra de arriba en toda la tienda.'],
            ['Promocional', 'Sale como bloque grande en la portada, con imagen opcional y botón.'],
            ['Orden y visibilidad', '“Orden” decide cuál va primero; apaga “Visible” para guardarlo sin mostrarlo.'],
          ]}
        />
      }
      title="Banners"
      subtitle="Textos de la portada y de la cinta animada superior. Usa “Cinta superior” para mensajes cortos (envío gratis, cuotas…)."
      endpoint="/admin/banners"
      noun="Banner"
      defaults={{ title: '', subtitle: '', image: null, ctaLabel: '', ctaUrl: '', placement: 'HERO', position: 0, active: true }}
      fromRow={(r) => ({ ...r, subtitle: r.subtitle ?? '', ctaLabel: r.ctaLabel ?? '', ctaUrl: r.ctaUrl ?? '' })}
      columns={[
        { key: 'title', label: 'Título', render: (r) => <b>{r.title}</b> },
        { key: 'placement', label: 'Ubicación', render: (r) => PLACEMENT[r.placement as keyof typeof PLACEMENT] },
        { key: 'position', label: 'Orden' },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activo' : 'Oculto'}</Badge> },
      ]}
      fields={[
        { key: 'title', label: 'Título', type: 'text', required: true, span: 2 },
        { key: 'subtitle', label: 'Subtítulo', type: 'text', span: 2 },
        { key: 'placement', label: 'Ubicación', type: 'select', options: Object.entries(PLACEMENT).map(([value, label]) => ({ value, label })) },
        { key: 'position', label: 'Orden', type: 'number' },
        { key: 'ctaLabel', label: 'Texto del botón', type: 'text' },
        { key: 'ctaUrl', label: 'Enlace del botón', type: 'text', placeholder: '/coleccion/nuevo-drop' },
        { key: 'image', label: 'Imagen (opcional)', type: 'image', span: 2 },
        { key: 'active', label: 'Visible', type: 'toggle', span: 2 },
      ]}
    />
  );
}
