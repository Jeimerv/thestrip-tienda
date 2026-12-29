'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { ArrowLeft, Plus, Trash2, Wand2 } from 'lucide-react';
import { Card, ImagesField, NumberField, PageHeader, SelectField, TagsField, TextArea, TextField, Toggle, toast, toastError } from '@/components/admin/kit';
import { Spinner } from '@/components/ui';
import { marginPct } from '@/lib/finance';
import { money } from '@/lib/format';
import { api, can, fetcher, useSession } from '@/lib/api';

interface VariantForm {
  id?: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  price: number | null;
  stock: number;
  lowStockAt: number;
  active: boolean;
}
interface Form {
  name: string;
  slug: string;
  description: string;
  brand: string;
  categoryId: string;
  price: number;
  comparePrice: number | null;
  cost: number | null;
  tags: string[];
  attrs: { key: string; value: string }[];
  active: boolean;
  featured: boolean;
  collectionIds: string[];
  images: { url: string; alt?: string | null }[];
  variants: VariantForm[];
}

const EMPTY: Form = { name: '', slug: '', description: '', brand: '', categoryId: '', price: 0, comparePrice: null, cost: null, tags: [], attrs: [], active: true, featured: false, collectionIds: [], images: [], variants: [] };

const COLOR_HEX: Record<string, string> = {
  negro: '#0b0b0c', blanco: '#f4f1ea', gris: '#8d8f93', rojo: '#d62828', azul: '#2f4bff', verde: '#2e7d32', amarillo: '#f4d03f', beige: '#d9c7a7', arena: '#c9b79c',
  cafe: '#6f4e37', café: '#6f4e37', rosado: '#f4a6c0', rosa: '#f4a6c0', morado: '#6a3fb0', naranja: '#f28c28', oliva: '#5b6046', 'índigo': '#26324f', indigo: '#26324f', lima: '#d7ff3a', crema: '#efe6d2', vino: '#6d1a36',
};

