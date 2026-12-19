import { useState } from 'react';
import toast from 'react-hot-toast';
import { Search, XCircle, CalendarCheck } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, ConfirmDialog, Tabs } from '../../components/ui';
import { currency, dateOnly, timeRange } from '../../lib/format';

export default function AdminReservations() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const { data, loading, error, reload } = useApi('/admin/reservations', { params: { ...(status && { status }), ...(dq && { q: dq }) } });
  const [cancel, setCancel] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useSocketEvent(['reservation:created', 'reservation:updated'], reload);

  const doCancel = async () => {
    setBusy(true);
    try { await api.patch(`/admin/reservations/${cancel.id}/cancel`, { reason: reason || null }); toast.success('Reservation cancelled'); setCancel(null); setReason(''); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const rows = data?.reservations || [];
  return (
    <div>
      <PageHeader title="All reservations" subtitle="Platform-wide booking records" />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={status} onChange={setStatus} tabs={[{ value: '', label: 'All' }, { value: 'confirmed', label: 'Confirmed' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'no_show', label: 'No-show' }]} />
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !w-64 pl-9" placeholder="Reference, driver or station" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState icon={CalendarCheck} title="No reservations found" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Reference</th><th>Driver</th><th>Station</th><th>When</th><th>Cost</th><th>Status</th><th /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono text-xs">{r.reference}</td>
                <td><p className="font-medium">{r.driver_name}</p><p className="text-xs text-slate-500">{r.driver_email}</p></td>
                <td><p>{r.station_name}</p><p className="text-xs text-slate-500">{r.slot_label} · {r.connector_type}</p></td>
                <td className="whitespace-nowrap text-xs">{dateOnly(r.start_time)}<p className="text-slate-500">{timeRange(r.start_time, r.end_time)}</p></td>
                <td className="whitespace-nowrap">{currency(r.estimated_cost)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="text-right">{r.status === 'confirmed' && new Date(r.end_time) > new Date() && (
                  <button className="btn-ghost btn-sm text-red-600" onClick={() => setCancel(r)}><XCircle className="h-3.5 w-3.5" /> Cancel</button>)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!cancel} onClose={() => setCancel(null)} onConfirm={doCancel} busy={busy} danger confirmLabel="Cancel reservation"
        title="Cancel reservation?" message={cancel ? `${cancel.reference} · ${cancel.driver_name} at ${cancel.station_name}. The driver and operator are notified.` : ''}>
        <label className="label mt-4">Reason</label><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cancelled by administrator" />
      </ConfirmDialog>
    </div>
  );
}
