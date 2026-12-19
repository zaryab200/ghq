import { useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { LogOut, Menu, X, Map as MapIcon } from 'lucide-react';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { initials } from '../lib/format';
import { StatusBadge } from './ui';

export default function DashboardLayout({ nav, title }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5"><Logo /></div>
      <p className="px-5 pb-2 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</p>
      <nav className="flex-1 space-y-1 px-3">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              isActive ? 'bg-volt-400 text-navy-950 shadow-glow' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
            <item.icon className="h-[18px] w-[18px]" /> {item.label}
            {item.badge ? <span className="ml-auto rounded-full bg-amber-400 px-2 text-[11px] font-bold text-navy-950">{item.badge}</span> : null}
          </NavLink>
        ))}
        <Link to="/map" className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-400 hover:bg-white/5 hover:text-white">
          <MapIcon className="h-[18px] w-[18px]" /> Public map
        </Link>
      </nav>
      <div className="m-3 rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-volt-400 text-sm font-bold text-navy-950">{initials(user?.full_name)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-400">{user?.company_name || user?.email}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <StatusBadge status={user?.role} />
          <button onClick={() => { logout(); navigate('/'); }} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-navy-950 animate-fade-up">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <span className="font-display font-bold">{title}</span>
          {open && <X className="hidden" />}
        </header>
        <main className="container-page py-6 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
