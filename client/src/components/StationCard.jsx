import { Link } from 'react-router-dom';
import { MapPin, Zap, Navigation } from 'lucide-react';
import { SampleBadge, StarRating, StatusBadge } from './ui';
import { currency } from '../lib/format';

export default function StationCard({ station: s, selected, onHover, compact = false }) {
  const free = s.available_slots;
  return (
    <div onMouseEnter={() => onHover?.(s)}
      className={`group block rounded-2xl border bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card ${selected ? 'border-volt-400 ring-2 ring-volt-400/30' : 'border-slate-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/stations/${s.id}`} className="font-display text-[15px] font-bold text-navy-900 hover:text-volt-700">{s.name}</Link>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0" />{s.address}</p>
        </div>
        <div className={`shrink-0 rounded-xl px-2.5 py-1.5 text-center ${free > 0 ? 'bg-volt-50 text-volt-800' : 'bg-amber-50 text-amber-800'}`}>
          <p className="font-display text-lg font-extrabold leading-none">{free}<span className="text-xs font-semibold opacity-70">/{s.total_slots}</span></p>
          <p className="text-[10px] font-semibold uppercase tracking-wide">free</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {s.charger_levels?.map((l) => <StatusBadge key={l} status={l} />)}
        {s.connector_types?.map((c) => <span key={c} className="badge bg-slate-100 text-slate-700">{c}</span>)}
      </div>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="flex items-center gap-1"><StarRating value={s.avg_rating} size="h-3.5 w-3.5" /> <b>{s.avg_rating || '–'}</b> ({s.review_count})</span>
          <span className="flex items-center gap-1"><Zap className="h-3.5 w-3.5 text-volt-600" /> up to {s.max_power} kW</span>
          <span className="font-semibold text-navy-800">from {currency(s.min_price)}/kWh</span>
          {s.distance_km !== undefined && <span className="flex items-center gap-1"><Navigation className="h-3.5 w-3.5" />{s.distance_km} km</span>}
        </div>
      )}
      {s.is_sample && <SampleBadge className="mt-3" />}
    </div>
  );
}
