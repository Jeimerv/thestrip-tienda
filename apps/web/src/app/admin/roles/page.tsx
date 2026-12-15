'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { Badge, Card, Modal, PageHeader, TextField, toast, toastError } from '@/components/admin/kit';
import { api, fetcher } from '@/lib/api';

interface Role { id: string; name: string; description: string | null; permissions: string[]; isSystem: boolean; userCount: number }
interface Perm { key: string; label: string; group: string }

export default function RolesPage() {
  const { data: roles, mutate } = useSWR<Role[]>('/admin/roles', fetcher);
  const { data: perms } = useSWR<Perm[]>('/admin/permissions', fetcher);
  const [edit, setEdit] = useState<Partial<Role> | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = [...new Set((perms ?? []).map((p) => p.group))];
  const toggle = (k: string) => setEdit((e) => ({ ...e!, permissions: e!.permissions?.includes(k) ? e!.permissions.filter((x) => x !== k) : [...(e!.permissions ?? []), k] }));

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      const body = { name: edit.name, description: edit.description || null, permissions: edit.permissions ?? [] };
      if (edit.id) await api(`/admin/roles/${edit.id}`, { method: 'PUT', body });
      else await api('/admin/roles', { body });
      toast('Rol guardado');
      setEdit(null);
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: Role) {
    if (!confirm(`¿Eliminar el rol "${r.name}"?`)) return;
    try {
      await api(`/admin/roles/${r.id}`, { method: 'DELETE' });
      toast('Rol eliminado');
      mutate();
    } catch (e) {
      toastError(e);
    }
  }

  const locked = edit?.name === 'Administrador';

  return (
    <>
      <PageHeader title="Roles y permisos" subtitle="Cada rol agrupa permisos. Asigna roles a los usuarios para decidir quién ve y modifica cada parte del panel." actions={<button onClick={() => setEdit({ name: '', description: '', permissions: [] })} className="btn-ink btn-sm"><Plus size={14} /> Nuevo rol</button>} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles?.map((r) => (
          <Card key={r.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-3xl uppercase leading-none">{r.name}</h3>
                <p className="mt-2 text-sm text-mute">{r.description}</p>
              </div>
              {r.isSystem && <Lock size={16} className="mt-1 text-mute" aria-label="Rol del sistema" />}
            </div>
            <p className="label-mono mt-4 text-mute">{r.permissions.includes('*') ? 'Acceso total' : `${r.permissions.length} permisos`} · {r.userCount} usuarios</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {r.permissions.slice(0, 6).map((p) => <Badge key={p}>{p === '*' ? 'Todo' : p.split('.')[0]}</Badge>)}
              {r.permissions.length > 6 && <Badge>+{r.permissions.length - 6}</Badge>}
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setEdit(r)} className="btn-ghost btn-sm">{r.name === 'Administrador' ? 'Ver' : 'Editar'}</button>
              {!r.isSystem && <button onClick={() => remove(r)} aria-label="Eliminar" className="btn-ghost btn-sm !border-flare text-flare hover:!bg-flare hover:text-white"><Trash2 size={14} /></button>}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar rol' : 'Nuevo rol'} wide footer={<><button onClick={() => setEdit(null)} className="btn-ghost btn-sm">Cerrar</button>{!locked && <button onClick={save} disabled={busy} className="btn-ink btn-sm">{busy ? 'Guardando…' : 'Guardar'}</button>}</>}>
        {edit && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nombre del rol" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} required disabled={!!edit.isSystem} />
              <TextField label="Descripción" value={edit.description} onChange={(v) => setEdit({ ...edit, description: v })} disabled={locked} />
            </div>
            {locked ? (
              <p className="rounded-xl bg-lime/40 p-4 text-sm font-semibold">El rol Administrador siempre tiene acceso total y no se puede modificar.</p>
            ) : (
              <div className="space-y-5">
                {groups.map((g) => (
                  <fieldset key={g}>
                    <legend className="label-mono mb-2 text-mute">{g}</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {perms?.filter((p) => p.group === g).map((p) => (
                        <label key={p.key} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${edit.permissions?.includes(p.key) ? 'border-ink bg-lime/50' : 'border-ink/15 bg-white/60 hover:border-ink/50'}`}>
                          <input type="checkbox" checked={!!edit.permissions?.includes(p.key)} onChange={() => toggle(p.key)} className="h-4 w-4 accent-ink" />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
