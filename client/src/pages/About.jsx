import { Link } from 'react-router-dom';
import { Target, AlertTriangle, Lightbulb, Layers, GraduationCap, Users, Server, Database, Map, Radio, Code2, ShieldCheck } from 'lucide-react';
import { TEAM } from '../lib/constants';

const objectives = [
  'Provide an interactive map of EV charging stations',
  'Help drivers find nearby charging locations',
  'Display connector types, including Level 2 and DC Fast Charging',
  'Show charging slot availability and pricing',
  'Provide a slot reservation facility',
  'Allow station operators to manage their charging stations',
];

const stack = [
  { icon: Code2, name: 'React.js + Vite', role: 'Responsive single-page frontend with Tailwind CSS' },
  { icon: Server, name: 'Node.js + Express', role: 'REST API with JWT authentication and role-based access' },
  { icon: Database, name: 'PostgreSQL + PostGIS', role: 'Relational + spatial database for distance and radius queries' },
  { icon: Radio, name: 'Socket.io', role: 'Real-time availability between operators and drivers' },
  { icon: Map, name: 'Leaflet + OpenStreetMap', role: 'Interactive map with open, key-free map tiles' },
  { icon: ShieldCheck, name: 'Security', role: 'bcrypt hashing, JWT, validation, rate limiting, Helmet headers' },
];

export default function About() {
  return (
    <div>
      <section className="relative overflow-hidden bg-navy-950 py-20 text-white">
        <div className="grid-bg absolute inset-0" />
        <div className="container-page relative max-w-4xl">
          <p className="text-sm font-bold uppercase tracking-wider text-volt-400">About ChargeFinder</p>
          <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">Interactive EV Charging Network & Location Portal</h1>
          <p className="mt-5 text-lg text-slate-300">
            A web platform that helps electric vehicle drivers locate nearby charging stations through an interactive map,
            check connector types, availability and prices, and reserve charging slots, while operators manage their stations in one place.
          </p>
        </div>
      </section>

      <section className="container-page grid gap-6 py-16 md:grid-cols-2">
        <div className="card p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-red-100 text-red-600"><AlertTriangle className="h-5 w-5" /></span>
          <h2 className="mt-4 text-xl font-bold">The problem</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            EV drivers face range anxiety because charging points are fragmented, unmapped and often unverified across urban and highway routes.
            They lack clear, real-time information about connector compatibility and slot availability, and existing maps rarely allow
            reserving a charger in advance.
          </p>
        </div>
        <div className="card p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-volt-100 text-volt-700"><Lightbulb className="h-5 w-5" /></span>
          <h2 className="mt-4 text-xl font-bold">Our solution</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            ChargeFinder provides a centralized, interactive map to discover stations, check plug types, live slot status and pricing,
            and reserve an available slot. Operators get a dashboard to manage stations, chargers, rates and bookings; administrators oversee the platform.
          </p>
        </div>
        <div className="card p-7 md:col-span-2">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy-100 text-navy-700"><Target className="h-5 w-5" /></span>
            <h2 className="text-xl font-bold">Project objectives</h2>
          </div>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {objectives.map((o, i) => (
              <li key={o} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-volt-400 text-xs font-bold text-navy-950">{i + 1}</span>{o}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="container-page">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy-950 text-volt-400"><Layers className="h-5 w-5" /></span>
            <h2 className="text-2xl font-bold">Technology & architecture</h2>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stack.map((s) => (
              <div key={s.name} className="rounded-2xl border border-slate-200 p-5">
                <s.icon className="h-6 w-6 text-volt-600" />
                <p className="mt-3 font-bold">{s.name}</p>
                <p className="mt-1 text-sm text-slate-500">{s.role}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 overflow-x-auto rounded-2xl bg-navy-950 p-6 font-mono text-xs leading-relaxed text-slate-300 sm:text-sm">
            <pre>{`  Drivers / Operators / Admins (browser)
              │  HTTPS (REST)      │  WebSocket (Socket.io)
              ▼                    ▼
     ┌──────────────────────────────────────────┐
     │   React SPA  →  Node.js / Express API    │
     │   JWT auth · RBAC · validation · jobs    │
     └──────────────────────┬───────────────────┘
                            │  SQL + spatial queries
                            ▼
              PostgreSQL 16  +  PostGIS 3`}</pre>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="card overflow-hidden">
          <div className="grid md:grid-cols-[1fr_1.3fr]">
            <div className="bg-navy-950 p-8 text-white">
              <GraduationCap className="h-8 w-8 text-volt-400" />
              <h2 className="mt-4 text-2xl font-bold">Final Year Project</h2>
              <p className="mt-2 text-sm text-slate-300">{TEAM.program}</p>
              <p className="mt-1 text-sm text-slate-300">{TEAM.department}</p>
              <p className="mt-1 text-sm text-slate-300">{TEAM.university}</p>
              <p className="mt-6 text-xs uppercase tracking-wider text-slate-500">Supervisor</p>
              <p className="font-semibold">{TEAM.supervisor}</p>
            </div>
            <div className="p-8">
              <div className="flex items-center gap-2"><Users className="h-5 w-5 text-volt-600" /><h3 className="text-lg font-bold">Project team</h3></div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {TEAM.members.map((m) => (
                  <div key={m.reg} className="rounded-2xl border border-slate-200 p-5">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-volt-100 font-display text-lg font-bold text-volt-800">{m.name.split(' ').map((s) => s[0]).slice(0, 2).join('')}</span>
                    <p className="mt-3 font-bold">{m.name}</p>
                    <p className="text-sm text-slate-500">Roll no. {m.roll}</p>
                    <p className="text-xs text-slate-400">{m.reg}</p>
                  </div>
                ))}
              </div>
              <p className="mt-6 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                All charging stations, operators, prices and reviews in this deployment are <b>sample data</b> created for demonstration and do not describe real facilities.
              </p>
              <Link to="/contact" className="btn-dark mt-6">Contact the team</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
