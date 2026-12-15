'use client';
import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Spinner } from '@/components/ui';
import { api, fetcher, useSession } from '@/lib/api';
import { DEPARTMENTS, ORDER_STATUS, dateShort, money } from '@/lib/format';
import type { PublicOrder } from '@/lib/types';

export default function AccountPage() {
  const { user, loading, mutate } = useSession();
  if (loading) return <div className="grid place-items-center py-40"><Spinner className="h-8 w-8" /></div>;
  return user ? <Dashboard onLogout={() => mutate()} /> : <AuthForms onDone={() => mutate()} />;
}

function AuthForms({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api(mode === 'login' ? '/auth/login' : '/auth/register', { body: mode === 'login' ? { email: f.email, password: f.password } : f });
      onDone();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-14 sm:px-8 md:grid-cols-2">
      <div>
        <p className="label-mono text-mute">Mi cuenta</p>
        <h1 className="mt-2 font-display text-6xl uppercase leading-[0.9] sm:text-8xl">{mode === 'login' ? 'Ingresa' : 'Crea tu cuenta'}</h1>
        <p className="mt-4 max-w-sm text-sm text-mute">Guarda tus direcciones, sigue tus pedidos y compra más rápido.</p>
      </div>
      <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white/70 p-6 sm:p-8">
        {mode === 'register' && (
          <>
            <Field label="Nombre" value={f.name} onChange={(v) => setF({ ...f, name: v })} required autoComplete="name" />
            <Field label="Celular (opcional)" value={f.phone} onChange={(v) => setF({ ...f, phone: v })} autoComplete="tel" />
          </>
        )}
        <Field label="Correo" type="email" value={f.email} onChange={(v) => setF({ ...f, email: v })} required autoComplete="email" />
        <Field label="Contraseña" type="password" value={f.password} onChange={(v) => setF({ ...f, password: v })} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        {err && <p role="alert" className="text-sm font-semibold text-flare">{err}</p>}
        <button disabled={busy} className="btn-ink w-full">{busy ? <Spinner /> : mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
        <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }} className="w-full text-center text-sm font-semibold underline underline-offset-4">
          {mode === 'login' ? '¿Eres nuevo? Crea tu cuenta' : 'Ya tengo cuenta'}
        </button>
      </form>
    </div>
  );
}

function Field({ label, onChange, ...p }: { label: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'>) {
  return (
    <label className="block">
      <span className="label-mono mb-1.5 block text-mute">{label}</span>
      <input {...p} onChange={(e) => onChange(e.target.value)} className="field" />
    </label>
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const { user } = useSession();
  const { data: orders } = useSWR<PublicOrder[]>('/account/orders', fetcher);
  const { data: addresses, mutate: reloadAddr } = useSWR<any[]>('/auth/addresses', fetcher);
  const [adding, setAdding] = useState(false);
  const [a, setA] = useState({ label: 'Casa', recipient: '', phone: '', department: '', city: '', line1: '', notes: '' });
  const [err, setErr] = useState('');

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} });
    onLogout();
  }
  async function saveAddr(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      await api('/auth/addresses', { body: { ...a, notes: a.notes || undefined, isDefault: !addresses?.length } });
      setAdding(false);
      reloadAddr();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono text-mute">Hola de nuevo</p>
          <h1 className="font-display text-6xl uppercase leading-none sm:text-8xl">{user?.name.split(' ')[0]}</h1>
        </div>
        <div className="flex gap-3">
          {user?.isStaff && <Link href="/admin" className="btn-lime btn-sm">Panel admin</Link>}
          <button onClick={logout} className="btn-ghost btn-sm">Cerrar sesión</button>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="mb-4 font-display text-3xl uppercase">Mis pedidos</h2>
        {!orders ? <Spinner /> : orders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-ink/25 p-8 text-center text-sm text-mute">Aún no tienes pedidos. <Link href="/tienda" className="font-semibold underline">Empieza a comprar</Link></p>
        ) : (
          <ul className="divide-y divide-ink/10 rounded-2xl bg-white/70">
            {orders.map((o) => (
              <li key={o.publicId}>
                <Link href={`/pedido/${o.publicId}`} className="flex flex-wrap items-center justify-between gap-3 p-5 transition hover:bg-lime/40">
                  <span><b className="font-mono">#{o.number}</b> <span className="text-sm text-mute">· {dateShort(o.createdAt)} · {o.items.reduce((n, i) => n + i.qty, 0)} artículos</span></span>
                  <span className="flex items-center gap-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
                    <b className="font-mono">{money(o.total)}</b>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl uppercase">Direcciones</h2>
          <button onClick={() => setAdding(!adding)} className="btn-ghost btn-sm">{adding ? 'Cancelar' : 'Agregar'}</button>
        </div>
        {adding && (
          <form onSubmit={saveAddr} className="mb-6 grid gap-4 rounded-2xl bg-white/70 p-5 sm:grid-cols-2">
            <Field label="Nombre de la dirección" value={a.label} onChange={(v) => setA({ ...a, label: v })} required />
            <Field label="Quién recibe" value={a.recipient} onChange={(v) => setA({ ...a, recipient: v })} required />
            <Field label="Celular" value={a.phone} onChange={(v) => setA({ ...a, phone: v })} required minLength={7} />
            <label className="block"><span className="label-mono mb-1.5 block text-mute">Departamento</span>
              <select required value={a.department} onChange={(e) => setA({ ...a, department: e.target.value })} className="field"><option value="">Selecciona…</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select>
            </label>
            <Field label="Ciudad" value={a.city} onChange={(v) => setA({ ...a, city: v })} required />
            <Field label="Dirección" value={a.line1} onChange={(v) => setA({ ...a, line1: v })} required minLength={4} />
            {err && <p className="text-sm font-semibold text-flare sm:col-span-2">{err}</p>}
            <button className="btn-ink sm:col-span-2">Guardar dirección</button>
          </form>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {addresses?.map((d) => (
            <div key={d.id} className="rounded-2xl bg-white/70 p-5 text-sm">
              <p className="font-semibold">{d.label} {d.isDefault && <span className="label-mono ml-2 rounded-full bg-lime px-2 py-0.5">Principal</span>}</p>
              <p className="mt-1 text-mute">{d.recipient} · {d.phone}<br />{d.line1}, {d.city}, {d.department}</p>
              <button onClick={async () => { await api(`/auth/addresses/${d.id}`, { method: 'DELETE' }); reloadAddr(); }} className="mt-3 text-xs font-semibold text-flare underline">Eliminar</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
