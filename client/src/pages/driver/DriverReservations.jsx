import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, Tabs } from '../../components/ui';
import ReservationCard from './ReservationCard';
import CancelDialog from './CancelDialog';

export default function DriverReservations() {
  const [scope, setScope] = useState('upcoming');
  const { data, loading, error, reload } = useApi('/reservations/mine', { params: { scope } });
  const [cancel, setCancel] = useState(null);
  const navigate = useNavigate();
  useSocketEvent('reservation:updated', reload);

  return (
    <div>
      <PageHeader title="My reservations" subtitle="Upcoming bookings and your full charging history"
        actions={<Link to="/map" className="btn-primary">New reservation</Link>} />
      <Tabs value={scope} onChange={setScope} tabs={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'History' }, { value: 'all', label: 'All' }]} />
      <div className="mt-5 space-y-3">
        {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} />
          : data.reservations.length === 0 ? (
            <EmptyState icon={CalendarCheck} title={scope === 'upcoming' ? 'No upcoming reservations' : 'No reservations yet'}
              text="Reserve a charger from any station page." action={<Link to="/map" className="btn-primary btn-sm">Find a station</Link>} />
          ) : data.reservations.map((r) => (
            <ReservationCard key={r.id} r={r} onCancel={setCancel} onReview={(x) => navigate(`/stations/${x.station_id}#reviews`)} />
          ))}
      </div>
      <CancelDialog reservation={cancel} onClose={() => setCancel(null)} onDone={reload} />
    </div>
  );
}
