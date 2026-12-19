import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

export default function Logo({ dark = false, to = '/' }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-2.5" aria-label="ChargeFinder home">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-volt-400 text-navy-950 shadow-glow transition group-hover:rotate-6">
        <Zap className="h-5 w-5" strokeWidth={2.6} fill="currentColor" />
      </span>
      <span className={`font-display text-lg font-extrabold tracking-tight ${dark ? 'text-navy-900' : 'text-white'}`}>
        Charge<span className="text-volt-400">Finder</span>
      </span>
    </Link>
  );
}
