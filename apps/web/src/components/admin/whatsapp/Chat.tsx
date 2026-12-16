'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Paperclip, Send } from 'lucide-react';
import { Spinner } from '../../ui';

export interface ChatMsg {
  id: string;
  direction: 'IN' | 'OUT';
  author: 'CUSTOMER' | 'BOT' | 'AGENT' | 'SYSTEM';
  body: string;
  status: string | null;
  error: string | null;
  createdAt: string;
}
export interface ChatDetail {
  id: string;
  phone: string;
  name: string | null;
  status: 'BOT' | 'HUMAN' | 'CLOSED';
  simulated: boolean;
  windowOpen: boolean;
  messages: ChatMsg[];
  orders: { id: string; number: number; total: number; name: string; status: string }[];
}

export const CHAT_STATUS = {
  BOT: { label: 'Con el bot', tone: 'bg-smoke' },
  HUMAN: { label: 'Pide asesor', tone: 'bg-amber-200 text-amber-900' },
  CLOSED: { label: 'Cerrada', tone: 'bg-ink/10' },
};

const AUTHOR = { CUSTOMER: '', BOT: 'Bot', AGENT: 'Equipo', SYSTEM: 'Aviso automático' };
const STATUS: Record<string, string> = { sent: 'enviado', delivered: 'entregado', read: 'leído', failed: 'no se envió', simulado: '' };
const time = (d: string) => new Date(d).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** *negrita*, enlaces y archivos adjuntos, sin interpretar HTML. */
function Body({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*|https?:\/\/\S+|\[media:\d+\])/g).map((part, i) => {
        const media = part.match(/^\[media:(\d+)\]$/);
        if (media) return <a key={i} href={`/api/admin/whatsapp/media/${media[1]}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline"><Paperclip size={13} /> Ver archivo</a>;
        if (/^https?:\/\//.test(part)) return <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all underline">{part}</a>;
        if (/^\*[^*\n]+\*$/.test(part)) return <b key={i}>{part.slice(1, -1)}</b>;
        return part;
      })}
    </>
  );
}

export function Messages({ chat, asCustomer }: { chat: ChatDetail | undefined; asCustomer?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const count = chat?.messages.length ?? 0;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count, chat?.id]);
  return (
    <div ref={box} className="flex-1 space-y-3 overflow-y-auto bg-smoke/60 p-4" aria-live="polite">
      {chat?.messages.map((m) => {
        // En el simulador tú eres el cliente; en la bandeja, la tienda
        const mine = asCustomer ? m.direction === 'IN' : m.direction === 'OUT';
        return (
          <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-white'}`}>
              {AUTHOR[m.author] && <span className="label-mono mb-1 block opacity-60">{AUTHOR[m.author]}</span>}
              <Body text={m.body} />
              <span className="mt-1 block text-right text-[10px] opacity-60">
                {time(m.createdAt)}
                {m.status && STATUS[m.status] ? ` · ${STATUS[m.status]}` : ''}
              </span>
              {m.error && <span className="mt-1 block text-[11px] font-semibold text-flare">{m.error}</span>}
            </div>
          </div>
        );
      })}
      {!count && <p className="py-10 text-center text-sm text-mute">Sin mensajes todavía.</p>}
    </div>
  );
}

export function Composer({ onSend, placeholder, disabled }: { onSend: (text: string) => Promise<void>; placeholder: string; disabled?: boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await onSend(text.trim());
      setText('');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex gap-2 border-t border-ink/10 bg-white p-3">
      <input value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} placeholder={placeholder} aria-label="Mensaje" maxLength={1000} className="field flex-1 !py-2.5" />
      <button disabled={disabled || busy || !text.trim()} className="btn-ink btn-sm" aria-label="Enviar">{busy ? <Spinner /> : <Send size={16} />}</button>
    </form>
  );
}

export function OrderChips({ orders }: { orders: ChatDetail['orders'] }) {
  if (!orders.length) return null;
  return (
    <div className="flex flex-wrap gap-2 border-b border-ink/10 bg-white px-4 py-2">
      {orders.map((o) => (
        <Link key={o.id} href={`/admin/orders/${o.id}`} className="rounded-full border border-ink/20 px-3 py-1 text-xs hover:bg-ink hover:text-white">
          <b>#{o.number}</b> · {o.status}
        </Link>
      ))}
    </div>
  );
}
