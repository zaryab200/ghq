import { useState, lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, MapPin, PlugZap, CalendarCheck, Activity, Gauge, ShieldCheck, Building2, ArrowRight, Zap, Clock, Star,
  BatteryCharging, LocateFixed, Wallet, CheckCircle2,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { number } from '../lib/format';
import StationCard from '../components/StationCard';
import { useAuth, dashboardPath } from '../context/AuthContext';

const StationMap = lazy(() => import('../components/StationMap'));

const features = [
  { icon: MapPin, title: 'Interactive charging map', text: 'Every station on a live OpenStreetMap view with colour-coded pins showing how many chargers are free right now.' },
  { icon: LocateFixed, title: 'Nearby station locator', text: 'Use your location to find the closest chargers, sorted by real geospatial distance computed with PostGIS.' },
  { icon: PlugZap, title: 'Connector & level filters', text: 'Filter by Type 2, CCS2, CHAdeMO, GB/T or Type 1, and by Level 2 (AC) or DC Fast Charging.' },
  { icon: Activity, title: 'Real-time availability', text: 'Slot status updates instantly over WebSockets when an operator changes a charger or a driver books one.' },
  { icon: CalendarCheck, title: 'Guaranteed reservations', text: 'Book a charger for a time window. Double-booking is impossible: the database itself rejects overlaps.' },
  { icon: Wallet, title: 'Transparent pricing', text: 'See the rate per kWh for every charger and an estimated session cost before you confirm.' },
];

const steps = [
  { n: '01', title: 'Locate', text: 'Open the map or share your location to see charging stations around you.', icon: MapPin },
  { n: '02', title: 'Check', text: 'Compare connectors, power, live availability, prices and driver ratings.', icon: Gauge },
  { n: '03', title: 'Reserve', text: 'Pick a charger and a time slot. Your booking is confirmed instantly.', icon: CalendarCheck },
];

export default function Home() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: stats } = useApi('/stats');
  const { data: list } = useApi('/stations', { params: { sort: 'rating', limit: 100 } });
  const stations = list?.stations || [];

  const submit = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/map?q=${encodeURIComponent(q.trim())}` : '/map');
  };

  return (
    <div className="-mt-16">
      {/* HERO */}
      <section className="relative overflow-hidden bg-navy-950 pb-20 pt-32 text-white sm:pt-36">
        <div className="grid-bg absolute inset-0" />
        <div className="absolute -left-40 top-20 h-96 w-96 rounded-full bg-volt-400/20 blur-[120px]" />
        <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-sky-500/20 blur-[120px]" />
        <div className="container-page relative grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-volt-400/30 bg-volt-400/10 px-3 py-1 text-xs font-semibold text-volt-300">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-volt-400" /><span className="relative inline-flex h-2 w-2 rounded-full bg-volt-400" /></span>
              Live availability across Faisalabad
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">
              Find, check & reserve <span className="bg-gradient-to-r from-volt-300 to-volt-500 bg-clip-text text-transparent">EV charging</span> in seconds.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              ChargeFinder brings station discovery, connector compatibility, live slot status, pricing and advance booking
              into one portal, so range anxiety never decides your route.
            </p>
            <form onSubmit={submit} className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-2 backdrop-blur sm:flex-row">
              <div className="flex flex-1 items-center gap-2 px-3">
                <Search className="h-5 w-5 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search an area, road or station…"
                  className="w-full bg-transparent py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none" aria-label="Search stations" />
              </div>
              <button className="btn-primary px-6 py-3">Find chargers <ArrowRight className="h-4 w-4" /></button>
            </form>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-volt-400" /> Level 2 & DC Fast</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-volt-400" /> No double bookings</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-volt-400" /> Free for drivers</span>
            </div>
          </div>

          <div className="relative animate-fade-up [animation-delay:.15s]">
            <div className="card-dark overflow-hidden p-2 shadow-2xl shadow-black/40">
              <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-400">
                <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-volt-400" /> {stations.length} stations live</span>
                <Link to="/map" className="font-semibold text-volt-400 hover:text-volt-300">Open full map →</Link>
              </div>
              <div className="h-[340px] overflow-hidden rounded-xl sm:h-[400px]">
                <Suspense fallback={<div className="h-full w-full animate-pulse bg-navy-800" />}>
                  <StationMap stations={stations} fitToStations scrollWheelZoom={false} />
                </Suspense>
              </div>
            </div>
            <div className="absolute -bottom-6 -left-4 hidden rounded-2xl border border-white/10 bg-navy-900/90 p-4 shadow-xl backdrop-blur sm:block">
              <p className="text-xs text-slate-400">Chargers free right now</p>
              <p className="font-display text-2xl font-bold text-volt-400">
                {number(stations.reduce((a, s) => a + s.available_slots, 0))}<span className="text-sm text-slate-400"> / {number(stats?.chargers)}</span>
              </p>
            </div>
          </div>
        </div>

        {/* stats */}
        <div className="container-page relative mt-20 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: 'Charging stations', value: stats?.stations, icon: Building2 },
            { label: 'Bookable chargers', value: stats?.chargers, icon: BatteryCharging },
            { label: 'Reservations made', value: stats?.reservations, icon: CalendarCheck },
            { label: 'Average rating', value: stats?.avg_rating, icon: Star },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[.03] p-5">
              <s.icon className="h-5 w-5 text-volt-400" />
              <p className="mt-3 font-display text-3xl font-bold">{s.value ?? '–'}</p>
              <p className="text-sm text-slate-400">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="container-page relative mt-4 text-xs text-slate-500">
          Figures are calculated live from the ChargeFinder database. Station listings are sample data for demonstration.
        </p>
      </section>

      {/* HOW IT WORKS */}
      <section className="bg-white py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-volt-600">How it works</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Locate. Check. Reserve.</h2>
            <p className="mt-3 text-slate-500">Three steps from range anxiety to a guaranteed charger.</p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="relative rounded-3xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-7">
                <span className="font-display text-5xl font-extrabold text-slate-100">{s.n}</span>
                <span className="absolute right-7 top-7 grid h-12 w-12 place-items-center rounded-2xl bg-navy-950 text-volt-400"><s.icon className="h-6 w-6" /></span>
                <h3 className="mt-2 text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="bg-slate-50 py-20">
        <div className="container-page">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-wider text-volt-600">Platform features</p>
              <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Everything an EV driver needs before plugging in</h2>
            </div>
            <Link to="/map" className="btn-dark self-start md:self-auto">Explore the map <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="card group p-6 transition hover:-translate-y-1 hover:shadow-glow">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-volt-100 text-volt-700 transition group-hover:bg-volt-400 group-hover:text-navy-950"><f.icon className="h-6 w-6" /></span>
                <h3 className="mt-5 text-lg font-bold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CHARGER TYPES */}
      <section className="bg-white py-20">
        <div className="container-page grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-volt-600">Charger levels</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Know exactly what you're plugging into</h2>
            <p className="mt-4 text-slate-500">Each charger lists its connector, power output, level and rate, so you only drive to chargers your vehicle supports.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-3xl border border-sky-200 bg-sky-50 p-6">
              <span className="badge bg-white text-sky-800 ring-1 ring-sky-200">Level 2 · AC</span>
              <p className="mt-4 font-display text-3xl font-bold text-navy-900">7–22 kW</p>
              <p className="mt-2 text-sm text-slate-600">Type 2 and Type 1 connectors. Ideal while shopping, working or dining.</p>
              <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-sky-800"><Clock className="h-4 w-4" /> 3–8 hours for a full charge</p>
            </div>
            <div className="rounded-3xl bg-navy-950 p-6 text-white">
              <span className="badge bg-volt-400 text-navy-950">DC Fast Charging</span>
              <p className="mt-4 font-display text-3xl font-bold">50–180 kW</p>
              <p className="mt-2 text-sm text-slate-300">CCS2, CHAdeMO and GB/T connectors. Built for highways and quick top-ups.</p>
              <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-volt-400"><Zap className="h-4 w-4" /> 20–80% in about 30–45 minutes</p>
            </div>
          </div>
        </div>
      </section>

      {/* TOP STATIONS */}
      {stations.length > 0 && (
        <section className="bg-slate-50 py-20">
          <div className="container-page">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-volt-600">Top rated</p>
                <h2 className="mt-2 text-3xl font-bold">Popular charging stations</h2>
              </div>
              <Link to="/map" className="hidden text-sm font-bold text-volt-700 hover:underline sm:block">View all stations →</Link>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {stations.slice(0, 6).map((s) => <StationCard key={s.id} station={s} />)}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="bg-white py-20">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-[2rem] bg-navy-950 px-6 py-14 text-white sm:px-14">
            <div className="grid-bg absolute inset-0" />
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-volt-400/25 blur-[90px]" />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <h2 className="text-3xl font-bold sm:text-4xl">Own or manage a charging station?</h2>
                <p className="mt-3 max-w-xl text-slate-300">
                  List your stations, set power and pricing per charger, update availability in real time and manage every booking from the operator dashboard.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                {user ? (
                  <Link to={dashboardPath(user)} className="btn-primary px-6 py-3">Go to dashboard <ArrowRight className="h-4 w-4" /></Link>
                ) : (
                  <>
                    <Link to="/register?role=operator" className="btn-primary px-6 py-3"><ShieldCheck className="h-4 w-4" /> Become an operator</Link>
                    <Link to="/register" className="btn border border-white/20 px-6 py-3 text-white hover:bg-white/10">I'm a driver</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