export default function ProductFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = id === 'nuevo';
  const router = useRouter();
  const seesCost = can(useSession().user, 'finance.manage');
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [sizes, setSizes] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);

  const { data: product, isLoading } = useSWR<any>(isNew ? null : `/admin/products/${id}`, fetcher, { revalidateOnFocus: false });
  const { data: categories } = useSWR<{ id: string; name: string }[]>('/admin/categories', fetcher);
  const { data: collections } = useSWR<{ id: string; name: string }[]>('/admin/collections', fetcher);
  const { data: filters } = useSWR<{ key: string; name: string; options: string[] }[]>('/admin/filters', fetcher);

  useEffect(() => {
    if (!product) return;
    setF({
      name: product.name,
      slug: product.slug,
      description: product.description ?? '',
      brand: product.brand ?? '',
      categoryId: product.categoryId ?? '',
      price: product.price,
      comparePrice: product.comparePrice,
      cost: product.cost ?? null,
      tags: product.tags ?? [],
      attrs: Object.entries((product.attributes ?? {}) as Record<string, string>).map(([key, value]) => ({ key, value })),
      active: product.active,
      featured: product.featured,
      collectionIds: product.collections.map((c: any) => c.id),
      images: product.images.map((i: any) => ({ url: i.url, alt: i.alt })),
      variants: product.variants.map((v: any) => ({ id: v.id, sku: v.sku, size: v.size ?? '', color: v.color ?? '', colorHex: v.colorHex ?? '', price: v.price, stock: v.stock, lowStockAt: v.lowStockAt, active: v.active })),
    });
  }, [product]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const setVariant = (i: number, patch: Partial<VariantForm>) => setF((p) => ({ ...p, variants: p.variants.map((v, k) => (k === i ? { ...v, ...patch } : v)) }));

  function generate() {
    const sizeList = sizes.length ? sizes : [''];
    const colorList = colors.length ? colors : [''];
    const next = [...f.variants];
    for (const c of colorList) {
      const [name, hexRaw] = c.split(':').map((s) => s.trim());
      const hex = hexRaw || COLOR_HEX[(name ?? '').toLowerCase()] || '';
      for (const s of sizeList) {
        if (next.some((v) => v.size === s && v.color === (name ?? ''))) continue;
        next.push({ sku: '', size: s, color: name ?? '', colorHex: hex, price: null, stock: 0, lowStockAt: 3, active: true });
      }
    }
    set('variants', next);
    setSizes([]);
    setColors([]);
    toast(`${next.length - f.variants.length} variantes agregadas. Define el stock inicial en cada una.`);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.variants.length) return toast('Agrega al menos una variante (talla/color)', 'error');
    setBusy(true);
    try {
      const payload = {
        name: f.name,
        slug: f.slug || undefined,
        description: f.description,
        brand: f.brand || null,
        categoryId: f.categoryId || null,
        price: f.price,
        comparePrice: f.comparePrice,
        cost: seesCost ? f.cost : undefined,
        tags: f.tags,
        attributes: Object.fromEntries(f.attrs.filter((a) => a.key.trim() && a.value.trim()).map((a) => [a.key.trim(), a.value.trim()])),
        active: f.active,
        featured: f.featured,
        collectionIds: f.collectionIds,
        images: f.images,
        variants: f.variants.map((v) => ({ id: v.id, sku: v.sku || undefined, size: v.size || null, color: v.color || null, colorHex: v.colorHex || null, price: v.price, stock: v.stock, lowStockAt: v.lowStockAt, active: v.active })),
      };
      if (isNew) {
        const r = await api<{ id: string }>('/admin/products', { body: payload });
        toast('Producto creado');
        router.replace(`/admin/products/${r.id}`);
      } else {
        await api(`/admin/products/${id}`, { method: 'PUT', body: payload });
        toast('Producto guardado');
      }
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('¿Eliminar este producto definitivamente? Los pedidos anteriores conservan su detalle.')) return;
    try {
      await api(`/admin/products/${id}`, { method: 'DELETE' });
      toast('Producto eliminado');
      router.replace('/admin/products');
    } catch (e) {
      toastError(e);
    }
  }

  if (!isNew && isLoading) return <div className="grid place-items-center py-32"><Spinner className="h-8 w-8" /></div>;

  return (
    <form onSubmit={save}>
      <Link href="/admin/products" className="label-mono mb-4 inline-flex items-center gap-1.5 text-mute hover:text-ink"><ArrowLeft size={14} /> Productos</Link>
      <PageHeader
        title={isNew ? 'Nuevo producto' : f.name || 'Producto'}
        actions={
          <>
            {!isNew && <a href={`/producto/${f.slug}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">Ver en tienda</a>}
            {!isNew && <button type="button" onClick={remove} className="btn-ghost btn-sm !border-flare text-flare hover:!bg-flare hover:text-white"><Trash2 size={14} /> Eliminar</button>}
            <button disabled={busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Guardar'}</button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card title="Información">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nombre" value={f.name} onChange={(v) => set('name', v)} required className="sm:col-span-2" />
              <TextArea label="Descripción" value={f.description} onChange={(v) => set('description', v)} rows={5} className="sm:col-span-2" />
              <TextField label="Marca (opcional)" value={f.brand} onChange={(v) => set('brand', v)} />
              <TextField label="URL (opcional)" hint="Se genera sola" value={f.slug} onChange={(v) => set('slug', v)} />
            </div>
          </Card>

          <Card title="Imágenes">
            <ImagesField value={f.images} onChange={(v) => set('images', v)} />
            <p className="mt-3 text-xs text-mute">La primera es la principal. Sin imágenes, la tienda muestra arte generado con los colores del producto.</p>
          </Card>

          <Card title="Precio">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField label="Precio (COP)" value={f.price} onChange={(v) => set('price', v ?? 0)} required />
              <NumberField label="Precio anterior (tachado)" hint="Opcional, para mostrar oferta" value={f.comparePrice} nullable onChange={(v) => set('comparePrice', v)} />
              {seesCost && <NumberField label="Costo por unidad" hint="Privado, el cliente no lo ve" value={f.cost} nullable min={0} onChange={(v) => set('cost', v)} />}
              {seesCost && f.cost != null && f.price > 0 && (
                <p className="self-end rounded-xl bg-lime/40 px-4 py-3 text-sm">
                  Ganas <b className="font-mono">{money(f.price - f.cost)}</b> por unidad ({marginPct(f.price, f.cost)}%)
                </p>
              )}
            </div>
            <p className="mt-3 text-xs text-mute">Las promociones automáticas y cupones se aplican sobre este precio. Cada variante puede tener su propio precio.</p>
          </Card>

          <Card title="Variantes e inventario">
            <div className="mb-5 rounded-2xl border border-dashed border-ink/25 bg-lime/20 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Wand2 size={15} /> Generar combinaciones</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TagsField label="Tallas" value={sizes} onChange={setSizes} suggestions={['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única', '28', '30', '32', '34', '36', '38', '40', '42']} />
                <TagsField label="Colores" hint="Nombre o Nombre:#hex" value={colors} onChange={setColors} suggestions={Object.keys(COLOR_HEX).map((c) => c[0].toUpperCase() + c.slice(1))} />
              </div>
              <button type="button" onClick={generate} disabled={!sizes.length && !colors.length} className="btn-ink btn-sm mt-3">Crear variantes</button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="label-mono text-left text-mute"><th className="pb-2">Talla</th><th className="pb-2">Color</th><th className="pb-2">Hex</th><th className="pb-2">SKU</th><th className="pb-2">Precio propio</th><th className="pb-2">Stock</th><th className="pb-2">Alerta</th><th className="pb-2">Activa</th><th /></tr></thead>
                <tbody>
                  {f.variants.map((v, i) => (
                    <tr key={v.id ?? `n${i}`} className="border-t border-ink/10">
                      <td className="py-2 pr-2"><input aria-label="Talla" value={v.size} onChange={(e) => setVariant(i, { size: e.target.value })} className="field !w-20 !px-2 !py-1.5" /></td>
                      <td className="py-2 pr-2"><input aria-label="Color" value={v.color} onChange={(e) => setVariant(i, { color: e.target.value })} className="field !w-28 !px-2 !py-1.5" /></td>
                      <td className="py-2 pr-2"><input aria-label="Color hexadecimal" type="color" value={v.colorHex || '#cccccc'} onChange={(e) => setVariant(i, { colorHex: e.target.value })} className="h-9 w-12 cursor-pointer rounded-lg border border-ink/20 bg-transparent" /></td>
                      <td className="py-2 pr-2"><input aria-label="SKU" value={v.sku} placeholder="Automático" onChange={(e) => setVariant(i, { sku: e.target.value })} className="field !w-36 !px-2 !py-1.5 font-mono text-xs" /></td>
                      <td className="py-2 pr-2"><input aria-label="Precio propio" type="number" value={v.price ?? ''} placeholder="—" onChange={(e) => setVariant(i, { price: e.target.value === '' ? null : Number(e.target.value) })} className="field !w-28 !px-2 !py-1.5 font-mono" /></td>
                      <td className="py-2 pr-2">
                        {v.id ? <span className="font-mono font-bold" title="Cambia el stock desde Inventario">{v.stock}</span> : <input aria-label="Stock inicial" type="number" min={0} value={v.stock} onChange={(e) => setVariant(i, { stock: Math.max(0, Number(e.target.value)) })} className="field !w-20 !px-2 !py-1.5 font-mono" />}
                      </td>
                      <td className="py-2 pr-2"><input aria-label="Alerta de stock bajo" type="number" min={0} value={v.lowStockAt} onChange={(e) => setVariant(i, { lowStockAt: Number(e.target.value) })} className="field !w-16 !px-2 !py-1.5 font-mono" /></td>
                      <td className="py-2 pr-2"><input aria-label="Activa" type="checkbox" checked={v.active} onChange={(e) => setVariant(i, { active: e.target.checked })} className="h-4 w-4 accent-ink" /></td>
                      <td className="py-2"><button type="button" aria-label="Quitar variante" onClick={() => set('variants', f.variants.filter((_, k) => k !== i))} className="p-1.5 text-flare hover:bg-flare/10"><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={() => set('variants', [...f.variants, { sku: '', size: '', color: '', colorHex: '', price: null, stock: 0, lowStockAt: 3, active: true }])} className="btn-ghost btn-sm mt-3"><Plus size={14} /> Variante manual</button>
            {!isNew && <p className="mt-3 text-xs text-mute">El stock de variantes existentes se ajusta en <Link href="/admin/inventory" className="font-semibold underline">Inventario</Link> para dejar historial. Si quitas una variante que ya se vendió, se desactiva.</p>}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Publicación">
            <div className="space-y-3">
              <Toggle label="Visible en la tienda" checked={f.active} onChange={(v) => set('active', v)} />
              <Toggle label="Destacado" hint="Aparece en la portada" checked={f.featured} onChange={(v) => set('featured', v)} />
            </div>
          </Card>
          <Card title="Organización">
            <div className="space-y-4">
              <SelectField label="Categoría" value={f.categoryId} onChange={(v) => set('categoryId', v)} options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))} placeholder="Sin categoría" />
              <TagsField label="Etiquetas" hint="Alimentan colecciones automáticas" value={f.tags} onChange={(v) => set('tags', v)} suggestions={['nuevo', 'outlet', 'basico', 'invierno']} />
              <div>
                <span className="label-mono mb-1.5 block text-mute">Colecciones</span>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-ink/15 bg-white/60 p-2">
                  {collections?.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-lime/40">
                      <input type="checkbox" checked={f.collectionIds.includes(c.id)} onChange={(e) => set('collectionIds', e.target.checked ? [...f.collectionIds, c.id] : f.collectionIds.filter((x) => x !== c.id))} className="h-4 w-4 accent-ink" />
                      {c.name}
                    </label>
                  ))}
                  {collections && !collections.length && <p className="p-2 text-xs text-mute">Aún no hay colecciones.</p>}
                </div>
              </div>
            </div>
          </Card>
          <Card title="Atributos (filtros)">
            <div className="space-y-2">
              {f.attrs.map((a, i) => (
                <div key={i} className="flex gap-2">
                  <input aria-label="Atributo" list="attr-keys" value={a.key} onChange={(e) => set('attrs', f.attrs.map((x, k) => (k === i ? { ...x, key: e.target.value } : x)))} placeholder="Material" className="field !px-3 !py-2" />
                  <input aria-label="Valor" list={`attr-vals-${i}`} value={a.value} onChange={(e) => set('attrs', f.attrs.map((x, k) => (k === i ? { ...x, value: e.target.value } : x)))} placeholder="Algodón" className="field !px-3 !py-2" />
                  <datalist id={`attr-vals-${i}`}>{filters?.find((g) => g.key === a.key)?.options.map((o) => <option key={o} value={o} />)}</datalist>
                  <button type="button" aria-label="Quitar atributo" onClick={() => set('attrs', f.attrs.filter((_, k) => k !== i))} className="p-2 text-flare"><Trash2 size={14} /></button>
                </div>
              ))}
              <datalist id="attr-keys">{filters?.map((g) => <option key={g.key} value={g.key} />)}</datalist>
              <button type="button" onClick={() => set('attrs', [...f.attrs, { key: '', value: '' }])} className="btn-ghost btn-sm"><Plus size={14} /> Atributo</button>
              <p className="text-xs text-mute">Crea los filtros en <Link href="/admin/filters" className="font-semibold underline">Filtros</Link> y aquí asigna el valor de cada producto.</p>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
