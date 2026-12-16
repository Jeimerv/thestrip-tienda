'use client';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { Copy, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, Card, PageHeader, TextArea, TextField, Toggle, toast, toastError } from '@/components/admin/kit';
import { CHAT_STATUS, Composer, Messages, OrderChips, type ChatDetail } from '@/components/admin/whatsapp/Chat';
import { api, can, fetcher, useSession } from '@/lib/api';

const TABS = [
  ['inbox', 'Bandeja'],
  ['test', 'Probar el bot'],
  ['config', 'Configurar'],
  ['connect', 'Conectar'],
] as const;
type Tab = (typeof TABS)[number][0];

interface Status { configured: boolean; missing: string[]; webhookUrl: string; botEnabled: boolean; notify: boolean }

export default function WhatsappPage() {
  const { user } = useSession();
  const [tab, setTab] = useState<Tab | null>(null);
  const { data: status, mutate } = useSWR<Status>('/admin/whatsapp/status', fetcher);
  // Sin conexión con Meta lo útil es probar el bot; ya conectado, la bandeja
  const current: Tab = tab ?? (status && !status.configured ? 'test' : 'inbox');
  const settings = can(user, 'settings.manage');

  return (
    <>
      <PageHeader
        title="Soporte por WhatsApp"
        subtitle="Un asistente responde pedidos, cambios, envíos y pagos a cualquier hora, y pasa a tu equipo cuando hace falta."
        actions={status && (
          <div className="flex gap-2">
            <Badge tone={status.configured ? 'bg-emerald-200' : 'bg-amber-200'}>{status.configured ? 'Conectado' : 'Sin conectar'}</Badge>
            <Badge tone={status.botEnabled ? 'bg-emerald-200' : 'bg-smoke'}>{status.botEnabled ? 'Bot encendido' : 'Bot apagado'}</Badge>
          </div>
        )}
      />
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.filter(([k]) => k !== 'config' || settings).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={current === k} className={`rounded-full border px-4 py-2 text-xs font-bold ${current === k ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}>
            {label}
          </button>
        ))}
      </div>
      {status && current === 'inbox' && <Inbox />}
      {status && current === 'test' && <Simulator />}
      {status && current === 'config' && settings && <Config onSaved={mutate} />}
      {status && current === 'connect' && <Connect status={status} />}
    </>
  );
}

interface Item { id: string; phone: string; name: string | null; status: ChatDetail['status']; unread: number; preview: string; lastMessageAt: string }

function Inbox() {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const { data, mutate } = useSWR<{ items: Item[]; counts: Record<string, number> }>(`/admin/whatsapp/conversations${filter ? `?status=${filter}` : ''}`, fetcher, { refreshInterval: 5000 });
  const { data: chat, mutate: setChat } = useSWR<ChatDetail>(selected ? `/admin/whatsapp/conversations/${selected}` : null, fetcher, { refreshInterval: 5000 });

  const change = async (status: ChatDetail['status']) => {
    try {
      await setChat(await api(`/admin/whatsapp/conversations/${selected}`, { method: 'PATCH', body: { status } }), false);
      mutate();
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar conversaciones" className="w-full border-b border-ink/10 bg-white px-4 py-3 text-sm font-semibold">
          <option value="">Todas</option>
          {Object.entries(CHAT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}{data?.counts[k] ? ` (${data.counts[k]})` : ''}</option>)}
        </select>
        <ul className="max-h-[32rem] overflow-y-auto">
          {data?.items.map((c) => (
            <li key={c.id}>
              <button onClick={() => setSelected(c.id)} className={`block w-full border-b border-ink/5 px-4 py-3 text-left ${selected === c.id ? 'bg-smoke' : 'hover:bg-smoke/50'}`}>
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate text-sm">{c.name ?? `+${c.phone}`}</b>
                  {c.status === 'HUMAN' && <Badge tone={CHAT_STATUS.HUMAN.tone}>{c.unread || 'Asesor'}</Badge>}
                </span>
                <span className="block truncate text-xs text-mute">{c.preview}</span>
              </button>
            </li>
          ))}
          {data && !data.items.length && <li className="p-6 text-center text-sm text-mute">Cuando alguien escriba a tu WhatsApp, aparece aquí.</li>}
        </ul>
      </div>

      <div className="flex h-[36rem] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white">
        {chat ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-4 py-3">
              <p className="text-sm"><b>{chat.name ?? 'Cliente'}</b> <span className="text-mute">+{chat.phone}</span></p>
              <div className="flex gap-2">
                <a href={`https://wa.me/${chat.phone}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm" title="Abrir en WhatsApp"><ExternalLink size={14} /></a>
                {chat.status !== 'BOT' && <button onClick={() => change('BOT')} className="btn-ghost btn-sm">Devolver al bot</button>}
                {chat.status !== 'CLOSED' && <button onClick={() => change('CLOSED')} className="btn-ghost btn-sm">Cerrar</button>}
              </div>
            </div>
            <OrderChips orders={chat.orders} />
            <Messages chat={chat} />
            <Composer
              disabled={!chat.windowOpen}
              placeholder={chat.windowOpen ? 'Escribe tu respuesta…' : 'Solo puedes responder 24 h después de que el cliente escriba'}
              onSend={async (text) => {
                try {
                  await setChat(await api(`/admin/whatsapp/conversations/${chat.id}/messages`, { body: { text } }), false);
                  mutate();
                } catch (e) {
                  toastError(e);
                }
              }}
            />
          </>
        ) : (
          <p className="m-auto p-8 text-center text-sm text-mute">Elige una conversación.</p>
        )}
      </div>
    </div>
  );
}

