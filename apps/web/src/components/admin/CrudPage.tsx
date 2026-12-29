'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { Column, DataTable, ImageField, Modal, NumberField, PageHeader, ProductPicker, SelectField, TagsField, TextArea, TextField, Toggle, toDateInput, toast, toastError, Label } from './kit';

type Opt = { value: string; label: string };

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'toggle' | 'tags' | 'image' | 'datetime' | 'date' | 'products';
  options?: Opt[] | { from: string; value?: string; label?: string };
  placeholder?: string;
  hint?: string;
  required?: boolean;
  nullable?: boolean;
  span?: 2;
  show?: (v: any) => boolean;
  upper?: boolean;
}

interface Props<T> {
  title: string;
  subtitle?: string;
  /** Contenido entre el encabezado y la tabla (ayudas, avisos) */
  intro?: React.ReactNode;
  endpoint: string;
  noun: string;
  columns: Column<T>[];
  fields: FieldDef[];
  defaults: Record<string, any>;
  /** Transforma la fila al editar (p. ej. fechas) */
  fromRow?: (row: any) => Record<string, any>;
  /** Ajusta el payload antes de enviarlo */
  toPayload?: (values: Record<string, any>) => Record<string, any>;
  rowActions?: (row: T, reload: () => void) => React.ReactNode;
  wide?: boolean;
}

function RemoteSelect({ def, value, onChange }: { def: FieldDef; value: any; onChange: (v: string) => void }) {
  const from = (def.options as { from: string; value?: string; label?: string }).from;
  const { data } = useSWR<any[]>(from, fetcher);
  const opts = (data ?? []).map((r) => ({ value: r[(def.options as any).value ?? 'id'], label: r[(def.options as any).label ?? 'name'] }));
  return <SelectField label={def.label} hint={def.hint} value={value} onChange={onChange} options={opts} placeholder="Selecciona…" className={def.span === 2 ? 'sm:col-span-2' : ''} />;
}

export function CrudPage<T extends { id: string }>({ title, subtitle, intro, endpoint, noun, columns, fields, defaults, fromRow, toPayload, rowActions, wide }: Props<T>) {
  const { data, mutate } = useSWR<T[]>(endpoint, fetcher);
  const [editing, setEditing] = useState<Record<string, any> | null>(null);
  const [busy, setBusy] = useState(false);

  const openNew = () => setEditing({ ...defaults });
  const openEdit = (row: T) => setEditing(fromRow ? fromRow(row) : { ...(row as any) });

  async function save() {
    if (!editing) return;
    setBusy(true);
    try {
      let payload: Record<string, any> = {};
      for (const f of fields) {
        if (f.show && !f.show(editing)) continue;
        let v = editing[f.key];
        if (f.type === 'datetime') v = v ? new Date(v).toISOString() : null;
        if (f.type === 'date') v = v ? String(v).slice(0, 10) : null;
        if (f.upper && typeof v === 'string') v = v.toUpperCase();
        payload[f.key] = v;
      }
      if (toPayload) payload = toPayload(payload);
      if (editing.id) await api(`${endpoint}/${editing.id}`, { method: 'PUT', body: payload });
      else await api(endpoint, { body: payload });
      toast(`${noun} guardado`);
      setEditing(null);
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: T) {
    if (!confirm(`¿Eliminar este registro de ${noun.toLowerCase()}? Esta acción no se puede deshacer.`)) return;
    try {
      await api(`${endpoint}/${row.id}`, { method: 'DELETE' });
      toast('Eliminado');
      mutate();
    } catch (e) {
      toastError(e);
    }
  }

  const set = (k: string, v: any) => setEditing((p) => ({ ...p!, [k]: v }));

  const cols: Column<T>[] = [
    ...columns,
    {
      key: '_actions',
      label: '',
      className: 'w-px whitespace-nowrap text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {rowActions?.(row, () => mutate())}
          <button onClick={(e) => { e.stopPropagation(); openEdit(row); }} aria-label="Editar" className="rounded-full p-2 hover:bg-ink hover:text-paper"><Pencil size={15} /></button>
          <button onClick={(e) => { e.stopPropagation(); remove(row); }} aria-label="Eliminar" className="rounded-full p-2 text-flare hover:bg-flare hover:text-white"><Trash2 size={15} /></button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={<button onClick={openNew} className="btn-ink btn-sm"><Plus size={14} /> Nuevo</button>} />
      {intro}
      <DataTable rows={data} columns={cols} onRowClick={openEdit} />

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Editar ${noun.toLowerCase()}` : `Nuevo ${noun.toLowerCase()}`}
        wide={wide}
        footer={<><button onClick={() => setEditing(null)} className="btn-ghost btn-sm">Cancelar</button><button onClick={save} disabled={busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Guardar'}</button></>}
      >
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4 sm:grid-cols-2">
            {fields.filter((f) => !f.show || f.show(editing)).map((f) => {
              const span = f.span === 2 ? 'sm:col-span-2' : '';
              const v = editing[f.key];
              switch (f.type) {
                case 'text':
                  return <TextField key={f.key} label={f.label} hint={f.hint} className={span} value={v} onChange={(x) => set(f.key, f.upper ? x.toUpperCase() : x)} placeholder={f.placeholder} required={f.required} />;
                case 'textarea':
                  return <TextArea key={f.key} label={f.label} hint={f.hint} className={span} value={v} onChange={(x) => set(f.key, x)} />;
                case 'number':
                  return <NumberField key={f.key} label={f.label} hint={f.hint} className={span} value={v} onChange={(x) => set(f.key, x)} nullable={f.nullable} placeholder={f.placeholder} />;
                case 'datetime':
                  return <TextField key={f.key} label={f.label} hint={f.hint} className={span} type="datetime-local" value={v ? toDateInput(v) : ''} onChange={(x) => set(f.key, x || null)} />;
                case 'date':
                  return <TextField key={f.key} label={f.label} hint={f.hint} className={span} type="date" value={v ? String(v).slice(0, 10) : ''} onChange={(x) => set(f.key, x || null)} required={f.required} />;
                case 'toggle':
                  return <Toggle key={f.key} label={f.label} hint={f.hint} className={span} checked={!!v} onChange={(x) => set(f.key, x)} />;
                case 'tags':
                  return <TagsField key={f.key} label={f.label} hint={f.hint} className={span} value={v ?? []} onChange={(x) => set(f.key, x)} />;
                case 'image':
                  return <ImageField key={f.key} label={f.label} className={span} value={v} onChange={(x) => set(f.key, x)} />;
                case 'products':
                  return <div key={f.key} className={span}><Label hint={f.hint}>{f.label}</Label><ProductPicker value={v ?? []} onChange={(x) => set(f.key, x)} /></div>;
                case 'select':
                  if (f.options && !Array.isArray(f.options)) return <RemoteSelect key={f.key} def={f} value={v} onChange={(x) => set(f.key, x)} />;
                  return <SelectField key={f.key} label={f.label} hint={f.hint} className={span} value={v} onChange={(x) => set(f.key, x)} options={(f.options as Opt[]) ?? []} placeholder={f.nullable ? 'Ninguno' : undefined} />;
              }
            })}
          </form>
        )}
      </Modal>
    </>
  );
}
