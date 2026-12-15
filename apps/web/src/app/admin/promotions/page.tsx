'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';
import { dateShort } from '@/lib/format';

const SCOPE = { ALL: 'Toda la tienda', CATEGORY: 'Una categoría', COLLECTION: 'Una colección' };

export default function PromotionsPage() {
  return (
    <CrudPage<any>
      title="Promociones automáticas"
      subtitle="Rebajas por porcentaje sin código: el precio cambia solo en la tienda mientras la promoción esté vigente. Si varias aplican, gana la de mayor descuento."
      endpoint="/admin/promotions"
      noun="Promoción"
      defaults={{ name: '', scope: 'ALL', targetId: '', percentOff: 15, startsAt: null, endsAt: null, active: true }}
      fromRow={(r) => ({ ...r, targetId: r.targetId ?? '' })}
      columns={[
        { key: 'name', label: 'Nombre', render: (r) => <b>{r.name}</b> },
        { key: 'percentOff', label: 'Descuento', render: (r) => <span className="font-mono font-bold">{r.percentOff}%</span> },
        { key: 'scope', label: 'Aplica a', render: (r) => SCOPE[r.scope as keyof typeof SCOPE] },
        { key: 'dates', label: 'Vigencia', render: (r) => <span className="text-xs">{r.startsAt ? dateShort(r.startsAt) : 'Ya'} → {r.endsAt ? dateShort(r.endsAt) : 'sin fin'}</span> },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activa' : 'Pausada'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre', type: 'text', required: true, span: 2, placeholder: 'Black Strip: 20% en hoodies' },
        { key: 'percentOff', label: 'Porcentaje de descuento', type: 'number' },
        { key: 'scope', label: 'Aplica a', type: 'select', options: Object.entries(SCOPE).map(([value, label]) => ({ value, label })) },
        { key: 'targetId', label: 'Categoría', type: 'select', options: { from: '/admin/categories' }, show: (v) => v.scope === 'CATEGORY', span: 2 },
        { key: 'targetId', label: 'Colección', type: 'select', options: { from: '/admin/collections' }, show: (v) => v.scope === 'COLLECTION', span: 2 },
        { key: 'startsAt', label: 'Inicia', type: 'datetime' },
        { key: 'endsAt', label: 'Termina', type: 'datetime' },
        { key: 'active', label: 'Activa', type: 'toggle', span: 2 },
      ]}
    />
  );
}
