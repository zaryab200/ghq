import { Link } from 'react-router-dom';
import { PlugZap } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-navy-950 text-volt-400"><PlugZap className="h-8 w-8" /></span>
      <h1 className="mt-6 text-4xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-slate-500">This page seems to be unplugged. Let's get you back on the road.</p>
      <div className="mt-6 flex gap-3"><Link to="/" className="btn-dark">Home</Link><Link to="/map" className="btn-primary">Find stations</Link></div>
    </div>
  );
}
