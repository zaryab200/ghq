import { useState } from 'react';
import toast from 'react-hot-toast';
import { Inbox, Trash2, Mail, CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, ConfirmDialog } from '../../components/ui';
import { dateTime } from '../../lib/format';

export default function AdminMessages() {
  const { data, loading, error, reload } = useApi('/admin/messages');
  const [open, setOpen] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  useSocketEvent('contact:new', reload);

  const setStatus = async (m, status) => {
    try { await api.patch(`/admin/messages/${m.id}`, { status }); reload(); } catch (err) { toast.error(errorMessage(err)); }
  };
  const expand = (m) => { setOpen(open === m.id ? null : m.id); if (m.status === 'new') setStatus(m, 'read'); };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/admin/messages/${del.id}`); toast.success('Message deleted'); setDel(null); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Contact messages" subtitle="Messages sent from the public contact form" />
      {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.messages.length === 0 ? <EmptyState icon={Inbox} title="Inbox is empty" /> : (
        <div className="space-y-3">
          {data.messages.map((m) => (
            <div key={m.id} className={`card overflow-hidden ${m.status === 'new' ? 'ring-2 ring-sky-200' : ''}`}>
              <button onClick={() => expand(m)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
                <div className="min-w-0"><p className={`truncate ${m.status === 'new' ? 'font-bold' : 'font-medium'}`}>{m.subject}</p>
                  <p className="truncate text-xs text-slate-500">{m.name} · {m.email} · {dateTime(m.created_at)}</p></div>
                <StatusBadge status={m.status} />
              </button>
              {open === m.id && (
                <div className="border-t border-slate-100 px-5 py-4">
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{m.message}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`} className="btn-dark btn-sm"><Mail className="h-3.5 w-3.5" /> Reply by e-mail</a>
                    {m.status !== 'resolved' && <button className="btn-outline btn-sm" onClick={() => setStatus(m, 'resolved')}><CheckCircle2 className="h-3.5 w-3.5" /> Mark resolved</button>}
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => setDel(m)}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} busy={busy} danger confirmLabel="Delete" title="Delete message?" message={del?.subject} />
    </div>
  );
}
