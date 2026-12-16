'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageCircle, X } from 'lucide-react';
import { useSettings } from '@/lib/api';
import { whatsappLink } from '@/lib/whatsapp';

/** Botón flotante de ayuda. Los textos están pensados para que el asistente los entienda. */
export function WhatsAppButton() {
  const number = useSettings()?.store.whatsapp;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  // En el checkout no se ofrece salir de la compra
  if (!whatsappLink(number) || pathname === '/checkout') return null;

  const options = [
    ...(pathname.startsWith('/producto/') ? [['Preguntar por este producto', () => `Hola, quiero hablar con un asesor sobre este producto: ${window.location.href}`] as const] : []),
    ['¿Dónde va mi pedido?', () => 'Hola, quiero saber dónde va mi pedido'] as const,
    ['Cambio o devolución', () => 'Hola, quiero hacer un cambio o devolución'] as const,
    ['Ayuda con tallas', () => 'Hola, necesito ayuda con las tallas'] as const,
    ['Hablar con un asesor', () => 'Hola, quiero hablar con un asesor'] as const,
  ];

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <div className="w-64 overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-2xl">
          <p className="bg-ink px-5 py-4 text-sm font-bold text-white">¿En qué te ayudamos?</p>
          <ul>
            {options.map(([label, text]) => (
              <li key={label}>
                <button onClick={() => { window.open(whatsappLink(number, text())!, '_blank', 'noopener'); setOpen(false); }} className="block w-full border-b border-ink/5 px-5 py-3 text-left text-sm font-semibold hover:bg-smoke">
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Ayuda por WhatsApp" className="grid h-14 w-14 place-items-center rounded-full border-2 border-white bg-ink text-white shadow-xl transition hover:scale-105">
        {open ? <X size={24} /> : <MessageCircle size={26} />}
      </button>
    </div>
  );
}
