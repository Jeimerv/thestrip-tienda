'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useSettings } from '@/lib/api';
import { NewsletterForm } from './NewsletterForm';

const KEY = 'ts-newsletter';

function offerWords(type: string, value: number): string[] {
  if (type === 'PERCENT') return [`${value}%`, 'OFF'];
  if (type === 'FIXED') return [value >= 1000 ? `$${Math.round(value / 1000)}K` : `$${value}`, 'OFF'];
  return ['ENVÍO', 'GRATIS'];
}

export function NewsletterPopup() {
  const settings = useSettings();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const blocked = pathname.startsWith('/admin') || pathname.startsWith('/checkout') || pathname.startsWith('/pago');

  useEffect(() => {
    if (blocked || !settings?.newsletter.enabled) return;
    try {
      const last = Number(localStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < 7 * 86400000) return;
    } catch {
      /* sin storage: se muestra igual una vez */
    }
    const t = setTimeout(() => setOpen(true), 9000);
    return () => clearTimeout(t);
  }, [blocked, settings?.newsletter.enabled]);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* noop */
    }
  };

  return (
    <AnimatePresence>
      {open && settings && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-ink/60 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Suscripción al boletín"
            className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] bg-paper md:grid md:grid-cols-2"
            initial={{ y: 40, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: 'spring', damping: 24, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative hidden bg-lime md:block">
              <div className="stripes absolute inset-0 text-ink/90 [mask-image:linear-gradient(120deg,black,transparent_80%)]" />
              <div className="absolute bottom-6 left-6 font-display text-[7rem] uppercase leading-[0.85] text-ink">
                {offerWords(settings.newsletter.couponType, settings.newsletter.couponValue).map((w) => (
                  <span key={w} className="block">
                    {w}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-8 md:p-10">
              <button onClick={close} aria-label="Cerrar" className="absolute right-4 top-4 rounded-full p-2 hover:bg-ink hover:text-paper">
                <X size={18} />
              </button>
              <p className="label-mono text-mute">Lista privada</p>
              <h2 className="mt-3 font-display text-4xl uppercase leading-[0.95]">{settings.newsletter.title}</h2>
              <p className="mb-6 mt-3 text-sm text-mute">{settings.newsletter.subtitle}</p>
              <NewsletterForm />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
