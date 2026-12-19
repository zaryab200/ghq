import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, XCircle, ShieldCheck, Building2, Phone, Mail, RotateCcw } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { useSocketEvent } from '../../hooks/useSocket';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyState, StatusBadge, Tabs, ConfirmDialog } from '../../components/ui';
import { dateOnly } from '../../lib/format';

export default function AdminOperators() {
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useApi('/admin/operators', { params: status ? { status } : {} });
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useSocketEvent('operator:registered', reload);

  const apply = async () => {
    setBusy(true);
    try {
      await api.patch(`/admin/operators/${decision.o.id}`, { status: decision.status, rejection_reason: reason || null });
      toast.success(`${decision.o.company_name} ${decision.status}`); setDecision(null); setReason(''); reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Operator accounts" subtitle="Approve, reject and monitor charging station operators" />
      <Tabs value={status} onChange={setStatus} tabs={[{ value: '', label: 'All' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
      <div className="mt-5">
        {loading && !data ? <LoadingBlock /> : error ? <ErrorBlock message={error} onRetry={reload} /> : data.operators.length === 0 ? <EmptyState icon={ShieldCheck} title="No operators in this list" /> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {data.operators.map((o) => (
              <div key={o.id} className={`card p-5 ${o.status === 'pending' ? 'ring-2 ring-amber-300' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-100 text-violet-700"><Building2 className="h-5 w-5" /></span>
                    <div><p className="font-display font-bold">{o.company_name}</p><p className="text-xs text-slate-500">{o.full_name} · applied {dateOnly(o.created_at)}</p></div>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <div className="mt-4 grid gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                  <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{o.email}</p>
                  <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{o.business_phone || o.phone || '—'}</p>
                  <p>Reg. no: <b>{o.business_reg_no || '—'}</b></p>
                  <p>Stations: <b>{o.station_count}</b> · Chargers: <b>{o.slot_count}</b></p>
                  {o.address && <p className="sm:col-span-2">Address: {o.address}</p>}
                  {o.reviewed_by_name && <p className="text-slate-400 sm:col-span-2">Reviewed by {o.reviewed_by_name} on {dateOnly(o.reviewed_at)}</p>}
                  {o.rejection_reason && <p className="text-red-600 sm:col-span-2">Reason: {o.rejection_reason}</p>}
                  {o.account_status === 'suspended' && <p className="font-semibold text-red-600">Account suspended</p>}
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  {o.status !== 'approved' && <button className="btn-primary btn-sm" onClick={() => setDecision({ o, status: 'approved' })}><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>}
                  {o.status !== 'rejected' && <button className="btn-sm btn border border-red-200 text-red-600 hover:bg-red-50" onClick={() => setDecision({ o, status: 'rejected' })}><XCircle className="h-3.5 w-3.5" /> {o.status === 'approved' ? 'Revoke' : 'Reject'}</button>}
                  {o.status !== 'pending' && <button className="btn-ghost btn-sm" onClick={() => setDecision({ o, status: 'pending' })}><RotateCcw className="h-3.5 w-3.5" /> Back to pending</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmDialog open={!!decision} onClose={() => setDecision(null)} onConfirm={apply} busy={busy} danger={decision?.status === 'rejected'}
        confirmLabel={decision?.status === 'approved' ? 'Approve operator' : decision?.status === 'rejected' ? 'Reject' : 'Set pending'}
        title={`${decision?.status === 'approved' ? 'Approve' : decision?.status === 'rejected' ? 'Reject' : 'Reset'} ${decision?.o.company_name}?`}
        message={decision?.status === 'approved' ? 'The operator will be able to publish stations and manage bookings.' : 'The operator\'s stations will be hidden from the public map until approved again.'}>
        {decision?.status === 'rejected' && (<><label className="label mt-4">Reason (shown to the operator)</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Business registration could not be verified" /></>)}
      </ConfirmDialog>
    </div>
  );
}
