import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { PageHeader, LoadingBlock, EmptyState, StarRating, ErrorBlock } from '../../components/ui';
import { dateOnly } from '../../lib/format';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

/** Lists the driver's reviews and completed stations still waiting for a rating. */
export default function DriverReviews() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi('/reservations/mine', { params: { status: 'completed' } });
  const [reviews, setReviews] = useState(null);

  useEffect(() => {
    if (!data) return;
    const stationIds = [...new Set(data.reservations.map((r) => r.station_id))];
    Promise.all(stationIds.map((id) => api.get(`/stations/${id}/reviews`).then((r) => r.data.reviews).catch(() => [])))
      .then((lists) => setReviews(lists.flat().filter((r) => r.user_id === user.id)));
  }, [data, user.id]);

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const pending = [...new Map(data.reservations.filter((r) => !r.reviewed).map((r) => [r.station_id, r])).values()];

  return (
    <div>
      <PageHeader title="My reviews" subtitle="Rate stations where you have charged to help other drivers" />
      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Waiting for your rating</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {pending.map((r) => (
              <div key={r.station_id} className="card flex items-center justify-between gap-3 p-4">
                <div><p className="font-semibold">{r.station_name}</p><p className="text-xs text-slate-500">Charged on {dateOnly(r.start_time)}</p></div>
                <Link to={`/stations/${r.station_id}`} className="btn-primary btn-sm"><Star className="h-3.5 w-3.5" /> Rate</Link>
              </div>
            ))}
          </div>
        </section>
      )}
      <h2 className="mb-3 text-lg font-bold">Your reviews</h2>
      {!reviews ? <LoadingBlock /> : reviews.length === 0 ? <EmptyState icon={Star} title="No reviews yet" text="After a charging session, rate the station from its page." /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {reviews.map((r) => {
            const st = data.reservations.find((x) => x.station_id === r.station_id);
            return (
              <div key={r.id} className="card p-5">
                <div className="flex items-center justify-between"><Link to={`/stations/${r.station_id}`} className="font-semibold hover:text-volt-700">{st?.station_name}</Link><StarRating value={r.rating} /></div>
                {r.comment && <p className="mt-2 text-sm text-slate-600">{r.comment}</p>}
                {r.operator_reply && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><b>Operator:</b> {r.operator_reply}</p>}
                <p className="mt-2 text-xs text-slate-400">{dateOnly(r.updated_at)}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
