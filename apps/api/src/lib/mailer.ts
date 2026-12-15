import { env } from '../env';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Plantilla simple de correo con la identidad de la tienda. */
export function emailLayout(opts: { title: string; bodyHtml: string; ctaLabel?: string; ctaUrl?: string; footer?: string }) {
  const cta =
    opts.ctaLabel && opts.ctaUrl
      ? `<p style="margin:28px 0"><a href="${esc(opts.ctaUrl)}" style="background:#d7ff3a;color:#0b0b0c;padding:14px 26px;text-decoration:none;font-weight:700;letter-spacing:.04em;border-radius:999px;display:inline-block">${esc(opts.ctaLabel)}</a></p>`
      : '';
  return `<!doctype html><html><body style="margin:0;background:#f3f1ec;font-family:Helvetica,Arial,sans-serif;color:#0b0b0c">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <div style="font-size:22px;font-weight:900;letter-spacing:.18em;margin-bottom:24px">THE STRIP</div>
    <div style="background:#fff;border-radius:20px;padding:32px">
      <h1 style="margin:0 0 16px;font-size:26px;line-height:1.15">${esc(opts.title)}</h1>
      <div style="font-size:15px;line-height:1.6">${opts.bodyHtml}</div>
      ${cta}
    </div>
    <p style="font-size:12px;color:#777;margin-top:20px">${opts.footer ?? ''}</p>
  </div></body></html>`;
}

/**
 * Envía un correo con Resend. Si no hay RESEND_API_KEY, solo lo registra en consola
 * (útil en desarrollo) y devuelve false.
 */
export async function sendMail(msg: MailMessage): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    console.log(`[mail:dev] → ${msg.to} | ${msg.subject}`);
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [msg.to], subject: msg.subject, html: msg.html }),
    });
    if (!res.ok) {
      console.error('Resend error', res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error('mail error', e);
    return false;
  }
}

export { esc as escapeHtml };
