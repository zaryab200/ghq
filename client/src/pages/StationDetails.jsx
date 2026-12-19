import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MapPin, Clock, Phone, Navigation, Zap, ArrowLeft, Building2, Radio, Wifi, Coffee, CircleParking, ShoppingBag, Moon,
  Bath, Armchair, Cctv, Utensils, Landmark, Plug,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSocketEvent, useStationRoom } from '../hooks/useSocket';
import { currency, directionsUrl, timeOnly, relative } from '../lib/format';
import StationMap from '../components/StationMap';
import BookingPanel from '../components/BookingPanel';
import ReviewSection from '../components/ReviewSection';
import { LoadingBlock, ErrorBlock, SampleBadge, StarRating, StatusBadge } from '../components/ui';

const AMENITY_ICONS = {
  'Wi-Fi': Wifi, Cafe: Coffee, Parking: CircleParking, Shopping: ShoppingBag, 'Prayer Area': Moon, Restroom: Bath,
  'Waiting Lounge': Armchair, CCTV: Cctv, Restaurant: Utensils, ATM: Landmark,
};

export default function StationDetails() {
  const { id } = useParams();
  const [station, setStation] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [availability, setAvailability] = useState(null);
  const [error, setError] = useState(null);
  const [date, setDate] = useState(null);
  const [pulse, setPulse] = useState(false);
  const [preselect, setPreselect] = useState(null);
  const bookingRef = useRef(null);

  const loadStation = useCallback(async () => {
    try {
      const r = await api.get(`/stations/${id}`);
      setStation(r.data.station);
      setError(null);
    } catch (e) {
      setError(e.response?.status === 404 ? 'This station is not available. It may be inactive or removed.' : 'Could not load station details.');
    }
  }, [id]);

  const loadReviews = useCallback(async () => {
    const r = await api.get(`/stations/${id}/reviews`);
    setReviews(r.data.reviews);
  }, [id]);

  const loadAvailability = useCallback(async (key = date) => {
    if (!key) return;
    const [y, m, d] = key.split('-').map(Number);
    const from = new Date(y, m - 1, d);
    const to = new Date(from.getTime() + 86400000);
    const r = await api.get(`/stations/${id}/availability`, { params: { from: from.toISOString(), to: to.toISOString() } });
    setAvailability(r.data);
  }, [id, date]);

  useEffect(() => { loadStation(); loadReviews().catch(() => {}); }, [loadStation, loadReviews]);
  useEffect(() => { loadAvailability().catch(() => {}); }, [loadAvailability]);

  // Real-time sync
  useStationRoom(Number(id));
  useSocketEvent(['availability:changed', 'station:changed'], (p) => {
    if (p?.stationId && Number(p.stationId) !== Number(id)) return;
    loadStation(); loadAvailability().catch(() => {});
    setPulse(true); setTimeout(() => setPulse(false), 2000);
  });
  useSocketEvent('review:created', (p) => {
    if (Number(p?.stationId) === Number(id)) { loadReviews().catch(() => {}); loadStation(); }
  });

  if (error) return <div className="container-page py-16"><ErrorBlock message={error} /><div className="mt-4 text-center"><Link to="/map" className="btn-outline">Back to map</Link></div></div>;
  if (!station) return <LoadingBlock label="Loading station…" />;

  const free = station.slots.filter((s) => s.live_status === 'available').length;

  return (
    <div className="bg-slate-50 pb-16">
      <section className="bg-navy-950 pb-24 pt-8 text-white">
        <div className="container-page">
          <Link to="/map" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to map</Link>
          <div className="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {station.charger_levels.map((l) => <StatusBadge key={l} status={l} />)}
                {station.is_sample && <SampleBadge />}
              </div>
              <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{station.name}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-slate-300"><MapPin className="h-4 w-4 text-volt-400" /> {station.address}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300">
                <span className="flex items-center gap-1.5"><StarRating value={station.avg_rating} size="h-4 w-4" /> <b className="text-white">{station.avg_rating || '–'}</b> ({station.review_count})</span>
                <span className="flex items-center gap-1.5"><Building2 className="h-4 w-4" /> {station.operator_name}</span>
                <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> {station.is_24_hours ? 'Open 24 hours' : `${station.opening_time} – ${station.closing_time}`}</span>
                {station.contact_phone && <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" /> {station.contact_phone}</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <a href={directionsUrl(station.lat, station.lng)} target="_blank" rel="noreferrer" className="btn border border-white/20 text-white hover:bg-white/10"><Navigation className="h-4 w-4" /> Directions</a>
              <button onClick={() => bookingRef.current?.scrollIntoView({ behavior: 'smooth' })} className="btn-primary"><Zap className="h-4 w-4" /> Reserve</button>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page -mt-16 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <section className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Plug className="h-5 w-5 text-volt-600" /> Chargers & live availability</h2>
              <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${pulse ? 'bg-volt-400 text-navy-950' : 'bg-volt-50 text-volt-800'}`}>
                <Radio className="h-3.5 w-3.5" /> {pulse ? 'Updated just now' : `${free} of ${station.slots.length} free now`}
              </span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {station.slots.map((s) => (
                <div key={s.id} className={`rounded-2xl border p-4 transition ${s.live_status === 'available' ? 'border-volt-200 bg-volt-50/40' : 'border-slate-200 bg-white'}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-display text-lg font-bold">{s.label}</p>
                      <p className="text-xs text-slate-500">{s.connector_type}</p>
                    </div>
                    <StatusBadge status={s.live_status} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white p-2 ring-1 ring-slate-100"><p className="text-slate-500">Level</p><p className="font-bold">{s.charger_level}</p></div>
                    <div className="rounded-lg bg-white p-2 ring-1 ring-slate-100"><p className="text-slate-500">Power</p><p className="font-bold">{s.power_kw} kW</p></div>
                    <div className="rounded-lg bg-white p-2 ring-1 ring-slate-100"><p className="text-slate-500">Rate</p><p className="font-bold">{currency(s.price_per_kwh)}</p></div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>≈ {currency(Math.round(s.power_kw * 0.85 * s.price_per_kwh))} per hour</span>
                    {s.next_reservation_at && <span>Next booking {relative(s.next_reservation_at)} ({timeOnly(s.next_reservation_at)})</span>}
                  </div>
                  {!['maintenance', 'offline'].includes(s.status) && (
                    <button onClick={() => { setPreselect(s.id); bookingRef.current?.scrollIntoView({ behavior: 'smooth' }); }}
                      className="btn-outline btn-sm mt-3 w-full">Reserve {s.label}</button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card grid gap-6 p-6 md:grid-cols-2">
            <div>
              <h2 className="text-lg font-bold">About this station</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{station.description || 'No description provided.'}</p>
              {station.amenities.length > 0 && (
                <>
                  <h3 className="mt-5 text-sm font-bold">Amenities</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {station.amenities.map((a) => { const I = AMENITY_ICONS[a] || Zap; return (
                      <span key={a} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700"><I className="h-3.5 w-3.5" /> {a}</span>
                    ); })}
                  </div>
                </>
              )}
            </div>
            <div className="h-64 overflow-hidden rounded-2xl md:h-auto">
              <StationMap stations={[station]} selectedId={station.id} scrollWheelZoom={false} flyTo={{ lat: station.lat, lng: station.lng, zoom: 15 }} />
            </div>
          </section>

          <ReviewSection station={station} reviews={reviews} onChange={() => { loadReviews(); loadStation(); }} />
        </div>

        <div ref={bookingRef} className="min-w-0 scroll-mt-20 lg:sticky lg:top-20 lg:self-start">
          <BookingPanel station={station} availability={availability} preselectSlotId={preselect}
            onDateChange={setDate} onBooked={() => { loadAvailability().catch(() => {}); loadStation(); }} />
        </div>
      </div>
    </div>
  );
}
