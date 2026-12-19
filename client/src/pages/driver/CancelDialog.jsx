import { useState } from 'react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { ConfirmDialog } from '../../components/ui';
import { dateTime } from '../../lib/format';

export default function CancelDialog({ reservation, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await api.patch(`/reservations/${reservation.id}/cancel`, { reason: reason || null });
      toast.success(`Reservation ${reservation.reference} cancelled`);
      onDone(); onClose();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <ConfirmDialog open={!!reservation} onClose={onClose} onConfirm={confirm} busy={busy} danger confirmLabel="Cancel reservation"
      title="Cancel this reservation?"
      message={reservation ? `${reservation.station_name}, ${reservation.slot_label} on ${dateTime(reservation.start_time)}. The charger will be released for other drivers.` : ''}>
      <label className="label mt-4" htmlFor="reason">Reason (optional)</label>
      <input id="reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Change of plans" />
    </ConfirmDialog>
  );
}
