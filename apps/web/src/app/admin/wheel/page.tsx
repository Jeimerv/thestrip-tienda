'use client';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { CrudPage } from '@/components/admin/CrudPage';
import { Badge, Card, DataTable, NumberField, PageHeader, TextField, Toggle, toast, toastError } from '@/components/admin/kit';
import { WheelBadge, WheelFace } from '@/components/wheel/Wheel';
import { api, fetcher } from '@/lib/api';
import { dateTime, money } from '@/lib/format';

const TYPES = { PERCENT: 'Cupón %', FIXED: 'Cupón en pesos', FREE_SHIPPING: 'Envío gratis', GIFT: 'Regalo físico', NONE: 'Sin premio' };

interface Prize { id: string; label: string; type: keyof typeof TYPES; value: number; weight: number; minSubtotal: number; maxWins: number | null; wins: number; position: number; active: boolean }
interface Spin { id: string; label: string; type: string; couponCode: string | null; redeemed: boolean; createdAt: string; order: { number: number; name: string }; coupon: { usedCount: number; active: boolean } | null }

export default function WheelAdminPage() {
  const { data: settings, error, mutate } = useSWR<any>('/admin/settings', fetcher, { revalidateOnFocus: false, shouldRetryOnError: false });
  const { data: prizes } = useSWR<Prize[]>('/admin/wheel/prizes', fetcher);
  const { data: spins, mutate: reloadSpins } = useSWR<Spin[]>('/admin/wheel/spins', fetcher);
  const [cfg, setCfg] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (settings) setCfg(settings.wheel); }, [settings]);

  const live = (prizes ?? []).filter((p) => p.active && p.weight > 0 && (p.maxWins == null || p.wins < p.maxWins));
  const totalWeight = live.reduce((s, p) => s + p.weight, 0);

  async function save(next = cfg) {
    setBusy(true);
    try {
      await api('/admin/settings/wheel', { method: 'PUT', body: next });
      toast(next.enabled ? 'Ruleta encendida y guardada' : 'Configuración guardada (ruleta apagada)');
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Ruleta de premios" subtitle="Cada pedido pagado desde el monto mínimo tiene un giro. El cliente la ve en la página de su pedido y el premio lo decide el servidor." />

      <div className="mb-10 grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="Configuración">
          {error ? (
            <p className="text-sm text-mute">Solo quien tiene permiso de configuración puede encender o cambiar las reglas. Los premios sí los puedes editar abajo.</p>
          ) : cfg ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Toggle label={cfg.enabled ? 'La ruleta está ENCENDIDA' : 'La ruleta está apagada'} hint="Se guarda al instante" checked={cfg.enabled} onChange={(v) => { const next = { ...cfg, enabled: v }; setCfg(next); save(next); }} className="sm:col-span-2" />
              <NumberField label="Compra mínima (COP)" hint="Sin contar el domicilio" value={cfg.minPurchase} onChange={(v) => setCfg({ ...cfg, minPurchase: v ?? 0 })} />
              <NumberField label="Días para usar el cupón" value={cfg.validDays} onChange={(v) => setCfg({ ...cfg, validDays: v ?? 30 })} />
              <TextField label="Título" value={cfg.title} onChange={(v) => setCfg({ ...cfg, title: v })} />
              <TextField label="Texto" value={cfg.subtitle} onChange={(v) => setCfg({ ...cfg, subtitle: v })} />
              <button onClick={() => save()} disabled={busy} className="btn-ink btn-sm sm:col-span-2 sm:justify-self-start">{busy ? 'Guardando…' : 'Guardar reglas'}</button>
            </div>
          ) : <p className="text-sm text-mute">Cargando…</p>}
        </Card>
        <Card title="Así se ve">
          <div className="relative mx-auto aspect-square w-full max-w-[18rem]">
            {live.length > 1 ? (<><WheelFace segments={live} /><WheelBadge /></>) : <p className="pt-20 text-center text-sm text-mute">Activa al menos dos premios.</p>}
          </div>
          <ul className="mt-4 space-y-1 text-sm">
            {live.map((p) => (
              <li key={p.id} className="flex justify-between"><span>{p.label}</span><span className="font-mono">{totalWeight ? ((p.weight / totalWeight) * 100).toFixed(1) : 0}%</span></li>
            ))}
          </ul>
        </Card>
      </div>

      <CrudPage<Prize>
        title="Premios"
        subtitle="El “peso” define qué tan probable es cada premio: uno con peso 20 sale el doble que uno con peso 10. Los porcentajes de arriba se calculan solos."
        endpoint="/admin/wheel/prizes"
        noun="Premio"
        defaults={{ label: '', type: 'PERCENT', value: 10, weight: 10, minSubtotal: 0, maxWins: null, position: (prizes?.length ?? 0), active: true }}
        columns={[
          { key: 'label', label: 'Premio', render: (r) => <b>{r.label}</b> },
          { key: 'type', label: 'Tipo', render: (r) => <span className="text-xs">{TYPES[r.type]}{r.type === 'PERCENT' ? ` · ${r.value}%` : r.type === 'FIXED' ? ` · ${money(r.value)}` : ''}</span> },
          { key: 'weight', label: 'Peso', render: (r) => <span className="font-mono">{r.weight}</span> },
          { key: 'wins', label: 'Entregados', render: (r) => <span className="font-mono">{r.wins}{r.maxWins != null ? ` / ${r.maxWins}` : ''}</span> },
          { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'En la ruleta' : 'Fuera'}</Badge> },
        ]}
        fields={[
          { key: 'label', label: 'Texto en la ruleta', type: 'text', required: true, hint: 'Corto, máx. 24', span: 2 },
          { key: 'type', label: 'Tipo de premio', type: 'select', options: Object.entries(TYPES).map(([value, label]) => ({ value, label })) },
          { key: 'value', label: 'Valor (% o pesos)', type: 'number', show: (v) => v.type === 'PERCENT' || v.type === 'FIXED' },
          { key: 'weight', label: 'Peso (probabilidad)', type: 'number' },
          { key: 'maxWins', label: 'Cupo máximo', type: 'number', nullable: true, hint: 'Vacío = sin límite' },
          { key: 'minSubtotal', label: 'Compra mínima para usar el cupón', type: 'number', show: (v) => ['PERCENT', 'FIXED', 'FREE_SHIPPING'].includes(v.type) },
          { key: 'position', label: 'Posición en la ruleta', type: 'number' },
          { key: 'active', label: 'Incluir en la ruleta', type: 'toggle', span: 2 },
        ]}
      />

      <Card title="Últimos giros" className="mt-10">
        <DataTable
          rows={spins}
          empty="Todavía nadie ha girado"
          columns={[
            { key: 'createdAt', label: 'Fecha', render: (r) => <span className="text-xs">{dateTime(r.createdAt)}</span> },
            { key: 'order', label: 'Pedido', render: (r) => <span><b className="font-mono">#{r.order.number}</b> {r.order.name}</span> },
            { key: 'label', label: 'Ganó', render: (r) => <b>{r.label}</b> },
            { key: 'state', label: 'Estado', render: (r) => r.couponCode ? <span className="text-xs"><code>{r.couponCode}</code> · {r.coupon?.usedCount ? 'usado' : r.coupon?.active ? 'sin usar' : 'anulado'}</span> : r.type === 'GIFT' ? (
              <button onClick={async () => { try { await api(`/admin/wheel/spins/${r.id}`, { method: 'PATCH', body: { redeemed: !r.redeemed } }); reloadSpins(); } catch (e) { toastError(e); } }} className={`btn-sm rounded-full px-3 py-1.5 text-xs font-bold ${r.redeemed ? 'bg-emerald-200' : 'bg-ink text-white'}`}>{r.redeemed ? 'Entregado ✓' : 'Marcar entregado'}</button>
            ) : '—' },
          ]}
        />
      </Card>
    </>
  );
}
