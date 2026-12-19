import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, MapPin, PlugZap, Eye, Building2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, SampleBadge, StarRating, ConfirmDialog } from '../../components/ui';
import { currency } from '../../lib/format';

export default function OperatorStations() {
  const { data, loading, error, reload } = useApi('/operator/stations');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  useSocketEvent('availability:changed', reload);

  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/operator/stations/${del.id}`); toast.success('Station deleted'); setDel(null); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Stations & chargers" subtitle="Add and edit stations, chargers, power output, pricing and availability"
        actions={<Link to="/operator/stations/new" className="btn-primary"><Plus className="h-4 w-4" /> Add station</Link>} />
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.stations.length === 0 ? (
        <EmptyState icon={Building2} title="No stations yet" text="Add your first charging station to appear on the ChargeFinder map."
          action={<Link to="/operator/stations/new" className="btn-primary btn-sm"><Plus className="h-3.5 w-3.5" /> Add station</Link>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.stations.map((s) => (
            <div key={s.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><StatusBadge status={s.status} />{s.is_sample && <SampleBadge />}</div>
                  <h3 className="mt-2 font-display text-lg font-bold">{s.name}</h3>
                  <p className="flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0" />{s.address}</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-extrabold text-volt-700">{s.available_slots}<span className="text-sm text-slate-400">/{s.total_slots}</span></p>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">free now</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {s.charger_levels.map((l) => <StatusBadge key={l} status={l} />)}
                {s.connector_types.map((c) => <span key={c} className="badge bg-slate-100 text-slate-700">{c}</span>)}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <span className="flex items-center gap-1"><StarRating value={s.avg_rating} size="h-3.5 w-3.5" /> {s.avg_rating || '–'} ({s.review_count})</span>
                <span>{s.min_price ? `${currency(s.min_price)} – ${currency(s.max_price)}/kWh` : 'No chargers'}</span>
                <div className="flex gap-1.5">
                  <Link to={`/stations/${s.id}`} className="btn-ghost btn-sm" title="View public page"><Eye className="h-3.5 w-3.5" /></Link>
                  <Link to={`/operator/stations/${s.id}`} className="btn-outline btn-sm"><PlugZap className="h-3.5 w-3.5" /> Manage</Link>
                  <Link to={`/operator/stations/${s.id}`} className="btn-ghost btn-sm" title="Edit"><Pencil className="h-3.5 w-3.5" /></Link>
                  <button onClick={() => setDel(s)} className="btn-ghost btn-sm text-red-600" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} busy={busy} danger confirmLabel="Delete station"
        title="Delete station?" message={`"${del?.name}" and all its chargers will be removed permanently. Stations with upcoming bookings cannot be deleted.`} />
    </div>
  );
}
