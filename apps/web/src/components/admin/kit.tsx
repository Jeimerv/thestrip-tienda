'use client';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import useSWR from 'swr';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { api, fetcher } from '@/lib/api';

// ───────────── Avisos ─────────────

interface ToastState {
  items: { id: number; msg: string; tone: 'ok' | 'error' }[];
  push: (msg: string, tone?: 'ok' | 'error') => void;
}
export const useToasts = create<ToastState>((set) => ({
  items: [],
  push: (msg, tone = 'ok') => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items, { id, msg, tone }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((t) => t.id !== id) })), 4000);
  },
}));
export const toast = (msg: string, tone: 'ok' | 'error' = 'ok') => useToasts.getState().push(msg, tone);
export const toastError = (e: unknown) => toast((e as Error)?.message ?? 'Error inesperado', 'error');

export function Toaster() {
  const items = useToasts((s) => s.items);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-semibold shadow-xl ${t.tone === 'ok' ? 'bg-ink text-lime' : 'bg-flare text-white'}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

// ───────────── Estructura ─────────────

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-5xl uppercase leading-none">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '', title, actions }: { children: React.ReactNode; className?: string; title?: string; actions?: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border border-ink/10 bg-white p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="label-mono text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'bg-smoke text-ink' }: { children: React.ReactNode; tone?: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${tone}`}>{children}</span>;
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (n: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm">
      <button disabled={page <= 1} onClick={() => onChange(page - 1)} className="btn-ghost btn-sm">Anterior</button>
      <span className="font-mono">{page} / {pages}</span>
      <button disabled={page >= pages} onClick={() => onChange(page + 1)} className="btn-ghost btn-sm">Siguiente</button>
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T extends { id: string }>({ rows, columns, onRowClick, empty = 'Sin registros' }: { rows: T[] | undefined; columns: Column<T>[]; onRowClick?: (row: T) => void; empty?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-ink/10 bg-smoke/60">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`label-mono px-4 py-3 font-medium ${c.className ?? ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/5">
          {!rows ? (
            <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-mute">Cargando…</td></tr>
          ) : rows.length === 0 ? (
            <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-mute">{empty}</td></tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'cursor-pointer hover:bg-lime/30' : ''}>
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.className ?? ''}`}>{c.render ? c.render(r) : String((r as any)[c.key] ?? '—')}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-ink/60 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className={`my-8 w-full rounded-3xl bg-paper shadow-2xl ${wide ? 'max-w-4xl' : 'max-w-xl'}`}>
        <div className="flex items-center justify-between border-b border-ink/10 px-6 py-4">
          <h2 className="font-display text-3xl uppercase">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 hover:bg-ink hover:text-paper"><X size={18} /></button>
        </div>
        <div className="p-6">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-ink/10 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

// ───────────── Campos de formulario ─────────────

export function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <span className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="label-mono text-mute">{children}</span>
      {hint && <span className="text-[11px] text-mute/80">{hint}</span>}
    </span>
  );
}

type InputProps = { label: string; hint?: string; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>;

export function TextField({ label, hint, className = '', value, onChange, ...rest }: InputProps & { value: string | number | null | undefined; onChange: (v: string) => void }) {
  return (
    <label className={`block ${className}`}>
      <Label hint={hint}>{label}</Label>
      <input {...rest} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className="field" />
    </label>
  );
}

export function NumberField({ label, hint, className = '', value, onChange, nullable, ...rest }: InputProps & { value: number | null | undefined; onChange: (v: number | null) => void; nullable?: boolean }) {
  return (
    <label className={`block ${className}`}>
      <Label hint={hint}>{label}</Label>
      <input
        {...rest}
        type="number"
        inputMode="numeric"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? (nullable ? null : 0) : Number(e.target.value))}
        className="field font-mono"
      />
    </label>
  );
}

export function TextArea({ label, hint, className = '', value, onChange, rows = 4 }: { label: string; hint?: string; className?: string; value: string | null | undefined; onChange: (v: string) => void; rows?: number }) {
  return (
    <label className={`block ${className}`}>
      <Label hint={hint}>{label}</Label>
      <textarea rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className="field" />
    </label>
  );
}

export function SelectField({ label, hint, className = '', value, onChange, options, placeholder }: { label: string; hint?: string; className?: string; value: string | null | undefined; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <label className={`block ${className}`}>
      <Label hint={hint}>{label}</Label>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className="field">
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Toggle({ label, hint, checked, onChange, className = '' }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-ink/15 bg-white/60 px-4 py-3 ${className}`}>
      <span><span className="block text-sm font-semibold">{label}</span>{hint && <span className="text-xs text-mute">{hint}</span>}</span>
      <span className="relative inline-block h-6 w-11 shrink-0">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="absolute inset-0 rounded-full bg-ink/20 transition peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-lime" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-paper transition peer-checked:translate-x-5 peer-checked:bg-lime" />
      </span>
    </label>
  );
}

