import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, Building2, Loader2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useDebounce } from '../hooks/useDebounce';

const ICONS = { station: Building2, city: Navigation, openstreetmap: MapPin };

/**
 * Location search box: type an area, road or city (e.g. "Madina Town", "Lahore").
 * Suggestions come from /api/geocode (station areas, built-in cities and OpenStreetMap).
 * onPick({ name, lat, lng }) is called with the chosen place.
 */
export default function PlaceSearch({ onPick }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState(0);
  const debounced = useDebounce(text, 450);
  const seq = useRef(0);
  const box = useRef(null);

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < 2) { setResults([]); setMessage(''); return; }
    const id = ++seq.current;
    setLoading(true);
    api.get('/geocode', { params: { q } })
      .then((r) => {
        if (id !== seq.current) return;
        setResults(r.data.results);
        setActive(0);
        setMessage(r.data.results.length ? (r.data.external === 'unavailable' ? 'OpenStreetMap search is offline: showing station areas and cities only.' : '')
          : 'No matching place found. Try a nearby road, area or city name.');
        setOpen(true);
      })
      .catch((err) => { if (id === seq.current) { setResults([]); setMessage(errorMessage(err)); setOpen(true); } })
      .finally(() => { if (id === seq.current) setLoading(false); });
  }, [debounced]);

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const pick = (p) => {
    onPick({ name: p.name, lat: p.lat, lng: p.lng });
    setText(p.name);
    setOpen(false);
  };

  const onKey = (e) => {
    if (!open || !results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-volt-600" />
      <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => results.length && setOpen(true)} onKeyDown={onKey}
        className="input pl-9 pr-9" placeholder="Search a location, e.g. Madina Town or Lahore" aria-label="Search location"
        role="combobox" aria-expanded={open} aria-controls="place-results" aria-autocomplete="list" />
      {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
      {open && (results.length > 0 || message) && (
        <div id="place-results" role="listbox" className="absolute left-0 right-0 top-full z-[700] mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {results.map((p, i) => {
            const Icon = ICONS[p.source] || MapPin;
            return (
              <button key={`${p.source}-${p.name}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => pick(p)}
                className={`flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm ${i === active ? 'bg-volt-50' : 'hover:bg-slate-50'}`}>
                <Icon className="mt-0.5 h-4 w-4 flex-none text-slate-400" />
                <span className="min-w-0"><span className="block truncate font-semibold text-navy-900">{p.name}</span>
                  <span className="block truncate text-xs text-slate-500">{p.detail}</span></span>
              </button>
            );
          })}
          {message && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">{message}</p>}
        </div>
      )}
    </div>
  );
}
