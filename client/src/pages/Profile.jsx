import { useState } from 'react';
import toast from 'react-hot-toast';
import { Save, KeyRound, User, Building2 } from 'lucide-react';
import { api, errorMessage, fieldErrors } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Field, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { dateOnly } from '../lib/format';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user.full_name || '', phone: user.phone || '', vehicle_model: user.vehicle_model || '',
    company_name: user.company_name || '', business_reg_no: user.business_reg_no || '',
    business_phone: user.business_phone || '', business_address: user.business_address || '',
  });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      const payload = { full_name: form.full_name, phone: form.phone };
      if (user.role === 'driver') payload.vehicle_model = form.vehicle_model;
      if (user.role === 'operator') Object.assign(payload, {
        company_name: form.company_name, business_reg_no: form.business_reg_no,
        business_phone: form.business_phone, business_address: form.business_address,
      });
      const r = await api.put('/auth/me', payload);
      setUser(r.data.user);
      toast.success('Profile saved');
    } catch (err) {
      setErrors(fieldErrors(err)); toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };

  const changePw = async (e) => {
    e.preventDefault();
    if (pw.new_password !== pw.confirm) return toast.error('New passwords do not match');
    setPwBusy(true);
    try {
      await api.put('/auth/me/password', { current_password: pw.current_password, new_password: pw.new_password });
      toast.success('Password changed');
      setPw({ current_password: '', new_password: '', confirm: '' });
    } catch (err) { toast.error(errorMessage(err)); } finally { setPwBusy(false); }
  };

  return (
    <div>
      <PageHeader title={user.role === 'operator' ? 'Business profile' : 'Profile'} subtitle={`Member since ${dateOnly(user.created_at)}`} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={save} className="card space-y-4 p-6">
          <h2 className="flex items-center gap-2 font-bold"><User className="h-4 w-4 text-volt-600" /> Account details</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">{user.email} <StatusBadge status={user.role} />
            {user.operator_status && <StatusBadge status={user.operator_status} />}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" error={errors.full_name}><input className="input" value={form.full_name} onChange={set('full_name')} /></Field>
            <Field label="Phone" error={errors.phone}><input className="input" value={form.phone} onChange={set('phone')} placeholder="+92 300 1234567" /></Field>
          </div>
          {user.role === 'driver' && <Field label="Vehicle model"><input className="input" value={form.vehicle_model} onChange={set('vehicle_model')} /></Field>}
          {user.role === 'operator' && (
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <h3 className="flex items-center gap-2 text-sm font-bold"><Building2 className="h-4 w-4 text-volt-600" /> Business</h3>
              <Field label="Company name" error={errors.company_name}><input className="input" value={form.company_name} onChange={set('company_name')} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Registration no."><input className="input" value={form.business_reg_no} onChange={set('business_reg_no')} /></Field>
                <Field label="Business phone" error={errors.business_phone}><input className="input" value={form.business_phone} onChange={set('business_phone')} /></Field>
              </div>
              <Field label="Business address"><input className="input" value={form.business_address} onChange={set('business_address')} /></Field>
            </div>
          )}
          <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save changes</button>
        </form>
        <form onSubmit={changePw} className="card h-fit space-y-4 p-6">
          <h2 className="flex items-center gap-2 font-bold"><KeyRound className="h-4 w-4 text-volt-600" /> Change password</h2>
          <Field label="Current password"><input type="password" className="input" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} autoComplete="current-password" /></Field>
          <Field label="New password" hint="8+ characters with letters and numbers"><input type="password" className="input" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><input type="password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
          <button className="btn-dark" disabled={pwBusy || !pw.current_password || !pw.new_password}>{pwBusy && <Spinner className="h-4 w-4" />} Update password</button>
        </form>
      </div>
    </div>
  );
}
