import { useState } from 'react';
import { Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth, dashboardPath } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import { Field, Spinner } from '../components/ui';

const DEMO = [
  { role: 'Driver', email: 'driver@chargefinder.pk', password: 'Driver@123' },
  { role: 'Operator', email: 'operator@chargefinder.pk', password: 'Operator@123' },
  { role: 'Admin', email: 'admin@chargefinder.pk', password: 'Admin@123' },
];

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={location.state?.from || dashboardPath(user)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) return setError('Enter your e-mail and password.');
    setBusy(true);
    try {
      const u = await login(form.email, form.password);
      toast.success(`Welcome back, ${u.full_name.split(' ')[0]}!`);
      navigate(location.state?.from || dashboardPath(u), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Sign in to manage your reservations and dashboard.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
        <Field label="E-mail address" htmlFor="email">
          <input id="email" type="email" autoComplete="email" className="input" value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="password">
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" className="input pr-11" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-navy-700" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? <Spinner className="h-4 w-4" /> : <LogIn className="h-4 w-4" />} Sign in</button>
        <p className="text-center text-sm text-slate-500">New to ChargeFinder? <Link to="/register" className="font-semibold text-volt-700 hover:underline">Create an account</Link></p>
      </form>

      <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Demo accounts (sample data)</p>
        <div className="mt-3 grid gap-2">
          {DEMO.map((d) => (
            <button key={d.role} type="button" onClick={() => setForm({ email: d.email, password: d.password })}
              className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-xs ring-1 ring-amber-200 transition hover:ring-amber-400">
              <span><b className="text-navy-900">{d.role}</b> · {d.email}</span>
              <span className="font-mono text-slate-500">{d.password}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
