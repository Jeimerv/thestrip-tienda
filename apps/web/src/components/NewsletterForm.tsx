'use client';
import { useState } from 'react';
import { api, useSettings } from '@/lib/api';

interface Props {
  tone?: 'light' | 'dark' | 'lime';
  compact?: boolean;
  onDone?: () => void;
}

export function NewsletterForm({ tone = 'light', compact, onDone }: Props) {
  const settings = useSettings();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState<string | undefined>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('loading');
    try {
      const r = await api<{ alreadySubscribed: boolean; couponCode?: string; emailSent?: boolean }>('/newsletter/subscribe', { body: { email } });
      setCode(r.couponCode);
      setMessage(
        r.alreadySubscribed
          ? 'Ya estás en la lista. Tu cupón de bienvenida fue enviado a tu correo.'
          : r.couponCode
            ? 'Listo. Este es tu cupón de bienvenida:'
            : '¡Listo! Te enviamos tu cupón de bienvenida al correo.',
      );
      setState('ok');
      onDone?.();
    } catch (err: any) {
      setMessage(err.message);
      setState('error');
    }
  }

  const input =
    tone === 'dark'
      ? 'border-paper/30 bg-transparent text-paper placeholder:text-paper/50 focus:border-lime'
      : 'border-ink/40 bg-transparent text-ink placeholder:text-ink/50 focus:border-ink';

  if (state === 'ok') {
    return (
      <div role="status" className={compact ? 'text-sm' : ''}>
        <p className="font-semibold">{message}</p>
        {code && (
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(code)}
            className="mt-3 rounded-xl bg-ink px-4 py-3 font-mono text-lg font-bold tracking-widest text-lime"
            title="Copiar cupón"
          >
            {code}
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="w-full">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tucorreo@email.com"
          aria-label="Correo electrónico"
          className={`min-w-0 flex-1 rounded-full border px-5 py-3.5 text-sm outline-none transition ${input}`}
        />
        <button type="submit" disabled={state === 'loading' || settings?.newsletter.enabled === false} className={tone === 'dark' ? 'btn-lime' : 'btn-ink'}>
          {state === 'loading' ? 'Enviando…' : 'Quiero mi cupón'}
        </button>
      </div>
      {state === 'error' && <p className="mt-2 text-sm font-semibold text-flare">{message}</p>}
      <p className={`mt-2 text-[11px] ${tone === 'dark' ? 'text-paper/50' : 'text-ink/55'}`}>
        Al suscribirte aceptas recibir novedades y promociones. Puedes darte de baja cuando quieras.
      </p>
    </form>
  );
}
