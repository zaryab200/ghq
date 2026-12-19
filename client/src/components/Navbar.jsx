import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LayoutDashboard, LogOut, MapPin } from 'lucide-react';
import Logo from './Logo';
import { useAuth, dashboardPath } from '../context/AuthContext';
import { initials } from '../lib/format';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/map', label: 'Find Stations' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export default function Navbar({ transparent = false }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const solid = !transparent || scrolled || open;
  const linkCls = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? 'text-volt-400' : 'text-slate-300 hover:text-white'}`;

  return (
    <header className={`sticky top-0 z-[500] transition-colors duration-300 ${solid ? 'border-b border-white/10 bg-navy-950/95 backdrop-blur' : 'bg-transparent'}`}>
      <nav className="container-page flex h-16 items-center justify-between">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>)}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Link to={dashboardPath(user)} className="btn-primary btn-sm !py-2">
                <LayoutDashboard className="h-4 w-4" /> Dashboard
              </Link>
              <span title={user.email} className="grid h-9 w-9 place-items-center rounded-full bg-navy-700 text-xs font-bold text-white ring-2 ring-white/10">
                {initials(user.full_name)}
              </span>
              <button onClick={() => { logout(); navigate('/'); }} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white" aria-label="Sign out" title="Sign out">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 hover:text-white">Sign in</Link>
              <Link to="/register" className="btn-primary btn-sm !py-2">Get started</Link>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-white md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </nav>
      {open && (
        <div className="border-t border-white/10 bg-navy-950 md:hidden">
          <div className="container-page flex flex-col gap-1 py-4">
            {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>)}
            <div className="mt-3 flex gap-2 border-t border-white/10 pt-4">
              {user ? (
                <>
                  <Link to={dashboardPath(user)} className="btn-primary flex-1"><LayoutDashboard className="h-4 w-4" /> Dashboard</Link>
                  <button onClick={() => { logout(); navigate('/'); }} className="btn border border-white/20 text-white">Sign out</button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn flex-1 border border-white/20 text-white">Sign in</Link>
                  <Link to="/register" className="btn-primary flex-1">Get started</Link>
                </>
              )}
            </div>
            <Link to="/map" className="mt-2 inline-flex items-center gap-2 text-sm text-slate-400"><MapPin className="h-4 w-4" /> Open the charging map</Link>
          </div>
        </div>
      )}
    </header>
  );
}
