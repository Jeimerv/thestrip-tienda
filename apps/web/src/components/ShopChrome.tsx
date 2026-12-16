'use client';
import { usePathname } from 'next/navigation';
import { CartDrawer } from './CartDrawer';
import { Footer } from './Footer';
import { Header } from './Header';
import { NewsletterPopup } from './NewsletterPopup';
import { WhatsAppButton } from './WhatsAppButton';

/** Cabecera, pie, carrito y ventana del boletín. El panel /admin tiene su propia interfaz. */
export function ShopChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return <>{children}</>;
  return (
    <>
      <Header />
      <main id="contenido">{children}</main>
      <Footer />
      <CartDrawer />
      <WhatsAppButton />
      <NewsletterPopup />
    </>
  );
}
