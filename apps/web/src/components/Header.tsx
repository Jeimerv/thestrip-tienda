'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { fetcher, useSession, useSettings } from '@/lib/api';
import { cartCount, useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import type { Banner, Collection, ProductList } from '@/lib/types';
import { Logo, Marquee } from './ui';

const NAV = [
  { href: '/tienda', label: 'Tienda' },
  { href: '/tienda?sort=new', label: 'Nuevo' },
  { href: '/tienda?offers=1', label: 'Ofertas' },
];

export function Header() {
  const settings = useSettings();
  const { user } = useSession();
  const items = useCart((s) => s.items);
  const setOpenCart = useCart((s) => s.setOpen);
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { data: banners } = useSWR<Banner[]>('/banners', fetcher, { revalidateOnFocus: false });
  const { data: collections } = useSWR<Collection[]>('/collections', fetcher, { revalidateOnFocus: false });

  useEffect(() => setMounted(true), []);
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = menu ? 'hidden' : '';
  }, [menu]);

  const strip = (banners ?? []).filter((b) => b.placement === 'STRIP').map((b) => b.title);
  const ticker = strip.length ? strip : settings?.store.announcement ? [settings.store.announcement] : ['ENVÍOS A TODO EL PAÍS', 'PAGA EN CUOTAS CON ADDI'];
  const count = mounted ? cartCount(items) : 0;

  return (
    <>
      <div className="bg-ink py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-paper">
        <Marquee items={ticker} />
      </div>
      <header className={`sticky top-0 z-50 transition-all duration-300 ${scrolled ? 'bg-paper/85 shadow-[0_1px_0_rgba(11,11,12,0.12)] backdrop-blur-xl' : 'bg-paper'}`}>
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between px-4 sm:px-8">
          <div className="flex flex-1 items-center gap-8">
            <button className="-ml-2 p-2 lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menú">
              <Menu size={22} />
            </button>
            <nav className="hidden items-center gap-7 lg:flex" aria-label="Principal">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="label-mono relative py-1 after:absolute after:bottom-0 after:left-0 after:h-px after:w-0 after:bg-ink after:transition-all hover:after:w-full">
                  {n.label}
                </Link>
              ))}
              {!!collections?.length && (
                <div className="group relative">
                  <button className="label-mono py-1">Colecciones</button>
                  <div className="invisible absolute left-0 top-full w-64 translate-y-2 rounded-2xl border border-ink/10 bg-paper p-2 opacity-0 shadow-xl transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                    {collections.map((c) => (
                      <Link key={c.id} href={`/coleccion/${c.slug}`} className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-lime">
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </nav>
          </div>

          <Link href="/" aria-label="Inicio" className="text-[1.65rem]">
            <Logo name={settings?.store.name ?? 'THE STRIP'} />
          </Link>

          <div className="flex flex-1 items-center justify-end gap-1">
            <button onClick={() => setSearch(true)} aria-label="Buscar" className="rounded-full p-2.5 hover:bg-ink hover:text-paper">
              <Search size={20} />
            </button>
            <Link href="/cuenta" aria-label="Mi cuenta" className="hidden rounded-full p-2.5 hover:bg-ink hover:text-paper sm:block">
              <User size={20} />
              {user && <span className="sr-only">{user.name}</span>}
            </Link>
            <button onClick={() => setOpenCart(true)} aria-label={`Carrito, ${count} productos`} className="relative rounded-full p-2.5 hover:bg-ink hover:text-paper">
              <ShoppingBag size={20} />
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 font-mono text-[10px] font-bold text-white ring-2 ring-paper">{count}</span>}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menu && (
          <motion.div className="fixed inset-0 z-[75] flex flex-col bg-ink text-paper" initial={{ clipPath: 'circle(0% at 8% 4%)' }} animate={{ clipPath: 'circle(150% at 8% 4%)' }} exit={{ clipPath: 'circle(0% at 8% 4%)' }} transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}>
            <div className="flex items-center justify-between px-4 py-4">
              <Logo name={settings?.store.name ?? 'THE STRIP'} className="text-2xl" />
              <button onClick={() => setMenu(false)} aria-label="Cerrar menú" className="rounded-full p-2 hover:bg-lime hover:text-ink">
                <X size={24} />
              </button>
            </div>
            <nav className="flex flex-1 flex-col justify-center gap-1 px-6">
              {[...NAV, { href: '/cuenta', label: user ? 'Mi cuenta' : 'Ingresar' }, ...(collections ?? []).map((c) => ({ href: `/coleccion/${c.slug}`, label: c.name }))].map((n, i) => (
                <motion.div key={n.href + n.label} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 + i * 0.05 }}>
                  <Link href={n.href} className="block font-display text-6xl uppercase leading-[1.05] hover:text-lime">
                    {n.label}
                  </Link>
                </motion.div>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <SearchOverlay open={search} onClose={() => setSearch(false)} />
    </>
  );
}

function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { data } = useSWR<ProductList>(debounced.length >= 2 ? `/products?q=${encodeURIComponent(debounced)}&pageSize=6` : null, fetcher);

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    onClose();
    router.push(`/tienda?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[78] overflow-y-auto bg-paper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-8">
            <div className="flex justify-end">
              <button onClick={onClose} aria-label="Cerrar búsqueda" className="rounded-full p-2 hover:bg-ink hover:text-paper">
                <X size={24} />
              </button>
            </div>
            <form onSubmit={go} className="mt-6">
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar…"
                aria-label="Buscar productos"
                className="w-full border-b-2 border-ink bg-transparent pb-4 font-display text-6xl uppercase outline-none placeholder:text-ink/25 sm:text-8xl"
              />
            </form>
            <div className="mt-10 grid gap-3">
              {data?.items.map((p) => (
                <Link key={p.id} href={`/producto/${p.slug}`} onClick={onClose} className="flex items-center justify-between rounded-2xl border border-ink/10 px-5 py-4 transition hover:bg-lime">
                  <span className="font-semibold">{p.name}</span>
                  <span className="font-mono text-sm">{money(p.price)}</span>
                </Link>
              ))}
              {data && data.items.length === 0 && <p className="text-mute">Sin resultados para “{debounced}”.</p>}
              {q.trim().length >= 2 && (data?.total ?? 0) > 6 && (
                <button onClick={go} className="btn-ghost mt-2 justify-self-start">
                  Ver los {data?.total} resultados
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
