import { useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquare, Trash2, Store } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { dateOnly, initials } from '../lib/format';
import { StarRating, Spinner, EmptyState } from './ui';

export default function ReviewSection({ station, reviews, onChange }) {
  const { user } = useAuth();
  const mine = reviews.find((r) => r.user_id === user?.id);
  const [rating, setRating] = useState(mine?.rating || 0);
  const [comment, setComment] = useState(mine?.comment || '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: station.rating_distribution?.find((d) => d.rating === n)?.count || 0 }));
  const total = dist.reduce((a, d) => a + d.count, 0);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return toast.error('Choose a star rating');
    setBusy(true);
    try {
      await api.post(`/stations/${station.id}/reviews`, { rating, comment });
      toast.success(mine ? 'Review updated' : 'Thanks for your review!');
      setEditing(false);
      onChange();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/stations/${station.id}/reviews/mine`);
      toast.success('Review deleted');
      setRating(0); setComment('');
      onChange();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };

  const showForm = user?.role === 'driver' && (!mine || editing);

  return (
    <section id="reviews" className="card scroll-mt-20 p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><MessageSquare className="h-5 w-5 text-volt-600" /> Reviews & ratings</h2>
      <div className="mt-5 grid gap-6 sm:grid-cols-[180px_1fr]">
        <div className="text-center sm:text-left">
          <p className="font-display text-5xl font-extrabold">{station.avg_rating || '–'}</p>
          <StarRating value={station.avg_rating} className="mt-1" />
          <p className="mt-1 text-xs text-slate-500">{station.review_count} review{station.review_count === 1 ? '' : 's'}</p>
        </div>
        <div className="space-y-1.5">
          {dist.map((d) => (
            <div key={d.n} className="flex items-center gap-2 text-xs">
              <span className="w-3 font-semibold">{d.n}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${total ? (d.count / total) * 100 : 0}%` }} />
              </div>
              <span className="w-6 text-right text-slate-500">{d.count}</span>
            </div>
          ))}
        </div>
      </div>

      {showForm && (
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm font-semibold">{mine ? 'Edit your review' : 'Rate this station'}</p>
          <p className="text-xs text-slate-500">You can review a station after a charging session there.</p>
          <StarRating value={rating} onChange={setRating} size="h-7 w-7" className="mt-2" />
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000}
            className="input mt-3" placeholder="How was the charging experience?" />
          <div className="mt-3 flex gap-2">
            <button className="btn-primary btn-sm" disabled={busy}>{busy && <Spinner className="h-3.5 w-3.5" />} {mine ? 'Save changes' : 'Submit review'}</button>
            {editing && <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>}
          </div>
        </form>
      )}

      <div className="mt-6 space-y-4">
        {reviews.length === 0 ? <EmptyState icon={MessageSquare} title="No reviews yet" text="Be the first driver to rate this station after charging here." /> : reviews.map((r) => (
          <article key={r.id} className="border-t border-slate-100 pt-4 first:border-0 first:pt-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-100 text-xs font-bold text-navy-700">{initials(r.author_name)}</span>
                <div>
                  <p className="text-sm font-semibold">{r.author_name}{r.user_id === user?.id && <span className="ml-2 text-xs font-normal text-volt-700">(you)</span>}</p>
                  <p className="text-xs text-slate-400">{dateOnly(r.created_at)}</p>
                </div>
              </div>
              <StarRating value={r.rating} size="h-3.5 w-3.5" />
            </div>
            {r.comment && <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.comment}</p>}
            {r.operator_reply && (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-navy-700"><Store className="h-3.5 w-3.5" /> Response from the operator</p>
                <p className="mt-1 text-slate-600">{r.operator_reply}</p>
              </div>
            )}
            {r.user_id === user?.id && !editing && (
              <div className="mt-2 flex gap-2">
                <button className="btn-ghost btn-sm" onClick={() => { setRating(r.rating); setComment(r.comment || ''); setEditing(true); }}>Edit</button>
                <button className="btn-ghost btn-sm text-red-600" onClick={remove} disabled={busy}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