export function TagsField({ label, hint, className = '', value, onChange, suggestions }: { label: string; hint?: string; className?: string; value: string[]; onChange: (v: string[]) => void; suggestions?: string[] }) {
  const [text, setText] = useState('');
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setText('');
  };
  return (
    <div className={className}>
      <Label hint={hint}>{label}</Label>
      <div className="field flex flex-wrap items-center gap-1.5 !py-2">
        {value.map((t) => (
          <button key={t} type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-paper hover:bg-flare">
            {t} <X size={11} />
          </button>
        ))}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)); }}
          onBlur={() => text && add(text)}
          placeholder={value.length ? '' : 'Escribe y presiona Enter'}
          list={suggestions ? `sug-${label}` : undefined}
          className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm outline-none"
        />
        {suggestions && <datalist id={`sug-${label}`}>{suggestions.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>}
      </div>
    </div>
  );
}

// ───────────── Imágenes (Cloudinary firmado o URL) ─────────────

async function uploadToCloudinary(file: File): Promise<string> {
  const sign = await api<any>('/admin/uploads/sign');
  if (!sign.enabled) throw new Error('La subida de archivos no está configurada (Cloudinary). Pega la URL de la imagen.');
  const fd = new FormData();
  fd.append('file', file);
  fd.append('api_key', sign.apiKey);
  fd.append('timestamp', String(sign.timestamp));
  fd.append('folder', sign.folder);
  fd.append('signature', sign.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`, { method: 'POST', body: fd });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? 'No se pudo subir la imagen');
  return json.secure_url as string;
}

export function ImageUploadButton({ onUploaded, multiple }: { onUploaded: (urls: string[]) => void; multiple?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input ref={ref} type="file" accept="image/*" multiple={multiple} hidden onChange={async (e) => {
        const files = [...(e.target.files ?? [])];
        if (!files.length) return;
        setBusy(true);
        try {
          const urls: string[] = [];
          for (const f of files) urls.push(await uploadToCloudinary(f));
          onUploaded(urls);
        } catch (err) {
          toastError(err);
        } finally {
          setBusy(false);
          if (ref.current) ref.current.value = '';
        }
      }} />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="btn-ghost btn-sm">
        <Upload size={14} /> {busy ? 'Subiendo…' : 'Subir'}
      </button>
    </>
  );
}

export function ImageField({ label, value, onChange, className = '' }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void; className?: string }) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-ink/15 bg-smoke">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={20} className="text-mute" />}
        </div>
        <input value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} placeholder="https://…" className="field" />
        <ImageUploadButton onUploaded={(u) => onChange(u[0])} />
      </div>
    </div>
  );
}

export function ImagesField({ value, onChange }: { value: { url: string; alt?: string | null }[]; onChange: (v: { url: string; alt?: string | null }[]) => void }) {
  const [url, setUrl] = useState('');
  const move = (i: number, d: number) => {
    const next = [...value];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {value.map((img, i) => (
          <div key={img.url + i} className="group relative aspect-[4/5] overflow-hidden rounded-xl border border-ink/15 bg-smoke">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            {i === 0 && <span className="label-mono absolute left-1.5 top-1.5 rounded-full bg-lime px-2 py-0.5 !text-[9px]">Principal</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/70 p-1 text-paper opacity-0 transition group-hover:opacity-100">
              <button type="button" onClick={() => move(i, -1)} className="px-2 text-xs" aria-label="Mover antes">←</button>
              <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="Quitar" className="px-2"><Trash2 size={13} /></button>
              <button type="button" onClick={() => move(i, 1)} className="px-2 text-xs" aria-label="Mover después">→</button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Pega la URL de una imagen" className="field" />
        <button type="button" onClick={() => { if (url.trim()) { onChange([...value, { url: url.trim() }]); setUrl(''); } }} className="btn-ink btn-sm shrink-0">Agregar</button>
        <ImageUploadButton multiple onUploaded={(urls) => onChange([...value, ...urls.map((u) => ({ url: u }))])} />
      </div>
    </div>
  );
}

// ───────────── Selector de productos ─────────────

export function ProductPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  const { data } = useSWR<{ items: { id: string; name: string }[] }>(`/admin/products?pageSize=100${q ? `&q=${encodeURIComponent(q)}` : ''}`, fetcher);
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto…" className="field mb-2" />
      <div className="max-h-56 overflow-y-auto rounded-xl border border-ink/15 bg-white/60 p-2">
        {data?.items.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-lime/40">
            <input type="checkbox" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} className="h-4 w-4 accent-ink" />
            {p.name}
          </label>
        ))}
        {data && !data.items.length && <p className="p-3 text-sm text-mute">Sin resultados</p>}
      </div>
      <p className="mt-1.5 text-xs text-mute">{value.length} seleccionados</p>
    </div>
  );
}

export const toDateInput = (d?: string | null) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
