import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, History, Wallet, Zap, MapPin, ArrowRight } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, StatCard, LoadingBlock, ErrorBlock, EmptyState } from '../../components/ui';
import { currency, number } from '../../lib/format';
import ReservationCard from './ReservationCard';
import CancelDialog from './CancelDialog';
import StationCard from '../../components/StationCard';

export default function DriverOverview() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi('/reservations/mine');
  const { data: nearby } = useApi('/stations', { params: { available: 'true', sort: 'rating', limit: 3 } });
  const [cancel, setCancel] = useState(null);
  useSocketEvent('reservation:updated', reload);

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const all = data.reservations;
  const upcoming = all.filter((r) => r.status === 'confirmed' && new Date(r.end_time) > new Date()).sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  const completed = all.filter((r) => r.status === 'completed');
  const spent = completed.reduce((a, r) => a + r.estimated_cost, 0);
  const energy = completed.reduce((a, r) => a + r.estimated_kwh, 0);

  return (
    <div>
      <PageHeader title={`Hello, ${user.full_name.split(' ')[0]} 👋`} subtitle={user.vehicle_model ? `Driving a ${user.vehicle_model}` : 'Welcome to your driver dashboard'}
        actions={<Link to="/map" className="btn-primary"><MapPin className="h-4 w-4" /> Find a charger</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={CalendarCheck} label="Upcoming reservations" value={upcoming.length} tone="sky" />
        <StatCard icon={History} label="Completed sessions" value={completed.length} tone="volt" />
        <StatCard icon={Zap} label="Energy charged" value={`${number(energy, 1)} kWh`} tone="amber" hint="Estimated" />
        <StatCard icon={Wallet} label="Total spent" value={currency(spent)} tone="violet" hint="Estimated" />
      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-[1.6fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Upcoming reservations</h2>
            <Link to="/driver/reservations" className="text-sm font-semibold text-volt-700 hover:underline">View all</Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No upcoming reservations" text="Find a nearby station and reserve a charging slot before you arrive."
              action={<Link to="/map" className="btn-primary btn-sm">Open the map <ArrowRight className="h-3.5 w-3.5" /></Link>} />
          ) : <div className="space-y-3">{upcoming.slice(0, 3).map((r) => <ReservationCard key={r.id} r={r} onCancel={setCancel} />)}</div>}
        </section>
        <section>
          <h2 className="mb-3 text-lg font-bold">Available now</h2>
          <div className="space-y-3">{nearby?.stations.map((s) => <StationCard key={s.id} station={s} compact />)}</div>
        </section>
      </div>
      <CancelDialog reservation={cancel} onClose={() => setCancel(null)} onDone={reload} />
    </div>
  );
}