function Simulator() {
  const [phone, setPhone] = useState('3001234567');
  const [chat, setChat] = useState<ChatDetail>();

  async function send(text: string, display?: string) {
    try {
      setChat(await api<ChatDetail>('/admin/whatsapp/simulate', { body: { phone, text, display } }));
    } catch (e) {
      toastError(e);
    }
  }
  async function reset() {
    try {
      await api(`/admin/whatsapp/simulate/${phone.replace(/\D/g, '')}`, { method: 'DELETE' });
      setChat(undefined);
    } catch (e) {
      toastError(e);
    }
  }

  // Las opciones del último menú se pueden tocar, como en WhatsApp
  const lastOut = chat?.messages.filter((m) => m.direction === 'OUT').at(-1);
  const options = [...(lastOut?.body.matchAll(/^(\d{1,2})\. (.+)$/gm) ?? [])];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="flex h-[36rem] flex-col overflow-hidden rounded-[2rem] border-4 border-ink bg-white">
        <div className="flex items-center justify-between bg-ink px-4 py-3 text-white">
          <p className="text-sm font-bold">The Strip Store</p>
          <button onClick={reset} className="inline-flex items-center gap-1 text-xs opacity-80 hover:opacity-100"><RotateCcw size={13} /> Reiniciar</button>
        </div>
        <Messages chat={chat} asCustomer />
        {!!options.length && (
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto border-t border-ink/10 bg-white p-2">
            {options.map((o) => <button key={o[1]} onClick={() => send(o[1], o[2])} className="rounded-full border border-ink/25 px-3 py-1 text-xs font-semibold hover:bg-ink hover:text-white">{o[2]}</button>)}
          </div>
        )}
        <Composer onSend={(t) => send(t)} placeholder="Escribe como si fueras el cliente…" />
      </div>
      <Card title="Cómo probarlo">
        <TextField label="Celular del cliente de prueba" hint="Usa el de un pedido para ver su estado" value={phone} onChange={(v) => { setPhone(v); setChat(undefined); }} inputMode="tel" />
        <p className="mt-4 text-sm text-mute">Esto no envía nada por WhatsApp. Funciona aunque el bot esté apagado. Prueba con:</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {['Hola', 'Dónde va mi pedido', 'Quiero cambiar la talla', 'Cuánto vale el domicilio', 'Cómo puedo pagar', 'Quiero hablar con un asesor'].map((t) => (
            <button key={t} onClick={() => send(t)} className="btn-ghost btn-sm">{t}</button>
          ))}
        </div>
      </Card>
    </div>
  );
}

const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const EVENTS = [
  { toggle: 'notifyCreated', template: 'templateCreated', label: 'Pedido recibido', name: 'pedido_recibido', text: 'Hola {{1}}, recibimos tu pedido #{{2}}. Puedes verlo aquí: {{3}} Gracias por comprar en The Strip.' },
  { toggle: 'notifyPaid', template: 'templatePaid', label: 'Pago confirmado', name: 'pago_confirmado', text: 'Hola {{1}}, confirmamos el pago de tu pedido #{{2}}. Sigue su estado aquí: {{3}} Gracias por tu compra.' },
  { toggle: 'notifyShipped', template: 'templateShipped', label: 'Pedido enviado', name: 'pedido_enviado', text: 'Hola {{1}}, tu pedido #{{2}} va en camino. Envío: {{3}}. Sigue su estado aquí: {{4}} Gracias por tu compra.' },
  { toggle: 'notifyDelivered', template: 'templateDelivered', label: 'Pedido entregado', name: 'pedido_entregado', text: 'Hola {{1}}, tu pedido #{{2}} fue entregado. Si necesitas un cambio, pídelo aquí: {{3}} Gracias por comprar en The Strip.' },
  { toggle: 'notifyReturns', template: 'templateReturns', label: 'Cambios y devoluciones', name: 'devolucion_actualizada', text: 'Hola {{1}}, tu solicitud de devolución #{{2}} está {{3}}. Revisa el detalle aquí: {{4}} Gracias.' },
] as const;

