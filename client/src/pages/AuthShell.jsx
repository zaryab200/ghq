import { Zap, MapPin, CalendarCheck, Activity } from 'lucide-react';

/** Two-column frame shared by the login and registration pages. */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="grid-bg absolute inset-0" />
        <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-volt-400/25 blur-[110px]" />
        <div className="relative">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-volt-400 text-navy-950 shadow-glow"><Zap className="h-7 w-7" fill="currentColor" /></span>
          <h2 className="mt-8 max-w-md text-4xl font-extrabold leading-tight">Charge smarter across Faisalabad.</h2>
          <p className="mt-4 max-w-md text-slate-300">One account to locate chargers, check live availability and reserve your slot before you arrive.</p>
        </div>
        <ul className="relative space-y-4 text-sm text-slate-300">
          {[[MapPin, 'Interactive map of charging stations'], [Activity, 'Real-time available / occupied status'], [CalendarCheck, 'Reserve a charger with guaranteed time slots']].map(([I, t]) => (
            <li key={t} className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-volt-400"><I className="h-4 w-4" /></span>{t}</li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md animate-fade-up">
          <h1 className="text-3xl font-bold">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
