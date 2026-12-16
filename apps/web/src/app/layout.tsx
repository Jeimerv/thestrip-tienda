import type { Metadata, Viewport } from 'next';
import { Anton, Inter_Tight, JetBrains_Mono } from 'next/font/google';
import { ShopChrome } from '@/components/ShopChrome';
import { SITE_URL } from '@/lib/server';
import './globals.css';

const display = Anton({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const sans = Inter_Tight({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'The Strip Store — Nacidos para el éxito', template: '%s · The Strip Store' },
  description: 'Streetwear, gorras, calzado y accesorios en Medellín. Envíos a todo Colombia, pago en cuotas con Addi, tarjetas, PSE y contra entrega.',
  openGraph: { type: 'website', locale: 'es_CO', siteName: 'THE STRIP' },
};

export const viewport: Viewport = { themeColor: '#000000', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-lime focus:px-4 focus:py-2">
          Saltar al contenido
        </a>
        <ShopChrome>{children}</ShopChrome>
      </body>
    </html>
  );
}
