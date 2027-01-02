'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { Banknote, Building2, CreditCard, HandCoins, Store, Truck } from 'lucide-react';
import { CouponBox } from '@/components/CouponBox';
import { ProductArt } from '@/components/ProductArt';
import { Empty, Spinner } from '@/components/ui';
import { api, fetcher, useSession, useSettings } from '@/lib/api';
import { useCart } from '@/lib/cart';
import { DEPARTMENTS, money } from '@/lib/format';
import { useQuote } from '@/lib/useQuote';

type PayMethod = 'WOMPI' | 'ADDI' | 'COD' | 'TRANSFER';
interface Addr { id: string; label: string; recipient: string; phone: string; department: string; city: string; line1: string; notes: string | null }

export default function CheckoutPage() {
  const router = useRouter();
  const { items, couponCode, clear } = useCart();
  const settings = useSettings();
  const { user } = useSession();
  const { data: zones } = useSWR<{ department: string; city: string | null }[]>('/shipping-zones', fetcher, { revalidateOnFocus: false });
  const { data: addresses } = useSWR<Addr[]>(user ? '/auth/addresses' : null, fetcher);

  const [f, setF] = useState({ name: '', email: '', phone: '', docType: 'CC', docNumber: '' });
  const [method, setMethod] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [addr, setAddr] = useState({ department: '', city: '', address: '', notes: '' });
  const [pay, setPay] = useState<PayMethod | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (user) setF((p) => ({ ...p, name: p.name || user.name, email: p.email || user.email, phone: p.phone || user.phone || '' }));
  }, [user]);
  useEffect(() => {
    const d = addresses?.[0];
    if (d) setAddr((p) => (p.address ? p : { department: d.department, city: d.city, address: d.line1, notes: d.notes ?? '' }));
  }, [addresses]);

  const { quote, loading } = useQuote({ items, couponCode, email: f.email, method, department: addr.department, city: addr.city });
  const total = quote?.total ?? 0;
  const p = settings?.payments;

  const options = useMemo(() => {
    if (!p) return [];
    const o: { id: PayMethod; icon: typeof CreditCard; title: string; desc: string }[] = [];
    if (p.wompi) o.push({ id: 'WOMPI', icon: CreditCard, title: 'Tarjeta, PSE, Nequi', desc: 'Pago seguro con Wompi (Bancolombia).' });
    if (p.addi && total >= p.addiMin && (p.addiMax === 0 || total <= p.addiMax)) o.push({ id: 'ADDI', icon: HandCoins, title: 'Addi — paga en cuotas', desc: 'Compra ahora y paga después. Sujeto a aprobación.' });
    if (p.cod && method === 'DELIVERY' && (p.codMax === 0 || total <= p.codMax)) o.push({ id: 'COD', icon: Banknote, title: 'Contra entrega', desc: 'Paga en efectivo cuando recibas tu pedido.' });
    if (p.transfer) o.push({ id: 'TRANSFER', icon: Building2, title: 'Transferencia bancaria', desc: 'Te damos los datos al finalizar. Despachamos al confirmar.' });
    return o;
  }, [p, total, method]);

  useEffect(() => {
    if (options.length && !options.some((o) => o.id === pay)) setPay(options[0].id);
  }, [options, pay]);

  // Addi solo admite cédula de ciudadanía
  useEffect(() => {
    if (pay === 'ADDI') setF((prev) => (prev.docType === 'CC' ? prev : { ...prev, docType: 'CC' }));
  }, [pay]);

  const cities = useMemo(() => [...new Set((zones ?? []).filter((z) => z.city && z.department === addr.department).map((z) => z.city!))], [zones, addr.department]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!pay) return setError('Elige un medio de pago');
    if (quote?.issues.length) return setError(quote.issues[0]);
    setBusy(true);
    try {
      const r = await api<{ order: { publicId: string }; payment: { redirectUrl?: string } }>('/orders', {
        body: {
          customer: { name: f.name, email: f.email, phone: f.phone, docType: f.docNumber ? f.docType : undefined, docNumber: f.docNumber || undefined },
          shipping: method === 'PICKUP' ? { method } : { method, department: addr.department, city: addr.city, address: addr.address, notes: addr.notes || undefined },
          items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
          couponCode: couponCode || undefined,
          paymentMethod: pay,
          whatsappOptIn: !!settings?.whatsapp?.notify && whatsappOptIn,
        },
      });
      clear();
      if (r.payment.redirectUrl) window.location.href = r.payment.redirectUrl;
      else router.push(`/pedido/${r.order.publicId}?nuevo=1`);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!mounted) return <div className="grid place-items-center py-40"><Spinner className="h-8 w-8" /></div>;
  if (!items.length) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <Empty title="Tu carrito está vacío"><Link href="/tienda" className="btn-ink mt-4">Ir a la tienda</Link></Empty>
      </div>
    );
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <form onSubmit={submit} className="mx-auto grid max-w-[1300px] gap-12 px-4 pb-10 pt-10 sm:px-8 lg:grid-cols-[1fr_420px]">
      <div className="space-y-10">
        <h1 className="font-display text-6xl uppercase leading-none sm:text-8xl">Checkout</h1>

        <Section n="1" title="Tus datos">
          {!user && <p className="text-sm text-mute">¿Ya tienes cuenta? <Link href="/cuenta" className="font-semibold underline">Inicia sesión</Link> o continúa como invitado.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nombre completo" value={f.name} onChange={set('name')} required autoComplete="name" />
            <Input label="Correo" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
            <Input label="Celular" inputMode="tel" value={f.phone} onChange={set('phone')} required autoComplete="tel" minLength={7} />
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <label className="block">
                <span className="label-mono mb-1.5 block text-mute">Tipo</span>
                <select value={f.docType} onChange={set('docType')} className="field"><option>CC</option>{pay !== 'ADDI' && <><option>CE</option><option>NIT</option><option>PASAPORTE</option></>}</select>
              </label>
              <Input label={pay === 'ADDI' ? 'Documento (requerido)' : 'Documento (opcional)'} value={f.docNumber} onChange={set('docNumber')} required={pay === 'ADDI'} inputMode="numeric" />
            </div>
          </div>
          {settings?.whatsapp?.notify && (
            <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} className="h-5 w-5 accent-ink" />
              Quiero recibir el estado de mi pedido por WhatsApp en este celular
            </label>
          )}
        </Section>

        <Section n="2" title="Entrega">
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice active={method === 'DELIVERY'} onClick={() => setMethod('DELIVERY')} icon={Truck} title="Domicilio" desc="Lo llevamos a tu puerta" />
            {settings?.store.pickupEnabled && <Choice active={method === 'PICKUP'} onClick={() => setMethod('PICKUP')} icon={Store} title="Recoger en tienda" desc={settings.store.pickupAddress} />}
          </div>
          {method === 'DELIVERY' && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {!!addresses?.length && (
                <label className="block sm:col-span-2">
                  <span className="label-mono mb-1.5 block text-mute">Mis direcciones</span>
                  <select className="field" onChange={(e) => { const a = addresses.find((x) => x.id === e.target.value); if (a) setAddr({ department: a.department, city: a.city, address: a.line1, notes: a.notes ?? '' }); }}>
                    <option value="">Elegir una guardada…</option>
                    {addresses.map((a) => <option key={a.id} value={a.id}>{a.label} — {a.line1}, {a.city}</option>)}
                  </select>
                </label>
              )}
              <label className="block">
                <span className="label-mono mb-1.5 block text-mute">Departamento</span>
                <select required value={addr.department} onChange={(e) => setAddr({ ...addr, department: e.target.value })} className="field">
                  <option value="">Selecciona…</option>
                  {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="label-mono mb-1.5 block text-mute">Ciudad / municipio</span>
                <input required list="ciudades" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} className="field" autoComplete="address-level2" />
                <datalist id="ciudades">{cities.map((c) => <option key={c} value={c} />)}</datalist>
              </label>
              <Input label="Dirección" className="sm:col-span-2" value={addr.address} onChange={(e) => setAddr({ ...addr, address: e.target.value })} required autoComplete="street-address" placeholder="Calle 00 # 00-00, apto, barrio" />
              <Input label="Indicaciones (opcional)" className="sm:col-span-2" value={addr.notes} onChange={(e) => setAddr({ ...addr, notes: e.target.value })} maxLength={300} />
              {quote?.shippingError && <p className="text-sm font-semibold text-flare sm:col-span-2">{quote.shippingError}</p>}
            </div>
          )}
        </Section>

        <Section n="3" title="Pago">
          <div className="grid gap-3">
            {options.map((o) => <Choice key={o.id} active={pay === o.id} onClick={() => setPay(o.id)} icon={o.icon} title={o.title} desc={o.desc} />)}
            {!options.length && <p className="text-sm text-mute">Cargando medios de pago…</p>}
          </div>
          {pay === 'WOMPI' && <p className="mt-3 text-xs text-mute">Serás redirigido a Wompi para completar el pago de forma segura.</p>}
          {pay === 'ADDI' && <p className="mt-3 text-xs text-mute">Serás redirigido a Addi para solicitar tu crédito. Tu pedido se confirma cuando Addi lo apruebe.</p>}
          {pay === 'TRANSFER' && <p className="mt-3 text-xs text-mute">{settings?.payments.transferInstructions}</p>}
        </Section>
      </div>

      <aside className="h-fit space-y-5 rounded-3xl bg-white/70 p-6 lg:sticky lg:top-24">
        <h2 className="font-display text-3xl uppercase">Tu pedido</h2>
        <ul className="max-h-72 space-y-4 overflow-y-auto pr-1">
          {items.map((it) => {
            const line = quote?.lines.find((l) => l.variantId === it.variantId);
            return (
              <li key={it.variantId} className="flex gap-3">
                <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-smoke">
                  {it.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ProductArt name={it.name} colors={it.colorHex ? [it.colorHex] : []} />
                  )}
                  <span className="absolute -right-0 -top-0 grid h-5 min-w-5 place-items-center rounded-bl-lg bg-ink px-1 font-mono text-[10px] text-paper">{it.qty}</span>
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-semibold">{it.name}</p>
                  <p className="label-mono text-mute">{[it.size, it.color].filter(Boolean).join(' · ')}</p>
                </div>
                <p className="font-mono text-sm font-bold">{money((line?.unitPrice ?? it.price) * it.qty)}</p>
              </li>
            );
          })}
        </ul>
        <CouponBox error={quote?.couponError} applied={quote?.coupon?.code} />
        <dl className="space-y-2 border-t border-ink/10 pt-4 text-sm">
          <Row label="Subtotal" value={money(quote?.subtotal ?? 0)} />
          {!!quote?.discount && <Row label="Descuento" value={`−${money(quote.discount)}`} tone="text-emerald-700" />}
          <Row label={method === 'PICKUP' ? 'Retiro' : 'Domicilio'} value={method === 'PICKUP' || quote?.freeShipping ? 'Gratis' : addr.department && addr.city ? money(quote?.shipping ?? 0) : 'Elige tu ciudad'} />
          {quote?.eta && <p className="label-mono text-mute">Entrega estimada: {quote.eta}</p>}
          <div className="flex justify-between border-t border-ink/10 pt-3 text-lg">
            <dt className="font-bold">Total</dt>
            <dd className="font-mono font-bold">{loading ? '…' : money(total)}</dd>
          </div>
        </dl>
        {quote?.issues.map((m) => <p key={m} className="rounded-xl bg-flare/10 p-3 text-sm font-semibold text-flare">{m}</p>)}
        {error && <p role="alert" className="rounded-xl bg-flare/10 p-3 text-sm font-semibold text-flare">{error}</p>}
        <button disabled={busy || loading || !pay || !!quote?.issues.length || (method === 'DELIVERY' && !quote?.shippingAvailable)} className="btn-lime w-full !py-4">
          {busy ? <Spinner /> : pay === 'COD' || pay === 'TRANSFER' ? 'Confirmar pedido' : 'Pagar ahora'}
        </button>
        <p className="text-center text-[11px] text-mute">Al continuar aceptas los términos de compra y la política de tratamiento de datos.</p>
      </aside>
    </form>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-5 flex items-center gap-3 font-display text-3xl uppercase"><span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-mono text-sm text-lime">{n}</span>{title}</h2>
      {children}
    </section>
  );
}

function Input({ label, className = '', ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block ${className}`}>
      <span className="label-mono mb-1.5 block text-mute">{label}</span>
      <input {...props} className="field" />
    </label>
  );
}

function Choice({ active, onClick, icon: Icon, title, desc }: { active: boolean; onClick: () => void; icon: typeof Truck; title: string; desc: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${active ? 'border-ink bg-lime/50' : 'border-ink/15 bg-white/50 hover:border-ink/50'}`}>
      <Icon size={24} strokeWidth={1.6} className="shrink-0" />
      <span><span className="block font-semibold">{title}</span><span className="text-sm text-mute">{desc}</span></span>
    </button>
  );
}

function Row({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return <div className={`flex justify-between ${tone}`}><dt>{label}</dt><dd className="font-mono font-bold">{value}</dd></div>;
}