const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast('Copiado'), () => toast('No se pudo copiar', 'error'));

function Config({ onSaved }: { onSaved: () => void }) {
  const { data, mutate } = useSWR<any>('/admin/settings', fetcher, { revalidateOnFocus: false });
  const [cfg, setCfg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setCfg(data.whatsappBot); }, [data]);
  if (!cfg) return <p className="text-sm text-mute">Cargando…</p>;
  const set = (k: string, v: unknown) => setCfg((c: any) => ({ ...c, [k]: v }));
  const setFaq = (i: number, k: string, v: string) => set('faqs', cfg.faqs.map((f: any, j: number) => (j === i ? { ...f, [k]: v } : f)));

  async function save(next = cfg) {
    setBusy(true);
    try {
      await api('/admin/settings/whatsappBot', { method: 'PUT', body: next });
      toast('Guardado');
      mutate();
      onSaved();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }
  const saveButton = <button onClick={() => save()} disabled={busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Guardar cambios'}</button>;

  return (
    <div className="space-y-6">
      <Card title="Asistente automático">
        <div className="grid gap-4 sm:grid-cols-2">
          <Toggle label={cfg.enabled ? 'El bot está ENCENDIDO' : 'El bot está apagado'} hint="Se guarda al instante. Solo responde cuando WhatsApp esté conectado" checked={cfg.enabled} onChange={(v) => { const next = { ...cfg, enabled: v }; setCfg(next); save(next); }} className="sm:col-span-2" />
          <TextArea label="Saludo" value={cfg.greeting} onChange={(v) => set('greeting', v)} rows={2} />
          <TextArea label="Al pasar a un asesor" value={cfg.handoffMessage} onChange={(v) => set('handoffMessage', v)} rows={2} />
          <TextArea label="Fuera de horario" value={cfg.offHoursMessage} onChange={(v) => set('offHoursMessage', v)} rows={2} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <span className="label-mono mb-1.5 block text-mute">Días con asesor</span>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d, i) => (
                <button key={d} type="button" aria-pressed={cfg.hoursDays.includes(i)} onClick={() => set('hoursDays', cfg.hoursDays.includes(i) ? cfg.hoursDays.filter((x: number) => x !== i) : [...cfg.hoursDays, i])} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${cfg.hoursDays.includes(i) ? 'border-ink bg-ink text-white' : 'border-ink/20'}`}>{d}</button>
              ))}
            </div>
          </div>
          <TextField label="Desde" type="time" value={cfg.hoursFrom} onChange={(v) => set('hoursFrom', v)} />
          <TextField label="Hasta" type="time" value={cfg.hoursTo} onChange={(v) => set('hoursTo', v)} />
        </div>
      </Card>

      <Card title="Preguntas frecuentes (máximo 4)">
        <p className="mb-4 text-sm text-mute">Pedidos, cambios, envíos, pagos y ruleta ya se responden solos con los datos de la tienda. Aquí van las tuyas.</p>
        <div className="space-y-4">
          {cfg.faqs.map((f: any, i: number) => (
            <div key={i} className="grid gap-3 rounded-xl bg-smoke/60 p-4 sm:grid-cols-2">
              <TextField label="Título en el menú" hint="Máx. 24" value={f.title} maxLength={24} onChange={(v) => setFaq(i, 'title', v)} />
              <TextField label="Palabras clave" hint="Separadas por coma" value={f.keywords} onChange={(v) => setFaq(i, 'keywords', v)} />
              <TextArea label="Respuesta" value={f.answer} onChange={(v) => setFaq(i, 'answer', v)} rows={2} className="sm:col-span-2" />
              <button onClick={() => set('faqs', cfg.faqs.filter((_: any, j: number) => j !== i))} className="inline-flex items-center gap-1 justify-self-start text-xs font-bold text-flare"><Trash2 size={13} /> Quitar</button>
            </div>
          ))}
        </div>
        {cfg.faqs.length < 4 && <button onClick={() => set('faqs', [...cfg.faqs, { title: '', keywords: '', answer: '' }])} className="btn-ghost btn-sm mt-4"><Plus size={14} /> Agregar pregunta</button>}
      </Card>

      <Card title="Avisos automáticos del pedido">
        <div className="space-y-4">
          <Toggle label={cfg.notify ? 'Avisos ENCENDIDOS' : 'Avisos apagados'} hint="Solo para quien marca la casilla al comprar. Enciéndelos cuando WhatsApp esté conectado y las plantillas aprobadas" checked={cfg.notify} onChange={(v) => set('notify', v)} />
          <p className="text-sm text-mute">Si el cliente te escribió en las últimas 24 h, el aviso sale como mensaje normal. Si no, WhatsApp exige una plantilla aprobada: créala en Meta (categoría <b>Utilidad</b>) con el texto sugerido y escribe aquí su nombre.</p>
          {EVENTS.map((e) => (
            <div key={e.toggle} className="rounded-xl bg-smoke/60 p-4">
              <Toggle label={e.label} checked={cfg[e.toggle]} onChange={(v) => set(e.toggle, v)} />
              <div className="mt-3 flex items-start gap-2 text-xs">
                <p className="flex-1 rounded-lg bg-white p-3 font-mono">{e.text}</p>
                <button onClick={() => copy(e.text)} className="btn-ghost btn-sm" aria-label={`Copiar texto de ${e.label}`}><Copy size={14} /></button>
              </div>
              <TextField label="Nombre de la plantilla en Meta" value={cfg[e.template]} onChange={(v) => set(e.template, v)} placeholder={e.name} className="mt-3" />
            </div>
          ))}
          <TextField label="Idioma de las plantillas" value={cfg.templateLanguage} onChange={(v) => set('templateLanguage', v)} className="max-w-[12rem]" />
        </div>
      </Card>
      {saveButton}
    </div>
  );
}

function Connect({ status }: { status: Status }) {
  const steps: [string, React.ReactNode][] = [
    ['Cuenta de Meta', <>Entra a <a className="underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com</a>, crea una app con el caso de uso de WhatsApp y asóciala a tu portafolio comercial.</>],
    ['Número', 'Agrega el número de la tienda. Si ya lo usas en la app de WhatsApp Business, pregunta por “coexistencia” para no perderla; si no, usa un número nuevo.'],
    ['Token permanente', 'En la configuración del negocio crea un usuario del sistema, dale control de la app y de la cuenta de WhatsApp, y genera un token con permisos whatsapp_business_messaging y whatsapp_business_management.'],
    ['Variables en Render', 'En el servicio de la API → Environment, agrega WHATSAPP_TOKEN, WHATSAPP_PHONE_ID (identificador del número), WHATSAPP_APP_SECRET (clave secreta de la app) y WHATSAPP_VERIFY_TOKEN (una palabra larga que inventes).'],
    ['Webhook', 'En la app de Meta → WhatsApp → Configuración, pega la URL de abajo y el mismo WHATSAPP_VERIFY_TOKEN, y suscríbete al campo “messages”.'],
    ['Publicar y encender', 'Pasa la app a modo activo, agrega el medio de pago en Meta, enciende el bot en “Configurar” y pon tu número en Configuración → Tienda.'],
  ];
  return (
    <div className="space-y-6">
      <Card title="Estado">
        {status.configured && !status.missing.length ? (
          <p className="text-sm">Las credenciales están puestas. Escribe “hola” a tu número para probar.</p>
        ) : (
          <p className="text-sm">Faltan estas variables en Render: <code className="font-mono text-xs">{status.missing.join(', ')}</code></p>
        )}
        <div className="mt-4 flex items-center gap-2">
          <code className="flex-1 break-all rounded-lg bg-smoke p-3 font-mono text-xs">{status.webhookUrl}</code>
          <button onClick={() => copy(status.webhookUrl)} className="btn-ghost btn-sm" aria-label="Copiar URL del webhook"><Copy size={14} /></button>
        </div>
      </Card>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="rounded-2xl border border-ink/10 bg-white p-5">
            <p className="font-display text-4xl leading-none">{i + 1}</p>
            <p className="mt-3 text-sm font-bold">{title}</p>
            <p className="mt-1 text-sm text-ink/70">{text}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm text-mute">Costos de Meta: las primeras 1.000 respuestas de cada mes por número son gratis; cada plantilla de aviso se cobra aparte. Revisa la tarifa vigente para Colombia en la página de precios de WhatsApp Business.</p>
    </div>
  );
}
