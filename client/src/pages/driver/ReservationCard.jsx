import { Link } from 'react-router-dom';
import { MapPin, Clock, Navigation, Zap, Star } from 'lucide-react';
import { StatusBadge, SampleBadge } from '../../components/ui';
import { currency, dateOnly, timeRange, durationMins, directionsUrl, relative } from '../../lib/format';

export default function ReservationCard({ r, onCancel, onReview }) {
  const upcoming = r.status === 'confirmed' && new Date(r.end_time) > new Date();
  const started = new Date(r.start_time) <= new Date();
  return (
    <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <div className={`flex w-full shrink-0 flex-row items-center justify-center gap-3 rounded-2xl px-4 py-3 text-center sm:w-24 sm:flex-col sm:gap-0 ${upcoming ? 'bg-navy-950 text-white' : 'bg-slate-100 text-navy-800'}`}>
        <span className="text-xs font-semibold uppercase opacity-70">{new Date(r.start_time).toLocaleDateString('en-GB', { month: 'short' })}</span>
        <span className="font-display text-3xl font-extrabold leading-none">{new Date(r.start_time).getDate()}</span>
        <span className="text-xs opacity-70">{new Date(r.start_time).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={upcoming && started ? 'reserved' : r.status} />
          <span className="font-mono text-xs text-slate-500">{r.reference}</span>
          {r.is_sample && <SampleBadge />}
        </div>
        <Link to={`/stations/${r.station_id}`} className="mt-1.5 block font-display text-base font-bold hover:text-volt-700">{r.station_name}</Link>
        <p className="flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0" />{r.station_address}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{dateOnly(r.start_time)}, {timeRange(r.start_time, r.end_time)} ({durationMins(r.start_time, r.end_time)} min)</span>
          <span className="flex items-center gap-1"><Zap className="h-3.5 w-3.5" />{r.slot_label} · {r.connector_type} · {r.power_kw} kW</span>
          <span className="font-semibold text-navy-800">{currency(r.estimated_cost)} est.</span>
        </div>
        {upcoming && !started && <p className="mt-1 text-xs font-semibold text-sky-700">Starts {relative(r.start_time)}</p>}
        {r.status === 'cancelled' && r.cancel_reason && <p className="mt-1 text-xs text-red-600">Reason: {r.cancel_reason}</p>}
      </div>
      <div className="flex shrink-0 gap-2 sm:flex-col">
        {upcoming && <a href={directionsUrl(r.lat, r.lng)} target="_blank" rel="noreferrer" className="btn-outline btn-sm"><Navigation className="h-3.5 w-3.5" /> Directions</a>}
        {upcoming && !started && onCancel && <button onClick={() => onCancel(r)} className="btn-sm btn border border-red-200 text-red-600 hover:bg-red-50">Cancel</button>}
        {r.status === 'completed' && !r.reviewed && onReview && <button onClick={() => onReview(r)} className="btn-primary btn-sm"><Star className="h-3.5 w-3.5" /> Rate</button>}
      </div>
    </div>
  );
}
