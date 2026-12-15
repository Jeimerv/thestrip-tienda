'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';
import { dateShort, money } from '@/lib/format';

const TYPE = { PERCENT: 'Porcentaje', FIXED: 'Valor fijo', FREE_SHIPPING: 'Envío gratis' };

export default function CouponsPage() {
  return (
    <CrudPage<any>
      title="Cupones"
      subtitle="Códigos de descuento que el cliente escribe en el carrito. Los cupones de bienvenida del boletín se crean solos (uso único y atados al correo)."
      endpoint="/admin/coupons"
      noun="Cupón"
      defaults={{ code: '', description: '', type: 'PERCENT', value: 10, minSubtotal: 0, maxUses: null, email: '', startsAt: null, endsAt: null, active: true }}
      fromRow={(r) => ({ ...r, email: r.email ?? '', description: r.description ?? '' })}
      columns={[
        { key: 'code', label: 'Código', render: (r) => <b className="font-mono">{r.code}</b> },
        { key: 'type', label: 'Descuento', render: (r) => (r.type === 'PERCENT' ? `${r.value}%` : r.type === 'FIXED' ? money(r.value) : TYPE.FREE_SHIPPING) },
        { key: 'min', label: 'Compra mínima', render: (r) => (r.minSubtotal ? money(r.minSubtotal) : '—') },
        { key: 'uses', label: 'Usos', render: (r) => `${r.usedCount}${r.maxUses != null ? ` / ${r.maxUses}` : ''}` },
        { key: 'ends', label: 'Vence', render: (r) => (r.endsAt ? dateShort(r.endsAt) : 'Sin vencimiento') },
        { key: 'email', label: 'Solo para', render: (r) => <span className="text-xs">{r.email ?? '—'}</span> },
        { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Activo' : 'Inactivo'}</Badge> },
      ]}
      fields={[
        { key: 'code', label: 'Código', type: 'text', required: true, upper: true, placeholder: 'VERANO20' },
        { key: 'type', label: 'Tipo', type: 'select', options: Object.entries(TYPE).map(([value, label]) => ({ value, label })) },
        { key: 'value', label: 'Valor (% o pesos)', type: 'number', show: (v) => v.type !== 'FREE_SHIPPING' },
        { key: 'minSubtotal', label: 'Compra mínima (COP)', type: 'number' },
        { key: 'maxUses', label: 'Usos máximos', type: 'number', nullable: true, hint: 'Vacío = ilimitado' },
        { key: 'email', label: 'Restringir a un correo', type: 'text', hint: 'Opcional' },
        { key: 'startsAt', label: 'Inicia', type: 'datetime' },
        { key: 'endsAt', label: 'Vence', type: 'datetime' },
        { key: 'description', label: 'Descripción interna', type: 'text', span: 2 },
        { key: 'active', label: 'Activo', type: 'toggle', span: 2 },
      ]}
    />
  );
}
