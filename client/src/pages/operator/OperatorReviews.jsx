import { useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquare, Reply } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StarRating, Spinner } from '../../components/ui';
import { dateOnly } from '../../lib/format';

function ReviewItem({ r, onSaved }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(r.operator_reply || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api.patch(`/operator/reviews/${r.id}/reply`, { reply: text }); toast.success('Reply saved'); setOpen(false); onSaved(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-semibold">{r.author_name}</p><p className="text-xs text-slate-500">{r.station_name} · {dateOnly(r.created_at)}</p></div>
        <StarRating value={r.rating} />
      </div>
      {r.comment && <p className="mt-3 text-sm text-slate-600">{r.comment}</p>}
      {r.operator_reply && !open && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><p className="text-xs font-semibold text-navy-700">Your reply</p><p className="text-slate-600">{r.operator_reply}</p></div>}
      {open ? (
        <div className="mt-3 space-y-2">
          <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a public reply…" />
          <div className="flex gap-2"><button className="btn-primary btn-sm" onClick={save} disabled={busy}>{busy && <Spinner className="h-3.5 w-3.5" />} Publish reply</button>
            <button className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      ) : <button className="btn-ghost btn-sm mt-2" onClick={() => setOpen(true)}><Reply className="h-3.5 w-3.5" /> {r.operator_reply ? 'Edit reply' : 'Reply'}</button>}
    </div>
  );
}

export default function OperatorReviews() {
  const { data, loading, error, reload } = useApi('/operator/reviews');
  useSocketEvent('review:created', reload);
  return (
    <div>
      <PageHeader title="Reviews" subtitle="What drivers say about your stations" />
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.reviews.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No reviews yet" text="Drivers can rate your stations after charging there." />
      ) : <div className="grid gap-4 lg:grid-cols-2">{data.reviews.map((r) => <ReviewItem key={r.id} r={r} onSaved={reload} />)}</div>}
    </div>
  );
}
