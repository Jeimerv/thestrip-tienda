'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Plus } from 'lucide-react';
import { Badge, DataTable, Modal, PageHeader, Pagination, SelectField, TextField, toast, toastError } from '@/components/admin/kit';
import { api, fetcher, useSession } from '@/lib/api';
import { dateShort } from '@/lib/format';

interface Row { id: string; name: string; email: string; phone: string | null; active: boolean; createdAt: string; roleId: string | null; role: { name: string } | null; _count: { orders: number } }

export default function UsersPage() {
  const { user: me } = useSession();
  const [q, setQ] = useState('');
  const [staff, setStaff] = useState(false);
  const [page, setPage] = useState(1);
  const { data, mutate } = useSWR<{ items: Row[]; pages: number; total: number }>(`/admin/users?page=${page}${q ? `&q=${encodeURIComponent(q)}` : ''}${staff ? '&staff=1' : ''}`, fetcher, { keepPreviousData: true });
  const { data: roles } = useSWR<{ id: string; name: string }[]>('/admin/roles', fetcher);
  const [edit, setEdit] = useState<Row | null>(null);
  const [roleId, setRoleId] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', roleId: '' });
  const [busy, setBusy] = useState(false);

  async function patch(id: string, body: object, ok = 'Usuario actualizado') {
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      toast(ok);
      mutate();
      setEdit(null);
    } catch (e) {
      toastError(e);
    }
  }

  async function create() {
    setBusy(true);
    try {
      await api('/admin/users', { body: { ...form, roleId: form.roleId || null } });
      toast('Usuario creado');
      setCreating(false);
      setForm({ name: '', email: '', password: '', roleId: '' });
      mutate();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  const roleOptions = (roles ?? []).map((r) => ({ value: r.id, label: r.name }));

  return (
    <>
      <PageHeader title="Usuarios" subtitle="Clientes y equipo. Asigna un rol para dar acceso al panel; sin rol, la persona es un cliente normal." actions={<button onClick={() => setCreating(true)} className="btn-ink btn-sm"><Plus size={14} /> Nuevo usuario</button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar nombre o correo…" aria-label="Buscar" className="field max-w-xs !rounded-full" />
        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold"><input type="checkbox" checked={staff} onChange={(e) => { setStaff(e.target.checked); setPage(1); }} className="h-4 w-4 accent-ink" /> Solo equipo</label>
      </div>
      <DataTable
        rows={data?.items}
        onRowClick={(r) => { setEdit(r); setRoleId(r.roleId ?? ''); }}
        columns={[
          { key: 'name', label: 'Usuario', render: (r) => <span><b>{r.name}</b>{r.id === me?.id && <span className="ml-2 text-xs text-mute">(tú)</span>}<br /><span className="text-xs text-mute">{r.email}</span></span> },
          { key: 'role', label: 'Rol', render: (r) => (r.role ? <Badge tone="bg-ink text-lime">{r.role.name}</Badge> : <span className="text-xs text-mute">Cliente</span>) },
          { key: 'orders', label: 'Pedidos', render: (r) => r._count.orders },
          { key: 'createdAt', label: 'Registro', render: (r) => dateShort(r.createdAt) },
          { key: 'active', label: 'Estado', render: (r) => <Badge tone={r.active ? 'bg-lime' : 'bg-flare text-white'}>{r.active ? 'Activo' : 'Bloqueado'}</Badge> },
        ]}
      />
      <Pagination page={page} pages={data?.pages ?? 1} onChange={setPage} />

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Editar usuario">
        {edit && (
          <div className="space-y-4">
            <p className="text-sm"><b>{edit.name}</b><br />{edit.email}</p>
            <SelectField label="Rol (acceso al panel)" value={roleId} onChange={setRoleId} options={roleOptions} placeholder="Sin rol (cliente)" />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => patch(edit.id, { roleId: roleId || null })} disabled={edit.id === me?.id} className="btn-ink btn-sm">Guardar rol</button>
              <button onClick={() => patch(edit.id, { active: !edit.active }, edit.active ? 'Usuario bloqueado' : 'Usuario reactivado')} disabled={edit.id === me?.id} className="btn-ghost btn-sm">{edit.active ? 'Bloquear acceso' : 'Reactivar'}</button>
              <button onClick={() => { const p = prompt('Nueva contraseña (mínimo 8 caracteres):'); if (p) patch(edit.id, { password: p }, 'Contraseña actualizada'); }} className="btn-ghost btn-sm">Restablecer contraseña</button>
            </div>
            {edit.id === me?.id && <p className="text-xs text-mute">No puedes cambiar tu propio rol ni bloquearte.</p>}
          </div>
        )}
      </Modal>

      <Modal open={creating} onClose={() => setCreating(false)} title="Nuevo usuario" footer={<><button onClick={() => setCreating(false)} className="btn-ghost btn-sm">Cancelar</button><button onClick={create} disabled={busy} className="btn-ink btn-sm">{busy ? 'Creando…' : 'Crear'}</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nombre" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <TextField label="Correo" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} required />
          <TextField label="Contraseña inicial" type="password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} hint="Mínimo 8" required />
          <SelectField label="Rol" value={form.roleId} onChange={(v) => setForm({ ...form, roleId: v })} options={roleOptions} placeholder="Sin rol (cliente)" />
        </div>
      </Modal>
    </>
  );
}
