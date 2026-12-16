'use client';
import { Eye, Mail, Send } from 'lucide-react';
import { CrudPage } from '@/components/admin/CrudPage';
import { HowTo } from '@/components/admin/HowTo';
import { Badge, toast, toastError } from '@/components/admin/kit';
import { api } from '@/lib/api';
import { dateShort } from '@/lib/format';

const STATUS: Record<string, { l: string; t: string }> = { DRAFT: { l: 'Borrador', t: 'bg-smoke' }, SCHEDULED: { l: 'Enviando…', t: 'bg-amber-200' }, SENT: { l: 'Enviada', t: 'bg-lime' } };

export default function CampaignsPage() {
  return (
    <CrudPage<any>
      intro={
        <HowTo
          steps={[
            ['Crea la campaña', 'Título, mensaje, imagen y, si quieres, un cupón (creado antes en Cupones) y una colección de productos.'],
            ['Se publica sola', 'Tiene su página /campana/… y la primera activa aparece en la portada. Usa las fechas para programarla.'],
            ['Comparte el enlace', 'El ícono del ojo abre la página: copia ese enlace para historias, WhatsApp o la biografía de Instagram.'],
            ['Correo (opcional)', 'Con tipo “Correo”, el sobre envía una prueba y el avión la manda a todos los suscriptores. Necesita Resend.'],
          ]}
        />
      }
      title="Campañas"
      subtitle="Una campaña WEB crea una página de aterrizaje (/campana/…) con cupón y colección. Una campaña de CORREO además se envía a todos los suscriptores del boletín."
      endpoint="/admin/campaigns"
      noun="Campaña"
      wide
      defaults={{ name: '', slug: '', kind: 'WEB', title: '', subject: '', body: '', image: null, ctaLabel: '', ctaUrl: '', couponCode: '', collectionId: '', startsAt: null, endsAt: null, active: true }}
      fromRow={(r) => ({ ...r, subject: r.subject ?? '', ctaLabel: r.ctaLabel ?? '', ctaUrl: r.ctaUrl ?? '', couponCode: r.couponCode ?? '', collectionId: r.collectionId ?? '' })}
      columns={[
        { key: 'name', label: 'Campaña', render: (r) => <span><b>{r.name}</b><br /><span className="font-mono text-xs text-mute">/campana/{r.slug}</span></span> },
        { key: 'kind', label: 'Tipo', render: (r) => <Badge tone={r.kind === 'EMAIL' ? 'bg-sky-200' : 'bg-smoke'}>{r.kind === 'EMAIL' ? 'Correo + web' : 'Web'}</Badge> },
        { key: 'status', label: 'Envío por correo', render: (r) => r.kind !== 'EMAIL' ? '—' : <span><Badge tone={STATUS[r.status].t}>{STATUS[r.status].l}</Badge>{r.status === 'SENT' && <span className="ml-2 text-xs text-mute">{r.sentCount} envíos · {r.sentAt && dateShort(r.sentAt)}</span>}</span> },
        { key: 'coupon', label: 'Cupón', render: (r) => (r.couponCode ? <code className="font-mono text-xs">{r.couponCode}</code> : '—') },
        { key: 'active', label: 'Publicada', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-smoke'}>{r.active ? 'Sí' : 'No'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Nombre interno', type: 'text', required: true },
        { key: 'kind', label: 'Tipo', type: 'select', options: [{ value: 'WEB', label: 'Solo página web' }, { value: 'EMAIL', label: 'Correo a suscriptores + web' }] },
        { key: 'title', label: 'Título público', type: 'text', required: true, span: 2 },
        { key: 'subject', label: 'Asunto del correo', type: 'text', span: 2, show: (v) => v.kind === 'EMAIL' },
        { key: 'body', label: 'Mensaje', type: 'textarea', span: 2, hint: 'Separa párrafos con una línea en blanco' },
        { key: 'image', label: 'Imagen', type: 'image', span: 2 },
        { key: 'couponCode', label: 'Cupón asociado', type: 'text', upper: true, hint: 'Código existente en Cupones' },
        { key: 'collectionId', label: 'Colección a mostrar', type: 'select', options: { from: '/admin/collections' } },
        { key: 'ctaLabel', label: 'Texto del botón', type: 'text' },
        { key: 'ctaUrl', label: 'Enlace del botón', type: 'text', placeholder: '/tienda?offers=1' },
        { key: 'slug', label: 'URL (opcional)', type: 'text', span: 2 },
        { key: 'startsAt', label: 'Visible desde', type: 'datetime' },
        { key: 'endsAt', label: 'Visible hasta', type: 'datetime' },
        { key: 'active', label: 'Publicada en la web', type: 'toggle', span: 2 },
      ]}
      rowActions={(r, reload) => (
        <>
          <a href={`/campana/${r.slug}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Ver página" className="rounded-full p-2 hover:bg-ink hover:text-paper"><Eye size={15} /></a>
          {r.kind === 'EMAIL' && (
            <>
              <button
                aria-label="Enviar correo de prueba"
                title="Enviar correo de prueba"
                onClick={async (e) => {
                  e.stopPropagation();
                  const email = prompt('¿A qué correo enviamos la prueba?');
                  if (!email) return;
                  try {
                    const res = await api<{ sent: boolean; note?: string }>(`/admin/campaigns/${r.id}/test`, { body: { email } });
                    toast(res.sent ? 'Prueba enviada' : (res.note ?? 'No se pudo enviar'), res.sent ? 'ok' : 'error');
                  } catch (err) { toastError(err); }
                }}
                className="rounded-full p-2 hover:bg-ink hover:text-paper"
              ><Mail size={15} /></button>
              {r.status !== 'SENT' && (
                <button
                  aria-label="Enviar a todos los suscriptores"
                  title="Enviar a todos los suscriptores"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!confirm('Se enviará esta campaña a TODOS los suscriptores activos. ¿Continuar?')) return;
                    try {
                      const res = await api<{ queued: number }>(`/admin/campaigns/${r.id}/send`, { body: {} });
                      toast(`Enviando a ${res.queued} suscriptores…`);
                      reload();
                    } catch (err) { toastError(err); }
                  }}
                  className="rounded-full p-2 text-emerald-700 hover:bg-lime"
                ><Send size={15} /></button>
              )}
            </>
          )}
        </>
      )}
    />
  );
}
