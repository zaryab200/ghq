import { useState } from 'react';
import toast from 'react-hot-toast';
import { Trash2, Star } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StarRating, ConfirmDialog } from '../../components/ui';
import { dateOnly } from '../../lib/format';

export default function AdminReviews() {
  const { data, loading, error, reload } = useApi('/admin/reviews');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/admin/reviews/${del.id}`); toast.success('Review removed'); setDel(null); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <div>
      <PageHeader title="Review moderation" subtitle="Remove reviews that break the platform guidelines" />
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.reviews.length === 0 ? <EmptyState icon={Star} title="No reviews" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Station</th><th>Author</th><th>Rating</th><th>Comment</th><th>Date</th><th /></tr></thead>
            <tbody>{data.reviews.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.station_name}</td><td>{r.author_name}</td>
                <td><StarRating value={r.rating} size="h-3.5 w-3.5" /></td>
                <td className="max-w-md text-xs text-slate-600">{r.comment || <span className="text-slate-400">—</span>}</td>
                <td className="whitespace-nowrap text-xs">{dateOnly(r.created_at)}</td>
                <td className="text-right"><button className="btn-ghost btn-sm text-red-600" onClick={() => setDel(r)} aria-label="Remove review"><Trash2 className="h-3.5 w-3.5" /></button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} busy={busy} danger confirmLabel="Remove review"
        title="Remove this review?" message={del ? `${del.author_name}'s ${del.rating}-star review of ${del.station_name}.` : ''} />
    </div>
  );
}
