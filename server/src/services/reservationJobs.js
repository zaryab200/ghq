import { query } from '../db/pool.js';
import { emit } from '../socket/index.js';

/**
 * Confirmed reservations whose end time has passed are marked completed.
 * Runs on an interval; also called before dashboards read data.
 */
export async function completeElapsedReservations() {
  const { rows } = await query(
    `UPDATE reservations r SET status = 'completed', updated_at = now()
      FROM stations s
     WHERE r.station_id = s.id AND r.status = 'confirmed' AND r.end_time <= now()
     RETURNING r.id, r.station_id, r.user_id, s.operator_id`
  );
  for (const r of rows) {
    emit(['stations', `station:${r.station_id}`], 'availability:changed', { stationId: r.station_id });
    emit([`user:${r.user_id}`], 'reservation:updated', { id: r.id, status: 'completed' });
  }
  return rows.length;
}

let timer = null;
export function startReservationJobs(intervalMs = 60_000) {
  if (timer) return;
  const tick = () => completeElapsedReservations().catch((e) => console.error('[jobs]', e.message));
  tick();
  timer = setInterval(tick, intervalMs);
  timer.unref?.();
}
export function stopReservationJobs() {
  if (timer) clearInterval(timer);
  timer = null;
}
