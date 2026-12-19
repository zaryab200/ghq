import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Database, Server, Globe2, Save, Megaphone, CalendarClock, LifeBuoy, UserPlus, Table2 } from 'lucide-react';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { refreshMeta } from '../../hooks/useMeta';
import { PageHeader, LoadingBlock, ErrorBlock, Field, Spinner, StatCard } from '../../components/ui';
import { dateTime } from '../../lib/format';

const NUMBER_FIELDS = ['booking_min_minutes', 'booking_max_minutes', 'booking_max_days_ahead', 'booking_max_active'];

function uptime(sec) {
  const d = Math.floor(sec / 86400); const h = Math.floor((sec % 86400) / 3600); const m = Math.floor((sec % 3600) / 60);
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}

function Section({ icon: Icon, title, text, children }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-navy-100 text-navy-700"><Icon className="h-5 w-5" /></span>
        <div><h2 className="font-display text-lg font-bold text-navy-900">{title}</h2>{text && <p className="text-sm text-slate-500">{text}</p>}</div>
      </div>
      {children}
    </section>
  );
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 p-3">
      <span><span className="block text-sm font-semibold text-navy-900">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
      <input type="checkbox" className="mt-1 h-5 w-5 accent-volt-500" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function AdminSystem() {
  const settingsApi = useApi('/admin/settings');
  const systemApi = useApi('/admin/system');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (settingsApi.data) setForm(settingsApi.data.settings); }, [settingsApi.data]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  const save = async (e) => {
    e.preventDefault();
    const body = { ...form };
    for (const k of NUMBER_FIELDS) body[k] = Number(body[k]);
    if (body.booking_min_minutes > body.booking_max_minutes) {
      setErrors({ booking_min_minutes: 'Cannot be longer than the maximum' });
      return;
    }
    setSaving(true); setErrors({});
    try {
      const r = await api.put('/admin/settings', body);
      setForm(r.data.settings);
      toast.success('System settings saved');
      refreshMeta();
      settingsApi.reload();
      systemApi.reload();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally { setSaving(false); }
  };

  const sys = systemApi.data;

  return (
    <div>
      <PageHeader title="System" subtitle="Platform information, booking rules and public settings" />

      {systemApi.loading && !sys ? <LoadingBlock label="Reading system information…" />
        : systemApi.error ? <ErrorBlock message={systemApi.error} onRetry={systemApi.reload} /> : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard icon={Database} tone="navy" label="Database" value={sys.database.name} hint={`${sys.database.version} · ${sys.database.size}`} />
              <StatCard icon={Globe2} tone="volt" label="Geospatial engine" value={sys.database.geo_mode === 'postgis' ? `PostGIS ${sys.database.postgis}` : 'Haversine'}
                hint={sys.database.geo_mode === 'postgis' ? 'Spatial index (GiST) on station locations' : 'PostGIS not installed: built-in distance formula'} />
              <StatCard icon={Server} tone="sky" label="API server" value={`Node.js ${sys.server.node_version}`} hint={`${sys.server.environment} · up ${uptime(sys.server.uptime_seconds)}`} />
              <StatCard icon={CalendarClock} tone="violet" label="Time zone" value={sys.server.timezone} hint={`${sys.database.migrations} migrations applied`} />
            </div>
            <div className="card mt-4 overflow-x-auto">
              <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-navy-900"><Table2 className="h-4 w-4" /> Database tables</div>
              <table className="w-full text-sm">
                <tbody>
                  {sys.tables.map((t) => (
                    <tr key={t.name} className="border-b border-slate-50 last:border-0">
                      <td className="px-5 py-2 font-mono text-xs text-slate-600">{t.name}</td>
                      <td className="px-5 py-2 text-right font-semibold text-navy-900">{t.rows.toLocaleString()} rows</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

      <div className="mt-6">
        {settingsApi.loading && !form ? <LoadingBlock label="Loading settings…" />
          : settingsApi.error ? <ErrorBlock message={settingsApi.error} onRetry={settingsApi.reload} /> : form && (
            <form onSubmit={save} className="space-y-5">
              <Section icon={Megaphone} title="Announcement" text="Shown in a banner at the top of every public page. Leave empty to hide it.">
                <Field label="Announcement text" error={errors.announcement} htmlFor="announcement" hint={`${form.announcement.length}/300`}>
                  <textarea id="announcement" rows={2} maxLength={300} className="input" value={form.announcement} onChange={set('announcement')}
                    placeholder="e.g. New 150 kW chargers are now live at Canal Road" />
                </Field>
              </Section>

              <Section icon={CalendarClock} title="Reservation rules" text="Applied by the server to every new booking and shown in the booking form.">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Shortest booking (min)" error={errors.booking_min_minutes} htmlFor="minm">
                    <input id="minm" type="number" min={15} max={240} step={15} className="input" value={form.booking_min_minutes} onChange={set('booking_min_minutes')} />
                  </Field>
                  <Field label="Longest booking (min)" error={errors.booking_max_minutes} htmlFor="maxm">
                    <input id="maxm" type="number" min={15} max={720} step={15} className="input" value={form.booking_max_minutes} onChange={set('booking_max_minutes')} />
                  </Field>
                  <Field label="Book up to (days ahead)" error={errors.booking_max_days_ahead} htmlFor="days">
                    <input id="days" type="number" min={1} max={60} className="input" value={form.booking_max_days_ahead} onChange={set('booking_max_days_ahead')} />
                  </Field>
                  <Field label="Active bookings per driver" error={errors.booking_max_active} htmlFor="active">
                    <input id="active" type="number" min={1} max={20} className="input" value={form.booking_max_active} onChange={set('booking_max_active')} />
                  </Field>
                </div>
              </Section>

              <Section icon={UserPlus} title="Registration" text="Close sign-ups temporarily without affecting existing accounts.">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Toggle label="Allow new driver accounts" checked={form.allow_driver_registration} onChange={set('allow_driver_registration')} />
                  <Toggle label="Allow new operator accounts" hint="New operators still need your approval" checked={form.allow_operator_registration} onChange={set('allow_operator_registration')} />
                </div>
              </Section>

              <Section icon={LifeBuoy} title="Platform and support details" text="Shown in the footer and on the Contact page.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Platform name" error={errors.platform_name} htmlFor="pname"><input id="pname" className="input" value={form.platform_name} onChange={set('platform_name')} /></Field>
                  <Field label="Support e-mail" error={errors.support_email} htmlFor="semail"><input id="semail" type="email" className="input" value={form.support_email} onChange={set('support_email')} /></Field>
                  <Field label="Support phone" error={errors.support_phone} htmlFor="sphone"><input id="sphone" className="input" value={form.support_phone} onChange={set('support_phone')} /></Field>
                  <Field label="Support hours" error={errors.support_hours} htmlFor="shours"><input id="shours" className="input" value={form.support_hours} onChange={set('support_hours')} /></Field>
                </div>
              </Section>

              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-xs text-slate-500">
                  {settingsApi.data?.updated_at ? `Last changed ${dateTime(settingsApi.data.updated_at)}${settingsApi.data.updated_by ? ` by ${settingsApi.data.updated_by}` : ''}` : 'Using default settings'}
                </p>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save settings</button>
              </div>
            </form>
          )}
      </div>
    </div>
  );
}
