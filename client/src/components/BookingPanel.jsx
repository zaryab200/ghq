import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarCheck, Clock, Zap, LogIn, Info, CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { currency, localDateKey, timeOnly, dateTime } from '../lib/format';
import { BOOKING } from '../lib/constants';
import { useMeta } from '../hooks/useMeta';
import { Spinner, Modal } from './ui';

const STEP = BOOKING.stepMinutes * 60000;
const ALL_DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720];

function dayStart(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 0, 0, 0, 0); }
function atTime(key, hhmm) { const d = dayStart(key); const [h, mi] = hhmm.split(':').map(Number); d.setHours(h, mi, 0, 0); return d; }

/**
 * Reservation form. Shows a grid of start times for the chosen charger/date, greying out times that
 * overlap existing bookings (from /availability), are in the past or fall outside opening hours.
 * The server re-validates everything; the grid is only a convenience.
 */
export default function BookingPanel({ station, availability, preselectSlotId, onDateChange, onBooked }) {
  const { user } = useAuth();
  const { booking_rules: rules } = useMeta();
  const DURATIONS = ALL_DURATIONS.filter((m) => m >= rules.minMinutes && m <= rules.maxMinutes);
  const location = useLocation();
  const navigate = useNavigate();
  const bookable = station.slots.filter((s) => s.status !== 'maintenance' && s.status !== 'offline');
  const [slotId, setSlotId] = useState(preselectSlotId || bookable[0]?.id || null);
  const [date, setDate] = useState(localDateKey());
  const [duration, setDuration] = useState(60);
  const [start, setStart] = useState(null);
  const [vehicle, setVehicle] = useState(user?.vehicle_model || '');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(null);

  useEffect(() => { if (preselectSlotId) setSlotId(preselectSlotId); }, [preselectSlotId]);
  useEffect(() => { onDateChange?.(date); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setStart(null); }, [slotId, date, duration]);
  useEffect(() => { if (user?.vehicle_model && !vehicle) setVehicle(user.vehicle_model); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const slot = station.slots.find((s) => s.id === slotId);
  const days = useMemo(() => Array.from({ length: rules.maxDaysAhead }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() + i); return d;
  }), [rules.maxDaysAhead]);
  // Keep the chosen duration inside the administrator's limits
  useEffect(() => {
    if (duration < rules.minMinutes || duration > rules.maxMinutes) setDuration(Math.max(rules.minMinutes, Math.min(60, rules.maxMinutes)));
  }, [rules.minMinutes, rules.maxMinutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const times = useMemo(() => {
    if (!slot) return [];
    const booked = (availability?.slots.find((a) => a.slot_id === slot.id)?.booked || [])
      .map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
    const open = station.is_24_hours ? dayStart(date) : atTime(date, station.opening_time);
    const close = station.is_24_hours ? new Date(dayStart(date).getTime() + 86400000) : atTime(date, station.closing_time);
    const now = Math.ceil(Date.now() / STEP) * STEP;
    const out = [];
    for (let t = open.getTime(); t + duration * 60000 <= close.getTime(); t += STEP) {
      const end = t + duration * 60000;
      let state = 'free';
      if (t < now) state = 'past';
      else if (booked.some(([a, b]) => t < b && end > a)) state = 'booked';
      else if (slot.status === 'occupied' && t < Date.now() + 3600000) state = 'booked';
      out.push({ t, state });
    }
    return out;
  }, [slot, availability, date, duration, station]);

  const freeCount = times.filter((x) => x.state === 'free').length;
  const kwh = slot ? +(slot.power_kw * (duration / 60) * 0.85).toFixed(1) : 0;
  const cost = slot ? +(kwh * slot.price_per_kwh).toFixed(2) : 0;

  const book = async () => {
    setBusy(true);
    try {
      const r = await api.post('/reservations', {
        slot_id: slotId, start_time: new Date(start).toISOString(), duration_minutes: duration, vehicle_model: vehicle || null,
      });
      setConfirmed(r.data.reservation);
      setStart(null);
      onBooked?.(r.data.reservation);
    } catch (err) {
      toast.error(errorMessage(err));
      onBooked?.(null); // refresh availability after a conflict
    } finally {
      setBusy(false);
    }
  };

  if (!bookable.length) {
    return <div className="card p-6 text-sm text-slate-500">No chargers at this station can be booked right now.</div>;
  }

  return (
    <div className="card overflow-hidden">
      <div className="bg-navy-950 px-5 py-4 text-white">
        <h2 className="flex items-center gap-2 text-lg font-bold"><CalendarCheck className="h-5 w-5 text-volt-400" /> Reserve a charging slot</h2>
        <p className="mt-0.5 text-xs text-slate-400">Pick a charger, a date and a start time. Bookings are confirmed instantly.</p>
      </div>
      <div className="space-y-5 p-5">
        <div>
          <p className="label">Charger</p>
          <div className="grid gap-2">
            {bookable.map((s) => (
              <button key={s.id} type="button" onClick={() => setSlotId(s.id)}
                className={`flex items-center justify-between rounded-xl border-2 px-3 py-2.5 text-left transition ${slotId === s.id ? 'border-volt-400 bg-volt-50' : 'border-slate-200 hover:border-slate-300'}`}>
                <span>
                  <span className="text-sm font-bold">{s.label}</span>
                  <span className="ml-2 text-xs text-slate-500">{s.connector_type} · {s.charger_level} · {s.power_kw} kW</span>
                </span>
                <span className="text-xs font-semibold text-navy-800">{currency(s.price_per_kwh)}/kWh</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="label">Date</p>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {days.map((d) => {
              const key = localDateKey(d);
              return (
                <button key={key} type="button" onClick={() => setDate(key)}
                  className={`flex w-14 shrink-0 flex-col items-center rounded-xl border py-2 text-xs transition ${date === key ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
                  <span className="font-semibold uppercase opacity-70">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                  <span className="font-display text-lg font-bold">{d.getDate()}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="label">Duration</p>
          <div className="flex flex-wrap gap-1.5">
            {DURATIONS.map((m) => (
              <button key={m} type="button" onClick={() => setDuration(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ${duration === m ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-400'}`}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="label !mb-0">Start time</p>
            <span className="text-xs text-slate-500">{freeCount} free</span>
          </div>
          {times.length === 0 ? <p className="text-sm text-slate-500">Station closed for this duration on the selected date.</p> : (
            <div className="grid max-h-52 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-5">
              {times.map(({ t, state }) => (
                <button key={t} type="button" disabled={state !== 'free'} onClick={() => setStart(t)}
                  title={state === 'booked' ? 'Already reserved' : state === 'past' ? 'In the past' : 'Available'}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    start === t ? 'bg-volt-400 text-navy-950 shadow-glow'
                      : state === 'free' ? 'bg-volt-50 text-volt-800 ring-1 ring-volt-200 hover:bg-volt-100'
                        : state === 'booked' ? 'cursor-not-allowed bg-red-50 text-red-300 line-through'
                          : 'cursor-not-allowed bg-slate-50 text-slate-300'}`}>
                  {timeOnly(t)}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex gap-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-volt-200" /> Free</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-red-200" /> Reserved</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-slate-200" /> Past</span>
          </div>
        </div>

        {user?.role === 'driver' && (
          <div>
            <label className="label" htmlFor="vehicle">Vehicle (optional)</label>
            <input id="vehicle" className="input" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="e.g. MG ZS EV" />
          </div>
        )}

        <div className="rounded-2xl bg-slate-50 p-4 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Estimated energy</span><b>{kwh} kWh</b></div>
          <div className="mt-1 flex justify-between"><span className="text-slate-500">Rate</span><b>{currency(slot?.price_per_kwh)}/kWh</b></div>
          <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base"><span className="font-semibold">Estimated cost</span><b className="text-volt-700">{currency(cost)}</b></div>
          <p className="mt-2 flex gap-1.5 text-[11px] text-slate-500"><Info className="h-3.5 w-3.5 shrink-0" /> Estimate assumes 85% of the charger's rated power. Payment is made at the station.</p>
        </div>

        {!user ? (
          <Link to="/login" state={{ from: location.pathname }} className="btn-primary w-full py-3"><LogIn className="h-4 w-4" /> Sign in to reserve</Link>
        ) : user.role !== 'driver' ? (
          <p className="rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-800">Reservations are made with a driver account.</p>
        ) : (
          <button onClick={book} disabled={!start || busy} className="btn-primary w-full py-3">
            {busy ? <Spinner className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
            {start ? `Reserve ${timeOnly(start)} – ${timeOnly(start + duration * 60000)}` : 'Select a start time'}
          </button>
        )}
      </div>

      <Modal open={!!confirmed} onClose={() => setConfirmed(null)} title="Reservation confirmed"
        footer={<>
          <button className="btn-outline" onClick={() => setConfirmed(null)}>Book another</button>
          <button className="btn-primary" onClick={() => navigate('/driver/reservations')}>View my reservations</button>
        </>}>
        {confirmed && (
          <div className="text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-volt-500" />
            <p className="mt-3 text-sm text-slate-500">Booking reference</p>
            <p className="font-mono text-2xl font-bold tracking-wider">{confirmed.reference}</p>
            <div className="mt-5 space-y-2 rounded-2xl bg-slate-50 p-4 text-left text-sm">
              <p className="flex justify-between"><span className="text-slate-500">Station</span><b className="text-right">{confirmed.station_name}</b></p>
              <p className="flex justify-between"><span className="text-slate-500">Charger</span><b>{confirmed.slot_label} · {confirmed.connector_type}</b></p>
              <p className="flex justify-between"><span className="text-slate-500">Starts</span><b>{dateTime(confirmed.start_time)}</b></p>
              <p className="flex justify-between"><span className="text-slate-500"><Clock className="mr-1 inline h-3.5 w-3.5" />Ends</span><b>{timeOnly(confirmed.end_time)}</b></p>
              <p className="flex justify-between"><span className="text-slate-500">Estimated cost</span><b className="text-volt-700">{currency(confirmed.estimated_cost)}</b></p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
