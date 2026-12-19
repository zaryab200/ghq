import { useState } from 'react';
import toast from 'react-hot-toast';
import { Search, CheckCircle2, XCircle, UserX, CalendarCheck, Phone, Mail } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, Tabs, ConfirmDialog } from '../../components/ui';
import { currency, dateOnly, timeRange } from '../../lib/format';

const ACTIONS = {
  completed: { label: 'Mark completed', icon: CheckCircle2, cls: 'text-volt-700' },
  no_show: { label: 'Mark no-show', icon: UserX, cls: 'text-slate-600' },
  cancelled: { label: 'Cancel booking', icon: XCircle, cls: 'text-red-600' },
};

export default function OperatorBookings() {
  const [scope, setScope] = useState('upcoming');
  const [stationId, setStationId] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const params = { scope, ...(stationId && { station_id: stationId }), ...(status && { status }), ...(dq && { q: dq }) };
  const { data, loading, error, reload } = useApi('/operator/reservations', { params });
  const { data: st } = useApi('/operator/stations');
  const [action, setAction] = useState(null); // {r, status}
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useSocketEvent(['reservation:created', 'reservation:updated'], reload);

  const apply = async () => {
    setBusy(true);
    try {
      await api.patch(`/operator/reservations/${action.r.id}/status`, { status: action.status, reason: reason || null });
      toast.success(`Booking ${action.r.reference} updated`);
      setAction(null); setReason(''); reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const rows = data?.reservations || [];
  return (
    <div>
      <PageHeader title="Booking management" subtitle="View and manage driver reservations at your stations" />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={scope} onChange={setScope} tabs={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'today', label: 'Today' }, { value: 'past', label: 'Past' }, { value: 'all', label: 'All' }]} />
        <div className="flex flex-wrap gap-2">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input !w-56 pl-9" placeholder="Reference or driver" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input !w-auto" value={stationId} onChange={(e) => setStationId(e.target.value)} aria-label="Station">
            <option value="">All stations</option>{st?.stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">Any status</option>{['confirmed', 'completed', 'cancelled', 'no_show'].map((s) => <option key={s} value={s}>{s.replace('_', '-')}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-5">
        {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : rows.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No bookings found" text="Bookings made by drivers at your stations appear here in real time." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Booking</th><th>Driver</th><th>Station / charger</th><th>Date & time</th><th>Energy / cost</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const started = new Date(r.start_time) <= new Date();
                  const avail = r.status !== 'confirmed' ? [] : started ? ['completed', 'no_show', 'cancelled'] : ['cancelled'];
                  return (
                    <tr key={r.id}>
                      <td><p className="font-mono text-xs font-semibold">{r.reference}</p><p className="text-xs text-slate-400">{r.vehicle_model || '—'}</p></td>
                      <td><p className="font-medium">{r.driver_name}</p>
                        <p className="flex items-center gap-1 text-xs text-slate-500"><Mail className="h-3 w-3" />{r.driver_email}</p>
                        {r.driver_phone && <p className="flex items-center gap-1 text-xs text-slate-500"><Phone className="h-3 w-3" />{r.driver_phone}</p>}</td>
                      <td><p className="font-medium">{r.station_name}</p><p className="text-xs text-slate-500">{r.slot_label} · {r.connector_type} · {r.power_kw} kW</p></td>
                      <td className="whitespace-nowrap"><p>{dateOnly(r.start_time)}</p><p className="text-xs text-slate-500">{timeRange(r.start_time, r.end_time)}</p></td>
                      <td className="whitespace-nowrap"><p>{r.estimated_kwh} kWh</p><p className="text-xs text-slate-500">{currency(r.estimated_cost)}</p></td>
                      <td><StatusBadge status={r.status} />{r.cancel_reason && <p className="mt-1 max-w-[160px] truncate text-xs text-slate-400" title={r.cancel_reason}>{r.cancel_reason}</p>}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          {avail.map((a) => { const A = ACTIONS[a]; return (
                            <button key={a} onClick={() => setAction({ r, status: a })} title={A.label} aria-label={A.label} className={`btn-ghost btn-sm ${A.cls}`}><A.icon className="h-4 w-4" /></button>
                          ); })}
                          {!avail.length && <span className="text-xs text-slate-400">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ConfirmDialog open={!!action} onClose={() => setAction(null)} onConfirm={apply} busy={busy} danger={action?.status === 'cancelled'}
        confirmLabel={action ? ACTIONS[action.status].label : ''} title={action ? `${ACTIONS[action.status].label}?` : ''}
        message={action ? `${action.r.reference} · ${action.r.driver_name} · ${action.r.station_name} ${action.r.slot_label}` : ''}>
        {action?.status === 'cancelled' && (<><label className="label mt-4">Reason shown to the driver</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Charger fault" /></>)}
      </ConfirmDialog>
    </div>
  );
}
