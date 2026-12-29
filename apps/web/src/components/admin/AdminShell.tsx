'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BadgePercent, Boxes, ClipboardList, FolderTree, Gauge, Image as ImageIcon, KeyRound, LayoutGrid, ListChecks, LogOut, Mail, Megaphone, Menu, Package, ScrollText,
  Settings, SlidersHorizontal, Store, Tag, Truck, Users, X, Disc3, Undo2, MessageCircle, Coins, Receipt, Target, TrendingUp,
} from 'lucide-react';
import { api, can, useSession } from '@/lib/api';
import { Logo, Spinner } from '../ui';
import { Toaster } from './kit';

const NAV: { group: string; items: { href: string; label: string; icon: any; perms: string[] }[] }[] = [
  { group: 'General', items: [{ href: '/admin', label: 'Resumen', icon: Gauge, perms: ['dashboard.view'] }] },
  {
    group: 'Catálogo',
    items: [
      { href: '/admin/products', label: 'Productos', icon: Package, perms: ['products.manage', 'inventory.manage'] },
      { href: '/admin/categories', label: 'Categorías', icon: FolderTree, perms: ['categories.manage'] },
      { href: '/admin/collections', label: 'Colecciones', icon: LayoutGrid, perms: ['collections.manage'] },
      { href: '/admin/filters', label: 'Filtros', icon: SlidersHorizontal, perms: ['filters.manage'] },
      { href: '/admin/inventory', label: 'Inventario', icon: Boxes, perms: ['inventory.manage'] },
    ],
  },
  {
    group: 'Ventas',
    items: [
      { href: '/admin/orders', label: 'Pedidos', icon: ClipboardList, perms: ['orders.view'] },
      { href: '/admin/returns', label: 'Devoluciones', icon: Undo2, perms: ['orders.view'] },
      { href: '/admin/whatsapp', label: 'WhatsApp', icon: MessageCircle, perms: ['support.manage'] },
    ],
  },
  {
    group: 'Finanzas',
    items: [
      { href: '/admin/profit', label: 'Ganancias', icon: TrendingUp, perms: ['finance.manage'] },
      { href: '/admin/goal', label: 'Meta y simulador', icon: Target, perms: ['finance.manage'] },
      { href: '/admin/costs', label: 'Costos', icon: Coins, perms: ['finance.manage'] },
      { href: '/admin/expenses', label: 'Gastos', icon: Receipt, perms: ['finance.manage'] },
    ],
  },
  {
    group: 'Marketing',
    items: [
      { href: '/admin/wheel', label: 'Ruleta', icon: Disc3, perms: ['coupons.manage'] },
      { href: '/admin/coupons', label: 'Cupones', icon: Tag, perms: ['coupons.manage'] },
      { href: '/admin/promotions', label: 'Promociones', icon: BadgePercent, perms: ['promotions.manage'] },
      { href: '/admin/campaigns', label: 'Campañas', icon: Megaphone, perms: ['campaigns.manage'] },
      { href: '/admin/banners', label: 'Banners', icon: ImageIcon, perms: ['banners.manage'] },
      { href: '/admin/subscribers', label: 'Suscriptores', icon: Mail, perms: ['subscribers.manage'] },
    ],
  },
  {
    group: 'Operación',
    items: [
      { href: '/admin/shipping', label: 'Domicilios', icon: Truck, perms: ['shipping.manage'] },
      { href: '/admin/settings', label: 'Configuración', icon: Settings, perms: ['settings.manage'] },
    ],
  },
  {
    group: 'Administración',
    items: [
      { href: '/admin/users', label: 'Usuarios', icon: Users, perms: ['users.manage'] },
      { href: '/admin/roles', label: 'Roles y permisos', icon: KeyRound, perms: ['roles.manage'] },
      { href: '/admin/audit', label: 'Actividad', icon: ScrollText, perms: ['audit.view'] },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading, mutate } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner className="h-8 w-8" /></div>;
  if (!user || !user.isStaff) return <AdminLogin denied={!!user} onDone={() => mutate()} />;

  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.perms.some((p) => can(user, p))) })).filter((g) => g.items.length);
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  const Sidebar = (
    <div className="flex h-full flex-col bg-ink text-paper">
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/admin"><Logo className="text-2xl" /></Link>
        <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Cerrar menú"><X /></button>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6" aria-label="Administración">
        {nav.map((g) => (
          <div key={g.group}>
            <p className="label-mono mb-2 px-3 !text-[10px] text-paper/40">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive(i.href) ? 'bg-lime text-ink' : 'text-paper/75 hover:bg-paper/10 hover:text-paper'}`}>
                    <i.icon size={17} strokeWidth={1.8} /> {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-paper/15 p-4 text-sm">
        <p className="truncate font-semibold">{user.name}</p>
        <p className="label-mono !text-[10px] text-paper/50">{user.roleName}</p>
        <div className="mt-3 flex gap-2">
          <Link href="/" target="_blank" className="btn-sm flex flex-1 items-center justify-center gap-1.5 rounded-full border border-paper/30 px-3 py-2 text-xs font-bold hover:bg-paper hover:text-ink"><Store size={13} /> Ver tienda</Link>
          <button onClick={async () => { await api('/auth/logout', { method: 'POST', body: {} }); mutate(); }} aria-label="Cerrar sesión" className="rounded-full border border-paper/30 p-2 hover:bg-flare"><LogOut size={14} /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#ebe8e1] lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{Sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 bg-ink/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72">{Sidebar}</div>
        </div>
      )}
      <div className="min-w-0">
        <div className="sticky top-0 z-40 flex items-center gap-3 border-b border-ink/10 bg-[#ebe8e1]/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Abrir menú"><Menu /></button>
          <Logo className="text-xl" />
        </div>
        <main className="mx-auto max-w-[1300px] p-4 sm:p-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}

function AdminLogin({ denied, onDone }: { denied: boolean; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('/auth/login', { body: { email, password } });
      onDone();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-ink px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-paper p-8">
        <Logo className="text-3xl" />
        <p className="label-mono mt-6 text-mute">Panel de administración</p>
        {denied && (
          <div className="mt-4 rounded-xl bg-flare/10 p-3 text-sm font-semibold text-flare">
            Tu cuenta no tiene acceso al panel.
            <button type="button" onClick={async () => { await api('/auth/logout', { method: 'POST', body: {} }); onDone(); }} className="ml-1 underline">Cambiar de cuenta</button>
          </div>
        )}
        <div className="mt-5 space-y-4">
          <label className="block"><span className="label-mono mb-1.5 block text-mute">Correo</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field" autoComplete="username" /></label>
          <label className="block"><span className="label-mono mb-1.5 block text-mute">Contraseña</span><input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field" autoComplete="current-password" /></label>
          {err && <p role="alert" className="text-sm font-semibold text-flare">{err}</p>}
          <button disabled={busy} className="btn-ink w-full">{busy ? <Spinner /> : 'Entrar'}</button>
        </div>
      </form>
    </div>
  );
}

export const _icons = { ListChecks };
