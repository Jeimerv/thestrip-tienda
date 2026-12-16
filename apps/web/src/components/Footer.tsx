'use client';
import Link from 'next/link';
import { useSettings } from '@/lib/api';
import { NewsletterForm } from './NewsletterForm';
import { Badge } from './Brand';

export function Footer() {
  const s = useSettings();
  const store = s?.store;
  const wa = store?.whatsapp ? `https://wa.me/${store.whatsapp.replace(/\D/g, '')}` : undefined;

  return (
    <footer className="mt-24 bg-ink text-paper">
      <div className="mx-auto max-w-[1500px] px-4 pb-8 pt-16 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="label-mono text-paper/50">Lista privada</p>
            <h2 className="mt-3 max-w-xl font-display text-5xl uppercase leading-[0.95] sm:text-6xl">{s?.newsletter.title ?? 'Entra a la lista'}</h2>
            <p className="mb-6 mt-4 max-w-md text-sm text-paper/60">{s?.newsletter.subtitle}</p>
            <div className="max-w-lg">
              <NewsletterForm tone="dark" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 text-sm">
            <div>
              <p className="label-mono mb-4 text-paper/50">Comprar</p>
              <ul className="space-y-2.5">
                <li><Link href="/tienda" className="hover:text-lime">Toda la tienda</Link></li>
                <li><Link href="/tienda?sort=new" className="hover:text-lime">Nuevo</Link></li>
                <li><Link href="/tienda?offers=1" className="hover:text-lime">Ofertas</Link></li>
                <li><Link href="/cuenta" className="hover:text-lime">Mi cuenta</Link></li>
                <li><Link href="/seguimiento" className="hover:text-lime">Rastrear, cambios y devoluciones</Link></li>
              </ul>
            </div>
            <div>
              <p className="label-mono mb-4 text-paper/50">Ayuda</p>
              <ul className="space-y-2.5">
                {wa && <li><a href={wa} target="_blank" rel="noreferrer" className="hover:text-lime">WhatsApp</a></li>}
                {store?.instagram && <li><a href={store.instagram} target="_blank" rel="noreferrer" className="hover:text-lime">Instagram</a></li>}
                {store?.email && <li><a href={`mailto:${store.email}`} className="hover:text-lime">{store.email}</a></li>}
                {store?.phone && <li>{store.phone}</li>}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-paper/15 pt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-paper/60">
          <span>Pagos:</span>
          {s?.payments.wompi && <span>Tarjetas · PSE · Nequi</span>}
          {s?.payments.addi && <span>Addi</span>}
          {s?.payments.cod && <span>Contra entrega</span>}
          {s?.payments.transfer && <span>Transferencia</span>}
        </div>

        <div className="select-none overflow-hidden pt-8">
          <Badge className="mx-auto h-auto w-56 rounded-full" />
        </div>
        <p className="mt-4 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-paper/40">
          © {new Date().getFullYear()} {store?.name ?? 'THE STRIP'} · {store?.address}
        </p>
      </div>
    </footer>
  );
}
