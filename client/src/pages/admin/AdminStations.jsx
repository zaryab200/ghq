import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Trash2, Eye, Building2, Map as MapIcon, List } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, SampleBadge, ConfirmDialog, StarRating } from '../../components/ui';
import StationMap from '../../components/StationMap';
import { currency } from '../../lib/format';

export default function AdminStations() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState('table');
  const dq = useDebounce(q);
  const { data, loading, error, reload } = useApi('/admin/stations', { params: { ...(status && { status }), ...(dq && { q: dq }) } });
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  useSocketEvent(['station:changed', 'availability:changed'], reload);

  const setStationStatus = async (s, st) => {
    try { await api.patch(`/admin/stations/${s.id}`, { status: st }); toast.success(`${s.name} set to ${st}`); reload(); }
    catch (err) { toast.error(errorMessage(err)); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/admin/stations/${del.id}`); toast.success('Station deleted'); setDel(null); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const rows = data?.stations || [];
  return (
    <div>
      <PageHeader title="Station records" subtitle="Monitor every charging station on the platform"
        actions={<div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button onClick={() => setView('table')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'table' ? 'bg-white shadow-sm' : 'text-slate-500'}`}><List className="mr-1 inline h-4 w-4" />Table</button>
          <button onClick={() => setView('map')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'map' ? 'bg-white shadow-sm' : 'text-slate-500'}`}><MapIcon className="mr-1 inline h-4 w-4" />Map</button>
        </div>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !w-64 pl-9" placeholder="Station, address or operator" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select>
      </div>
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : rows.length === 0 ? <EmptyState icon={Building2} title="No stations found" /> : view === 'map' ? (
        <div className="card h-[560px] overflow-hidden"><StationMap stations={rows} fitToStations /></div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Station</th><th>Operator</th><th>Chargers</th><th>Price range</th><th>Rating</th><th>Bookings</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}>
                <td><p className="font-medium">{s.name}</p><p className="max-w-[240px] truncate text-xs text-slate-500">{s.address}</p>{s.is_sample && <SampleBadge className="mt-1" />}</td>
                <td className="text-xs"><p>{s.operator_name}</p><StatusBadge status={s.operator_status} className="mt-1" /></td>
                <td className="text-xs"><b className="text-volt-700">{s.available_slots}</b> / {s.total_slots} free<p className="text-slate-500">{s.connector_types.join(', ')}</p></td>
                <td className="whitespace-nowrap text-xs">{s.min_price ? `${currency(s.min_price)} – ${s.max_price}` : '—'}</td>
                <td className="whitespace-nowrap text-xs"><StarRating value={s.avg_rating} size="h-3 w-3" /> {s.avg_rating || '–'} ({s.review_count})</td>
                <td>{s.reservation_count}</td>
                <td><select value={s.status} onChange={(e) => setStationStatus(s, e.target.value)} className="input !w-auto !py-1 text-xs" aria-label="Station status">
                  <option value="active">active</option><option value="maintenance">maintenance</option><option value="inactive">inactive</option></select></td>
                <td className="text-right"><div className="flex justify-end gap-1">
                  {s.status === 'active' && s.operator_status === 'approved' && <Link to={`/stations/${s.id}`} className="btn-ghost btn-sm" aria-label="View"><Eye className="h-3.5 w-3.5" /></Link>}
                  <button className="btn-ghost btn-sm text-red-600" onClick={() => setDel(s)} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button></div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} busy={busy} danger confirmLabel="Delete station"
        title="Delete station record?" message={`"${del?.name}" with its chargers, reservations and reviews will be permanently deleted.`} />
    </div>
  );
}
