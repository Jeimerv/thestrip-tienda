'use client';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge } from '@/components/admin/kit';
import { today } from '@/lib/finance';
import { money } from '@/lib/format';

interface Expense { id: string; name: string; category: string; amount: number; date: string; monthly: boolean; endsAt: string | null }

const CATEGORIES = ['Publicidad', 'Empaque', 'Domicilios que asumes', 'Arriendo', 'Nómina', 'Servicios', 'Plataformas', 'Transporte', 'Impuestos', 'Otros'];
// La fecha llega como medianoche UTC: se muestra sin convertir a hora local
const day = (d: string) => new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function ExpensesPage() {
  return (
    <CrudPage<Expense>
      title="Gastos"
      subtitle="Lo que pagas para que la tienda funcione. No anotes aquí la compra de mercancía: ese valor va en Costos y se descuenta con cada venta."
      endpoint="/admin/expenses"
      noun="Gasto"
      defaults={{ name: '', category: 'Publicidad', amount: null, date: today(), monthly: false, endsAt: null, notes: '' }}
      fields={[
        { key: 'name', label: '¿En qué gastaste?', type: 'text', required: true, span: 2, placeholder: 'Pauta en Instagram' },
        { key: 'category', label: 'Categoría', type: 'select', options: CATEGORIES.map((c) => ({ value: c, label: c })) },
        { key: 'amount', label: 'Valor (COP)', type: 'number', nullable: true, required: true },
        { key: 'date', label: 'Fecha', type: 'date', required: true },
        { key: 'monthly', label: 'Se repite cada mes', hint: 'Arriendo, nómina, plataformas', type: 'toggle' },
        { key: 'endsAt', label: 'Último cobro', hint: 'Vacío = sigue activo', type: 'date', show: (v) => v.monthly },
        { key: 'notes', label: 'Nota (opcional)', type: 'text', span: 2 },
      ]}
      toPayload={(v) => ({ ...v, endsAt: v.monthly ? v.endsAt : null })}
      columns={[
        { key: 'name', label: 'Gasto', render: (r) => <b>{r.name}</b> },
        { key: 'category', label: 'Categoría' },
        { key: 'date', label: 'Fecha', render: (r) => <>{day(r.date)} {r.monthly && <Badge>{r.endsAt ? `Mensual hasta ${day(r.endsAt)}` : 'Mensual'}</Badge>}</> },
        { key: 'amount', label: 'Valor', className: 'text-right', render: (r) => <b className="font-mono">{money(r.amount)}</b> },
      ]}
    />
  );
}
