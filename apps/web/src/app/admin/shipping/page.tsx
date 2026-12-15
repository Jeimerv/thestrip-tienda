'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';
import { DEPARTMENTS, money } from '@/lib/format';

export default function ShippingPage() {
  return (
    <CrudPage<any>
      title="Zonas de domicilio"
      subtitle="Define cuánto cuesta el envío por ciudad o departamento. Se aplica la zona más específica; “Resto del país” (*) cubre lo demás. Si no hay zona para una ciudad, no se permite domicilio allí."
      endpoint="/admin/shipping-zones"
      noun="Zona"
      defaults={{ name: '', department: 'Bogotá D.C.', city: '', price: 10000, freeOver: null, etaDays: '2-4 días hábiles', active: true }}
      fromRow={(r) => ({ ...r, city: r.city ?? '' })}
      columns={[
        { key: 'name', label: 'Zona', render: (r) => <b>{r.name}</b> },
        { key: 'where', label: 'Cobertura', render: (r) => (r.department === '*' ? 'Resto del país' : `${r.department}${r.city ? ' · ' + r.city : ' (todo el departamento)'}`) },
        { key: 'price', label: 'Costo', render: (r) => <span className="font-mono">{money(r.price)}</span> },
        { key: 'freeOver', label: 'Gratis desde', render: (r) => (r.freeOver ? <span className="font-mono">{money(r.freeOver)}</span> : '—') },
        { key: 'etaDays', label: 'Tiempo' },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activa' : 'Pausada'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre de la zona', type: 'text', required: true, span: 2 },
        { key: 'department', label: 'Departamento', type: 'select', options: [{ value: '*', label: '★ Resto del país' }, ...DEPARTMENTS.map((d) => ({ value: d, label: d }))] },
        { key: 'city', label: 'Ciudad', type: 'text', hint: 'Vacío = todo el departamento', show: (v) => v.department !== '*' },
        { key: 'price', label: 'Costo del domicilio (COP)', type: 'number' },
        { key: 'freeOver', label: 'Gratis desde (COP)', type: 'number', nullable: true, hint: 'Vacío = nunca' },
        { key: 'etaDays', label: 'Tiempo de entrega', type: 'text', span: 2 },
        { key: 'active', label: 'Activa', type: 'toggle', span: 2 },
      ]}
    />
  );
}
