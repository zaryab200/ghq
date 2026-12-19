import { Link } from 'react-router-dom';
import { Users, ShieldCheck, Building2, CalendarCheck, Wallet, Star, Inbox, Activity, PlugZap, UserPlus, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, StatCard, LoadingBlock, ErrorBlock, StatusBadge } from '../../components/ui';
import { StackedBarChart, DonutChart } from '../../components/Charts';
import { currency, relative, dateTime } from '../../lib/format';

const KIND_ICON = { user: UserPlus, reservation: CalendarCheck, station: Building2, review: Star, message: MessageSquare };

export default function AdminOverview() {
  const { data, loading, error, reload } = useApi('/admin/overview');
  useSocketEvent('operator:registered', (p) => { toast(`New operator application: ${p.company_name}`, { icon: '🏢' }); reload(); });
  useSocketEvent('contact:new', (p) => { toast(`New contact message: ${p.subject}`, { icon: '✉️' }); reload(); });
  useSocketEvent(['reservation:created', 'reservation:updated'], reload);

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const t = data.totals;
  return (
    <div>
      <PageHeader title="Admin console" subtitle="Oversee users, operators, stations and platform activity" />
      {t.pending_operators > 0 && (
        <Link to="/admin/operators" className="mb-5 flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-100">
          <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> {t.pending_operators} operator application{t.pending_operators > 1 ? 's' : ''} awaiting review</span><span>Review →</span>
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Drivers" value={t.drivers} hint={`${t.suspended} suspended accounts`} tone="sky" />
        <StatCard icon={ShieldCheck} label="Operators" value={t.operators} hint={`${t.pending_operators} pending approval`} tone="violet" />
        <StatCard icon={Building2} label="Stations" value={t.stations} hint={`${t.active_stations} active · ${t.slots} chargers`} tone="navy" />
        <StatCard icon={CalendarCheck} label="Reservations" value={t.reservations} hint={`${t.upcoming} upcoming`} tone="volt" />
        <StatCard icon={Wallet} label="Completed revenue" value={currency(t.revenue)} hint="Estimated, all operators" tone="volt" />
        <StatCard icon={Star} label="Reviews" value={t.reviews} tone="amber" />
        <StatCard icon={Inbox} label="New messages" value={t.new_messages} tone="red" />
        <StatCard icon={PlugZap} label="Admins" value={t.admins} tone="navy" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="card p-5"><h2 className="font-bold">Reservations · last 14 days</h2>
          <div className="mt-4"><StackedBarChart data={data.daily} bars={[{ key: 'bookings', label: 'Bookings', color: '#22e58b' }, { key: 'cancelled', label: 'Cancelled', color: '#f87171' }]} /></div></div>
        <div className="card p-5"><h2 className="font-bold">Reservations by status</h2><div className="mt-4"><DonutChart data={data.by_status} nameKey="status" /></div></div>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><Activity className="h-4 w-4 text-volt-600" /> System activity</h2>
          <ul className="mt-4 space-y-3">
            {data.activity.map((a, i) => { const I = KIND_ICON[a.kind] || Activity; return (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><I className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1 truncate">{a.text}</span><span className="shrink-0 text-xs text-slate-400">{relative(a.at)}</span>
              </li>
            ); })}
          </ul>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-bold">Newest accounts</h2><Link to="/admin/users" className="text-sm font-semibold text-volt-700 hover:underline">All users</Link></div>
          <ul className="mt-4 divide-y divide-slate-100">
            {data.recent_users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">{u.full_name}</p><p className="truncate text-xs text-slate-500">{u.email} · {dateTime(u.created_at)}</p></div>
                <div className="flex gap-1.5"><StatusBadge status={u.role} /><StatusBadge status={u.status} /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
