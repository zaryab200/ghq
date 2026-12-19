import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, LocateFixed, SlidersHorizontal, List, Map as MapIcon, X, Radio } from 'lucide-react';
import StationMap from '../components/StationMap';
import StationCard from '../components/StationCard';
import PlaceSearch from '../components/PlaceSearch';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useSocketEvent } from '../hooks/useSocket';
import { CONNECTOR_TYPES, CHARGER_LEVELS } from '../lib/constants';
import { LoadingBlock, ErrorBlock, EmptyState, SampleBadge, Spinner } from '../components/ui';

export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [connectors, setConnectors] = useState(params.get('connector') ? params.get('connector').split(',') : []);
  const [level, setLevel] = useState(params.get('level') || '');
  const [availableOnly, setAvailableOnly] = useState(params.get('available') === 'true');
  const [sort, setSort] = useState('');
  const [radius, setRadius] = useState(5);
  const [userLoc, setUserLoc] = useState(null); // { lat, lng, label }
  const [locating, setLocating] = useState(false);
  const [selected, setSelected] = useState(null);
  const [flyTo, setFlyTo] = useState(null);
  const [view, setView] = useState('list'); // mobile only
  const [showFilters, setShowFilters] = useState(true);
  const [live, setLive] = useState(false);
  const debouncedQ = useDebounce(q);

  const query = useMemo(() => {
    const p = { limit: 200 };
    if (debouncedQ.trim()) p.q = debouncedQ.trim();
    if (connectors.length) p.connector = connectors.join(',');
    if (level) p.level = level;
    if (availableOnly) p.available = 'true';
    if (userLoc) { p.lat = userLoc.lat; p.lng = userLoc.lng; p.radius_km = radius; }
    if (sort) p.sort = sort;
    return p;
  }, [debouncedQ, connectors, level, availableOnly, userLoc, radius, sort]);

  useEffect(() => {
    const p = {};
    if (debouncedQ.trim()) p.q = debouncedQ.trim();
    if (connectors.length) p.connector = connectors.join(',');
    if (level) p.level = level;
    if (availableOnly) p.available = 'true';
    setParams(p, { replace: true });
  }, [debouncedQ, connectors, level, availableOnly, setParams]);

  const { data, loading, error, reload } = useApi('/stations', { params: query });
  const stations = data?.stations || [];

  // Real-time: refresh when any station's availability or details change
  const timer = useRef(null);
  useSocketEvent(['availability:changed', 'station:changed'], () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { reload(); setLive(true); setTimeout(() => setLive(false), 2500); }, 400);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const locate = () => {
    if (!navigator.geolocation) return toast.error('Your browser does not support location access.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'your location' };
        setUserLoc(loc);
        setFlyTo({ ...loc, zoom: 13 });
        setSort('distance');
        setLocating(false);
        toast.success('Showing stations near you');
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === 1 ? 'Location permission denied. You can still search by area name.' : 'Could not get your location.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const useDemoLocation = () => {
    const loc = { lat: 31.4187, lng: 73.0791, label: 'Faisalabad city centre' };
    setUserLoc(loc); setFlyTo({ ...loc, zoom: 13 }); setSort('distance');
  };

  const goToPlace = (place) => {
    setUserLoc({ lat: place.lat, lng: place.lng, label: place.name });
    setFlyTo({ lat: place.lat, lng: place.lng, zoom: 13 });
    setSort('distance');
  };

  const toggleConnector = (c) => setConnectors((arr) => (arr.includes(c) ? arr.filter((x) => x !== c) : [...arr, c]));
  const clearAll = () => { setQ(''); setConnectors([]); setLevel(''); setAvailableOnly(false); setUserLoc(null); setSort(''); };
  const activeFilters = connectors.length + (level ? 1 : 0) + (availableOnly ? 1 : 0) + (userLoc ? 1 : 0);

  const select = (s) => { setSelected(s.id); setFlyTo({ lat: s.lat, lng: s.lng, zoom: 15 }); };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className={`${view === 'list' ? 'flex' : 'hidden'} min-h-0 w-full flex-1 flex-col border-r border-slate-200 bg-slate-50 lg:flex lg:w-[420px] lg:flex-none xl:w-[460px]`}>
        <div className="space-y-3 border-b border-slate-200 bg-white p-4">
          <PlaceSearch onPick={goToPlace} />
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} className="input pl-9" placeholder="Filter by station name, road or area" aria-label="Search stations" />
              {q && <button onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-navy-700" aria-label="Clear search"><X className="h-4 w-4" /></button>}
            </div>
            <button onClick={() => setShowFilters((s) => !s)} className={`btn-outline relative px-3 ${showFilters ? 'border-navy-400' : ''}`} aria-label="Filters">
              <SlidersHorizontal className="h-4 w-4" />
              {activeFilters > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-volt-400 text-[10px] font-bold">{activeFilters}</span>}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={locate} disabled={locating} className="btn-dark btn-sm">
              {locating ? <Spinner className="h-3.5 w-3.5" /> : <LocateFixed className="h-3.5 w-3.5" />} Near me
            </button>
            {!userLoc && <button onClick={useDemoLocation} className="btn-outline btn-sm" title="Use Faisalabad city centre as your location">Use city centre</button>}
            {userLoc && (
              <div className="flex min-w-0 items-center gap-2 rounded-lg bg-volt-50 px-2.5 text-xs font-semibold text-volt-800 ring-1 ring-volt-200">
                <span className="max-w-[9rem] truncate" title={userLoc.label}>Near {userLoc.label}</span> ·
                <select value={radius} onChange={(e) => setRadius(+e.target.value)} className="bg-transparent py-1 font-bold focus:outline-none" aria-label="Search radius">
                  {[1, 2, 5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}
                </select>
                <button onClick={() => { setUserLoc(null); setSort(''); }} aria-label="Clear location"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>

          {showFilters && (
            <div className="space-y-3 pt-1 animate-fade-up">
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Connector type</p>
                <div className="flex flex-wrap gap-1.5">
                  {CONNECTOR_TYPES.map((c) => (
                    <button key={c} onClick={() => toggleConnector(c)} aria-pressed={connectors.includes(c)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 transition ${connectors.includes(c) ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-400'}`}>{c}</button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Charger level</p>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                    {[['', 'All'], ...CHARGER_LEVELS.map((l) => [l, l])].map(([v, l]) => (
                      <button key={l} onClick={() => setLevel(v)} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${level === v ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{l}</button>
                    ))}
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2 pb-1 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} className="h-4 w-4 rounded accent-volt-500" />
                  Available now
                </label>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="input !w-auto !py-1.5 text-xs" aria-label="Sort">
                  <option value="">Sort: {userLoc ? 'Nearest' : 'Name'}</option>
                  {userLoc && <option value="distance">Nearest</option>}
                  <option value="rating">Top rated</option>
                  <option value="price">Lowest price</option>
                  <option value="name">Name</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 text-xs text-slate-500">
          <span><b className="text-navy-900">{stations.length}</b> station{stations.length === 1 ? '' : 's'} found</span>
          <span className={`flex items-center gap-1.5 transition ${live ? 'text-volt-700' : ''}`}>
            <Radio className={`h-3.5 w-3.5 ${live ? 'animate-pulse' : ''}`} /> {live ? 'Updated just now' : 'Live updates on'}
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-24 lg:pb-6">
          {loading && !data ? <LoadingBlock label="Finding charging stations…" />
            : error ? <ErrorBlock message={error} onRetry={reload} />
              : stations.length === 0 ? (
                <EmptyState icon={Search} title="No stations match" text="Try a different area, widen the radius or clear some filters."
                  action={activeFilters || q ? <button className="btn-outline btn-sm" onClick={clearAll}>Clear all filters</button> : null} />
              ) : stations.map((s) => (
                <div key={s.id} onClick={() => select(s)} className="cursor-pointer">
                  <StationCard station={s} selected={selected === s.id} />
                </div>
              ))}
          {stations.some((s) => s.is_sample) && (
            <p className="flex items-center gap-2 pt-2 text-xs text-slate-500"><SampleBadge /> Stations are demonstration data for Faisalabad.</p>
          )}
        </div>
      </aside>

      {/* Map */}
      <div className={`${view === 'map' ? 'block' : 'hidden'} relative min-h-0 flex-1 lg:block`}>
        <StationMap stations={stations} selectedId={selected} onSelect={(s) => setSelected(s.id)} userLocation={userLoc}
          radiusKm={userLoc ? radius : null} flyTo={flyTo} />
        <div className="pointer-events-none absolute bottom-6 left-4 z-[400] hidden rounded-xl bg-white/95 px-3 py-2 text-xs shadow-card sm:block">
          <p className="mb-1 font-semibold text-navy-900">Pins</p>
          <p className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-volt-400" /> Chargers free</p>
          <p className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> All busy</p>
          <p className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Unavailable</p>
        </div>
      </div>

      {/* Mobile list / map toggle */}
      <button onClick={() => setView((v) => (v === 'list' ? 'map' : 'list'))}
        className="btn-dark fixed bottom-5 left-1/2 z-[600] -translate-x-1/2 rounded-full px-5 shadow-xl lg:hidden">
        {view === 'list' ? <><MapIcon className="h-4 w-4" /> Show map</> : <><List className="h-4 w-4" /> Show list</>}
      </button>
    </div>
  );
}
