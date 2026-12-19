import { Link } from 'react-router-dom';
import { Building2, PlugZap, CalendarCheck, Wallet, Star, Zap, Plus, Bell } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, StatCard, LoadingBlock, ErrorBlock, StatusBadge, EmptyState } from '../../components/ui';
import { BookingsAreaChart, DonutChart } from '../../components/Charts';
import { currency, number, dateTime, timeOnly } from '../../lib/format';

export default function OperatorOverview() {
  const { data, loading, error, reload } = useApi('/operator/overview');
  useSocketEvent('reservation:created', (p) => { toast(`New booking ${p.reference} at ${p.station_name} (${p.slot_label}, ${timeOnly(p.start_time)})`, { icon: '⚡' }); reload(); });
  useSocketEvent(['reservation:updated', 'availability:changed'], reload);

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const t = data.totals;
  return (
    <div>
      <PageHeader title="Operator overview" subtitle="Live performance of your charging network"
        actions={<><Link to="/operator/bookings" className="btn-outline"><CalendarCheck className="h-4 w-4" /> Bookings</Link>
          <Link to="/operator/stations/new" className="btn-primary"><Plus className="h-4 w-4" /> Add station</Link></>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Building2} label="Stations" value={t.stations} hint={`${t.slots} chargers`} tone="navy" />
        <StatCard icon={CalendarCheck} label="Upcoming bookings" value={t.upcoming} hint={`${t.today} today`} tone="sky" />
        <StatCard icon={Wallet} label="Revenue this month" value={currency(t.revenue_month)} hint="Completed sessions (est.)" tone="volt" />
        <StatCard icon={Star} label="Average rating" value={t.avg_rating || '–'} hint={`${t.reviews} reviews`} tone="amber" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-bold">Bookings · last 14 days</h2><span className="text-xs text-slate-500">{number(t.energy_kwh, 1)} kWh delivered (est.)</span></div>
          <div className="mt-4"><BookingsAreaChart data={data.daily} /></div>
        </div>
        <div className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><PlugZap className="h-4 w-4 text-volt-600" /> Chargers right now</h2>
          {data.slot_states.length ? <div className="mt-4"><DonutChart data={data.slot_states} nameKey="live_status" /></div> : <p className="mt-4 text-sm text-slate-500">No chargers yet.</p>}
        </div>
      </div>
      <div className="card mt-6 p-5">
        <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-bold"><Bell className="h-4 w-4 text-volt-600" /> Latest bookings</h2><Link to="/operator/bookings" className="text-sm font-semibold text-volt-700 hover:underline">Manage all</Link></div>
        {data.recent.length === 0 ? <div className="mt-4"><EmptyState icon={CalendarCheck} title="No bookings yet" /></div> : (
          <div className="table-wrap mt-4 border-0">
            <table className="table">
              <thead><tr><th>Reference</th><th>Driver</th><th>Station / charger</th><th>Time</th><th>Cost</th><th>Status</th></tr></thead>
              <tbody>{data.recent.map((r) => (
                <tr key={r.id}><td className="font-mono text-xs">{r.reference}</td><td>{r.driver_name}</td>
                  <td><p className="font-medium">{r.station_name}</p><p className="text-xs text-slate-500">{r.slot_label} · {r.connector_type}</p></td>
                  <td className="whitespace-nowrap text-xs">{dateTime(r.start_time)}</td><td>{currency(r.estimated_cost)}</td><td><StatusBadge status={r.status} /></td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500"><Zap className="h-3.5 w-3.5" /> New bookings appear here instantly.</p>
    </div>
  );
}
