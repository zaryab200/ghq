import { useState } from 'react';
import toast from 'react-hot-toast';
import { Search, UserPlus, Ban, CheckCircle2, Trash2, Users } from 'lucide-react';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, ConfirmDialog, Modal, Field, Spinner } from '../../components/ui';
import { dateOnly } from '../../lib/format';

function CreateUser({ open, onClose, onDone }) {
  const [f, setF] = useState({ full_name: '', email: '', phone: '', password: '', role: 'driver', company_name: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await api.post('/admin/users', f); toast.success('User created'); onDone(); onClose(); setF({ full_name: '', email: '', phone: '', password: '', role: 'driver', company_name: '' }); }
    catch (err) { setErrors(fieldErrors(err)); toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Create user">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Role"><select className="input" value={f.role} onChange={set('role')}><option value="driver">Driver</option><option value="operator">Operator (pre-approved)</option><option value="admin">Administrator</option></select></Field>
        <Field label="Full name" error={errors.full_name}><input className="input" value={f.full_name} onChange={set('full_name')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail" error={errors.email}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Phone" error={errors.phone}><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        </div>
        {f.role === 'operator' && <Field label="Company name" error={errors.company_name}><input className="input" value={f.company_name} onChange={set('company_name')} /></Field>}
        <Field label="Temporary password" error={errors.password} hint="8+ characters with letters and numbers"><input className="input" type="text" value={f.password} onChange={set('password')} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Create user</button></div>
      </form>
    </Modal>
  );
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const { data, loading, error, reload } = useApi('/admin/users', { params: { ...(role && { role }), ...(status && { status }), ...(dq && { q: dq }) } });
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [create, setCreate] = useState(false);

  const act = async () => {
    setBusy(true);
    try {
      if (confirm.type === 'delete') await api.delete(`/admin/users/${confirm.u.id}`);
      else await api.patch(`/admin/users/${confirm.u.id}`, { status: confirm.type === 'suspend' ? 'suspended' : 'active' });
      toast.success('User updated'); setConfirm(null); reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="User management" subtitle="Manage registered drivers, operators and administrators"
        actions={<button className="btn-primary" onClick={() => setCreate(true)}><UserPlus className="h-4 w-4" /> Create user</button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !w-64 pl-9" placeholder="Name, e-mail or company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input !w-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="">All roles</option><option value="driver">Drivers</option><option value="operator">Operators</option><option value="admin">Admins</option></select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
      </div>
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.users.length === 0 ? <EmptyState icon={Users} title="No users found" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Activity</th><th>Joined</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{data.users.map((u) => (
              <tr key={u.id}>
                <td><p className="font-medium">{u.full_name}{u.id === me.id && <span className="ml-1 text-xs text-volt-700">(you)</span>}</p><p className="text-xs text-slate-500">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p>
                  {u.company_name && <p className="text-xs text-slate-500">{u.company_name}</p>}</td>
                <td><div className="flex flex-wrap gap-1"><StatusBadge status={u.role} />{u.operator_status && <StatusBadge status={u.operator_status} />}</div></td>
                <td><StatusBadge status={u.status} /></td>
                <td className="text-xs text-slate-600">{u.role === 'operator' ? `${u.station_count} stations` : `${u.reservation_count} reservations`}<p className="text-slate-400">{u.last_login_at ? `Last login ${dateOnly(u.last_login_at)}` : 'Never logged in'}</p></td>
                <td className="whitespace-nowrap text-xs">{dateOnly(u.created_at)}</td>
                <td className="text-right">{u.id !== me.id && (
                  <div className="flex justify-end gap-1">
                    {u.status === 'active'
                      ? <button className="btn-ghost btn-sm text-amber-700" onClick={() => setConfirm({ u, type: 'suspend' })}><Ban className="h-3.5 w-3.5" /> Suspend</button>
                      : <button className="btn-ghost btn-sm text-volt-700" onClick={() => setConfirm({ u, type: 'activate' })}><CheckCircle2 className="h-3.5 w-3.5" /> Activate</button>}
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => setConfirm({ u, type: 'delete' })} aria-label="Delete user"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={act} busy={busy} danger={confirm?.type !== 'activate'}
        confirmLabel={confirm?.type === 'delete' ? 'Delete user' : confirm?.type === 'suspend' ? 'Suspend' : 'Activate'}
        title={confirm?.type === 'delete' ? 'Delete user permanently?' : confirm?.type === 'suspend' ? 'Suspend this account?' : 'Re-activate this account?'}
        message={confirm ? `${confirm.u.full_name} (${confirm.u.email})${confirm.type === 'delete' ? ' and all their data (reservations, reviews, stations) will be deleted.' : confirm.type === 'suspend' ? ' will be signed out and unable to log in.' : ' will be able to sign in again.'}` : ''} />
      <CreateUser open={create} onClose={() => setCreate(false)} onDone={reload} />
    </div>
  );
}
