import { useState } from 'react';
import { Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Car, Building2, UserPlus } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth, dashboardPath } from '../context/AuthContext';
import { errorMessage, fieldErrors } from '../lib/api';
import { Field, Spinner } from '../components/ui';

function validate(f) {
  const e = {};
  if (f.full_name.trim().length < 2) e.full_name = 'Enter your full name';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid e-mail address';
  if (f.phone && !/^\+?[0-9\s-]{7,20}$/.test(f.phone)) e.phone = 'Enter a valid phone number';
  if (f.password.length < 8) e.password = 'At least 8 characters';
  else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Use letters and numbers';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  if (f.role === 'operator' && f.company_name.trim().length < 2) e.company_name = 'Company name is required';
  return e;
}

export default function Register() {
  const [params] = useSearchParams();
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    role: params.get('role') === 'operator' ? 'operator' : 'driver',
    full_name: '', email: '', phone: '', password: '', confirm: '', vehicle_model: '',
    company_name: '', business_reg_no: '', business_phone: '', business_address: '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');

  if (user) return <Navigate to={dashboardPath(user)} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setServerError('');
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      // eslint-disable-next-line no-unused-vars
      const { confirm, ...payload } = form;
      const u = await register(payload);
      toast.success(u.role === 'operator' ? 'Account created. An administrator will review your operator application.' : 'Welcome to ChargeFinder!');
      navigate(dashboardPath(u), { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const input = (k, props = {}) => (
    <input id={k} className={`input ${errors[k] ? 'input-error' : ''}`} value={form[k]} onChange={set(k)} {...props} />
  );

  return (
    <AuthShell title="Create your account" subtitle="Join as an EV driver, or register your business as a charging station operator.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          {[['driver', Car, 'EV Driver', 'Find & reserve chargers'], ['operator', Building2, 'Station Operator', 'List & manage stations']].map(([r, I, t, d]) => (
            <button type="button" key={r} onClick={() => setForm({ ...form, role: r })}
              className={`rounded-2xl border-2 p-4 text-left transition ${form.role === r ? 'border-volt-400 bg-volt-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
              <I className={`h-5 w-5 ${form.role === r ? 'text-volt-700' : 'text-slate-400'}`} />
              <p className="mt-2 text-sm font-bold">{t}</p>
              <p className="text-xs text-slate-500">{d}</p>
            </button>
          ))}
        </div>
        {serverError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{serverError}</div>}
        <Field label="Full name" error={errors.full_name} htmlFor="full_name">{input('full_name', { autoComplete: 'name', placeholder: 'e.g. Ali Hassan' })}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail" error={errors.email} htmlFor="email">{input('email', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' })}</Field>
          <Field label="Phone (optional)" error={errors.phone} htmlFor="phone">{input('phone', { type: 'tel', placeholder: '+92 300 1234567' })}</Field>
        </div>
        {form.role === 'driver' ? (
          <Field label="Vehicle model (optional)" htmlFor="vehicle_model" hint="Helps operators prepare the right connector.">{input('vehicle_model', { placeholder: 'e.g. MG ZS EV' })}</Field>
        ) : (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Business details</p>
            <Field label="Company name" error={errors.company_name} htmlFor="company_name">{input('company_name', { placeholder: 'e.g. Lyallpur EV Networks' })}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration no. (optional)" htmlFor="business_reg_no">{input('business_reg_no')}</Field>
              <Field label="Business phone (optional)" error={errors.business_phone} htmlFor="business_phone">{input('business_phone', { type: 'tel' })}</Field>
            </div>
            <Field label="Business address (optional)" htmlFor="business_address">{input('business_address')}</Field>
            <p className="text-xs text-slate-500">Operator accounts are reviewed by an administrator before stations can be published.</p>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" error={errors.password} hint="8+ characters with letters and numbers" htmlFor="password">{input('password', { type: 'password', autoComplete: 'new-password' })}</Field>
          <Field label="Confirm password" error={errors.confirm} htmlFor="confirm">{input('confirm', { type: 'password', autoComplete: 'new-password' })}</Field>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? <Spinner className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />} Create account</button>
        <p className="text-center text-sm text-slate-500">Already registered? <Link to="/login" className="font-semibold text-volt-700 hover:underline">Sign in</Link></p>
      </form>
    </AuthShell>
  );
}
