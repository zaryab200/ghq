import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import Logo from './Logo';
import { TEAM } from '../lib/constants';
import { useMeta } from '../hooks/useMeta';

export default function Footer() {
  const { settings } = useMeta();
  return (
    <footer className="bg-navy-950 text-slate-400">
      <div className="container-page grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-md text-sm leading-relaxed">
            ChargeFinder is an interactive EV charging network and location portal. Locate nearby chargers,
            check connector compatibility, see live slot availability and prices, and reserve a charging slot before you arrive.
          </p>
          <p className="mt-4 text-xs text-slate-500">
            Final Year Project · {TEAM.department}, {TEAM.university}. Station data shown is sample data for demonstration.
          </p>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white">Platform</h4>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link className="hover:text-volt-400" to="/map">Find charging stations</Link></li>
            <li><Link className="hover:text-volt-400" to="/register">Create a driver account</Link></li>
            <li><Link className="hover:text-volt-400" to="/register?role=operator">List your station</Link></li>
            <li><Link className="hover:text-volt-400" to="/about">About the project</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-white">Contact</h4>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-volt-400" /> Faisalabad, Punjab, Pakistan</li>
            <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-volt-400" /> {settings.support_email}</li>
            <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-volt-400" /> {settings.support_phone}</li>
            <li><Link className="font-semibold text-volt-400 hover:text-volt-300" to="/contact">Send us a message →</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5">
        <div className="container-page flex flex-col gap-2 py-5 text-xs sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} ChargeFinder. Academic project.</p>
          <p>Map data © OpenStreetMap contributors</p>
        </div>
      </div>
    </footer>
  );
}
