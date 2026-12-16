'use client';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Card, NumberField, PageHeader, SelectField, TextArea, TextField, Toggle, toast, toastError } from '@/components/admin/kit';
import { Spinner } from '@/components/ui';
import { api, fetcher } from '@/lib/api';

type S = Record<string, any>;
const TABS = [['store', 'Tienda'], ['home', 'Portada'], ['payments', 'Pagos'], ['newsletter', 'Boletín y bienvenida']] as const;
const DESIGNS = [
  { value: 'classic', name: 'Arma tu estrén', preview: '/inicio-1', text: 'Portada oscura y animada: piezas flotando, la pinta que se arma al bajar y un carrusel de categorías.' },
  { value: 'rack', name: 'El Perchero', preview: '/inicio-2', text: 'Portada clara, tipo almacén: la ropa colgada que se desliza, la pared de categorías y la repisa de tenis.' },
] as const;

export default function SettingsPage() {
  const { data, mutate } = useSWR<{ store: S; home: S; payments: S; newsletter: S }>('/admin/settings', fetcher, { revalidateOnFocus: false });
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('store');
  const [form, setForm] = useState<S>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setForm(data[tab]);
  }, [data, tab]);

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true);
    try {
      await api(`/admin/settings/${tab}`, { method: 'PUT', body: form });
      toast('Configuración guardada');
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  // La portada se guarda con un solo clic
  async function choose(design: string) {
    setBusy(true);
    try {
      await api('/admin/settings/home', { method: 'PUT', body: { design } });
      toast('Portada cambiada. Se ve en la tienda en un minuto');
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="grid place-items-center py-32"><Spinner className="h-8 w-8" /></div>;

  return (
    <>
      <PageHeader title="Configuración" subtitle="Datos de la tienda, medios de pago y el cupón de bienvenida del boletín." actions={tab !== 'home' && <button onClick={save} disabled={busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Guardar cambios'}</button>} />
      <div className="mb-6 flex gap-2">
        {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k} className={`rounded-full border px-5 py-2 text-sm font-bold ${tab === k ? 'border-ink bg-ink text-paper' : 'border-ink/20 bg-white hover:border-ink'}`}>{l}</button>)}
      </div>

      {tab === 'store' && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Nombre de la tienda" value={form.name} onChange={(v) => set('name', v)} />
            <TextField label="Eslogan" value={form.tagline} onChange={(v) => set('tagline', v)} />
            <TextField label="Correo de contacto" value={form.email} onChange={(v) => set('email', v)} />
            <TextField label="Teléfono" value={form.phone} onChange={(v) => set('phone', v)} />
            <TextField label="WhatsApp (solo números con indicativo)" value={form.whatsapp} onChange={(v) => set('whatsapp', v)} placeholder="573001234567" />
            <TextField label="Instagram (URL)" value={form.instagram} onChange={(v) => set('instagram', v)} placeholder="https://instagram.com/tu_cuenta" />
            <TextField label="Dirección / ciudad" value={form.address} onChange={(v) => set('address', v)} className="sm:col-span-2" />
            <TextArea label="Mensaje de la cinta superior" hint="Los banners “Cinta superior” tienen prioridad" value={form.announcement} onChange={(v) => set('announcement', v)} rows={2} className="sm:col-span-2" />
            <Toggle label="Permitir recoger en tienda" checked={!!form.pickupEnabled} onChange={(v) => set('pickupEnabled', v)} />
            <TextField label="Dirección de retiro" value={form.pickupAddress} onChange={(v) => set('pickupAddress', v)} />
          </div>
        </Card>
      )}

      {tab === 'home' && (
        <div className="grid gap-4 md:grid-cols-2">
          {DESIGNS.map((d) => {
            const active = (data.home?.design ?? 'classic') === d.value;
            return (
              <Card key={d.value}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-3xl uppercase leading-[1.1]">{d.name}</h2>
                  {active && <span className="label-mono shrink-0 rounded-full bg-ink px-3 py-1 text-white">En la tienda</span>}
                </div>
                <p className="mt-2 text-sm text-mute">{d.text}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button onClick={() => choose(d.value)} disabled={busy || active} className="btn-ink btn-sm">{active ? 'Portada actual' : 'Usar esta portada'}</button>
                  <a href={d.preview} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">Ver vista previa</a>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <Card title="Medios de pago habilitados">
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle label="Wompi" hint="Tarjetas, PSE, Nequi, Bancolombia. Requiere llaves en el servidor." checked={!!form.wompi} onChange={(v) => set('wompi', v)} />
              <Toggle label="Addi" hint="Compra ahora, paga después. Requiere credenciales de aliado." checked={!!form.addi} onChange={(v) => set('addi', v)} />
              <Toggle label="Pago contra entrega" checked={!!form.cod} onChange={(v) => set('cod', v)} />
              <Toggle label="Transferencia bancaria" checked={!!form.transfer} onChange={(v) => set('transfer', v)} />
            </div>
            <p className="mt-4 text-xs text-mute">Wompi y Addi solo aparecen en la tienda si además tienen sus claves configuradas como variables de entorno en Render.</p>
          </Card>
          <Card title="Límites de monto (COP, 0 = sin límite)">
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField label="Addi: mínimo" hint="Confirma el vigente con Addi" value={form.addiMin} onChange={(v) => set('addiMin', v ?? 0)} />
              <NumberField label="Addi: máximo" value={form.addiMax} onChange={(v) => set('addiMax', v ?? 0)} />
              <NumberField label="Contra entrega: máximo" value={form.codMax} onChange={(v) => set('codMax', v ?? 0)} />
            </div>
          </Card>
          <Card title="Transferencia">
            <TextArea label="Instrucciones que ve el cliente" value={form.transferInstructions} onChange={(v) => set('transferInstructions', v)} rows={3} />
          </Card>
        </div>
      )}

      {tab === 'newsletter' && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Toggle label="Boletín activo" hint="Muestra la ventana emergente, el pie de página y la portada" checked={!!form.enabled} onChange={(v) => set('enabled', v)} className="sm:col-span-2" />
            <TextField label="Título" value={form.title} onChange={(v) => set('title', v)} className="sm:col-span-2" />
            <TextArea label="Subtítulo" value={form.subtitle} onChange={(v) => set('subtitle', v)} rows={2} className="sm:col-span-2" />
            <SelectField label="Tipo de cupón de bienvenida" value={form.couponType} onChange={(v) => set('couponType', v)} options={[{ value: 'PERCENT', label: 'Porcentaje' }, { value: 'FIXED', label: 'Valor fijo (COP)' }, { value: 'FREE_SHIPPING', label: 'Envío gratis' }]} />
            {form.couponType !== 'FREE_SHIPPING' && <NumberField label={form.couponType === 'PERCENT' ? 'Porcentaje' : 'Valor en pesos'} value={form.couponValue} onChange={(v) => set('couponValue', v ?? 0)} />}
            <NumberField label="Compra mínima para usarlo (COP)" value={form.minSubtotal} onChange={(v) => set('minSubtotal', v ?? 0)} />
            <NumberField label="Días de vigencia" value={form.validDays} onChange={(v) => set('validDays', v ?? 30)} />
          </div>
          <p className="mt-4 text-xs text-mute">Cada suscriptor recibe un código único de un solo uso, atado a su correo, que llega por email. Para enviar correos configura RESEND_API_KEY en el servidor.</p>
        </Card>
      )}
    </>
  );
}
