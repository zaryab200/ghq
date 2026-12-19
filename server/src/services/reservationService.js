import { withTransaction, query } from '../db/pool.js';
import { config } from '../config/env.js';
import { badRequest, conflict, notFound, forbidden } from '../utils/httpError.js';
import { bookingReference } from '../utils/reference.js';
import { broadcastStationChange, emit } from '../socket/index.js';
import { getBookingRules } from './settings.js';

const MINUTE = 60_000;

export const RESERVATION_SELECT = `
  SELECT r.id, r.reference, r.user_id, r.station_id, r.slot_id, r.start_time, r.end_time,
         r.vehicle_model, r.estimated_kwh, r.price_per_kwh, r.estimated_cost, r.status,
         r.cancel_reason, r.cancelled_at, r.created_at,
         s.name AS station_name, s.address AS station_address, s.is_sample,
         s.latitude AS lat, s.longitude AS lng,
         cs.label AS slot_label, cs.connector_type, cs.charger_level, cs.power_kw,
         u.full_name AS driver_name, u.email AS driver_email, u.phone AS driver_phone,
         EXISTS (SELECT 1 FROM reviews rv WHERE rv.user_id = r.user_id AND rv.station_id = r.station_id) AS reviewed
    FROM reservations r
    JOIN stations s ON s.id = r.station_id
    JOIN charging_slots cs ON cs.id = r.slot_id
    JOIN users u ON u.id = r.user_id`;

/**
 * Creates a reservation with full server-side validation.
 *
 * Concurrency: the slot row is locked with SELECT ... FOR UPDATE, so two drivers
 * booking the same slot at the same moment are serialised. The EXCLUDE
 * constraints on the reservations table are a second, database-level guarantee
 * that overlapping confirmed bookings can never be stored.
 */
export async function createReservation(user, { slot_id, start_time, duration_minutes, vehicle_model, estimated_kwh }) {
  const rules = await getBookingRules();
  const start = new Date(start_time);
  const end = new Date(start.getTime() + duration_minutes * MINUTE);
  const now = Date.now();

  if (Number.isNaN(start.getTime())) throw badRequest('Invalid start time');
  if (duration_minutes < rules.minMinutes || duration_minutes > rules.maxMinutes) {
    throw badRequest(`Duration must be between ${rules.minMinutes} and ${rules.maxMinutes} minutes`);
  }
  if (duration_minutes % rules.slotStepMinutes !== 0) {
    throw badRequest(`Duration must be in steps of ${rules.slotStepMinutes} minutes`);
  }
  if (start.getUTCMinutes() % rules.slotStepMinutes !== 0 || start.getUTCSeconds() !== 0) {
    throw badRequest(`Start time must be on a ${rules.slotStepMinutes}-minute boundary (e.g. 10:00, 10:15)`);
  }
  if (start.getTime() < now - rules.slotStepMinutes * MINUTE) throw badRequest('Start time is in the past');
  if (start.getTime() > now + rules.maxDaysAhead * 24 * 60 * MINUTE) {
    throw badRequest(`Reservations can be made at most ${rules.maxDaysAhead} days in advance`);
  }

  const reservation = await withTransaction(async (c) => {
    // Lock the slot row: concurrent bookings for this slot wait here.
    const slotRes = await c.query(
      `SELECT cs.id, cs.station_id, cs.status, cs.power_kw, cs.price_per_kwh, cs.label,
              s.status AS station_status, s.operator_id, s.is_24_hours, s.opening_time, s.closing_time,
              s.name AS station_name, op.status AS operator_status, u.status AS operator_account_status
         FROM charging_slots cs
         JOIN stations s ON s.id = cs.station_id
         JOIN users u ON u.id = s.operator_id
         LEFT JOIN operator_profiles op ON op.user_id = s.operator_id
        WHERE cs.id = $1
        FOR UPDATE OF cs`, [slot_id]);
    const slot = slotRes.rows[0];
    if (!slot) throw notFound('Charging slot not found');
    if (slot.station_status !== 'active' || slot.operator_status !== 'approved' || slot.operator_account_status !== 'active') {
      throw conflict('This station is not accepting reservations right now');
    }
    if (slot.status === 'maintenance' || slot.status === 'offline') {
      throw conflict(`This charger is currently ${slot.status} and cannot be booked`);
    }
    if (slot.status === 'occupied' && start.getTime() < now + 60 * MINUTE) {
      throw conflict('This charger is occupied right now. Choose a start time at least one hour from now or another charger.');
    }

    // Opening hours (evaluated in the station's local time zone)
    if (!slot.is_24_hours) {
      const hours = await c.query(
        `SELECT ($1::timestamptz AT TIME ZONE $3)::time >= $4::time
            AND ($2::timestamptz AT TIME ZONE $3)::time <= $5::time
            AND ($1::timestamptz AT TIME ZONE $3)::date = ($2::timestamptz AT TIME ZONE $3)::date AS ok`,
        [start, end, config.timezone, slot.opening_time, slot.closing_time]);
      if (!hours.rows[0].ok) {
        throw badRequest(`This station is open ${slot.opening_time.slice(0, 5)}–${slot.closing_time.slice(0, 5)}. Choose a time within opening hours.`);
      }
    }

    // Slot availability check (clear message; the EXCLUDE constraint is the hard guarantee)
    const clash = await c.query(
      `SELECT start_time, end_time FROM reservations
        WHERE slot_id = $1 AND status = 'confirmed'
          AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)') LIMIT 1`,
      [slot_id, start, end]);
    if (clash.rowCount) {
      throw conflict('This charger is already reserved for part of the selected time. Please choose another time or charger.', {
        clash: clash.rows[0],
      });
    }

    const own = await c.query(
      `SELECT reference FROM reservations
        WHERE user_id = $1 AND status = 'confirmed'
          AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)') LIMIT 1`,
      [user.id, start, end]);
    if (own.rowCount) throw conflict(`You already have reservation ${own.rows[0].reference} during this time`);

    const active = await c.query(
      `SELECT COUNT(*)::int AS n FROM reservations WHERE user_id = $1 AND status = 'confirmed' AND end_time > now()`,
      [user.id]);
    if (active.rows[0].n >= rules.maxActivePerDriver) {
      throw conflict(`You can hold at most ${rules.maxActivePerDriver} upcoming reservations at a time`);
    }

    const hours = duration_minutes / 60;
    const maxKwh = +(slot.power_kw * hours).toFixed(2);
    // Default estimate: 85 % of the charger's theoretical output over the booked window
    const kwh = estimated_kwh ? Math.min(estimated_kwh, maxKwh) : +(maxKwh * 0.85).toFixed(2);
    const cost = +(kwh * slot.price_per_kwh).toFixed(2);

    const ins = await c.query(
      `INSERT INTO reservations (reference, user_id, station_id, slot_id, start_time, end_time,
                                 vehicle_model, estimated_kwh, price_per_kwh, estimated_cost)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [bookingReference(), user.id, slot.station_id, slot.id, start, end,
        vehicle_model || null, kwh, slot.price_per_kwh, cost]);
    return { id: ins.rows[0].id, slot };
  });

  const { rows } = await query(`${RESERVATION_SELECT} WHERE r.id = $1`, [reservation.id]);
  const full = rows[0];
  broadcastStationChange(full.station_id, reservation.slot.operator_id, 'availability:changed', {
    slotId: full.slot_id, reason: 'reservation:created',
  });
  emit([`operator:${reservation.slot.operator_id}`, 'admins'], 'reservation:created', {
    id: full.id, reference: full.reference, station_name: full.station_name,
    slot_label: full.slot_label, start_time: full.start_time, driver_name: full.driver_name,
  });
  return full;
}

/**
 * Changes a reservation's status. Who may do what:
 *   driver   -> cancel own reservation before it starts
 *   operator -> cancel / complete / no_show reservations at own stations
 *   admin    -> any transition
 */
export async function updateReservationStatus(actor, reservationId, nextStatus, reason) {
  const result = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `SELECT r.*, s.operator_id FROM reservations r JOIN stations s ON s.id = r.station_id
        WHERE r.id = $1 FOR UPDATE OF r`, [reservationId]);
    const r = rows[0];
    if (!r) throw notFound('Reservation not found');

    if (actor.role === 'driver') {
      if (r.user_id !== actor.id) throw notFound('Reservation not found');
      if (nextStatus !== 'cancelled') throw forbidden('Drivers can only cancel reservations');
      if (new Date(r.start_time).getTime() <= Date.now()) {
        throw badRequest('This reservation has already started and can no longer be cancelled online');
      }
    } else if (actor.role === 'operator') {
      if (r.operator_id !== actor.id) throw notFound('Reservation not found');
      if (nextStatus !== 'cancelled' && new Date(r.start_time).getTime() > Date.now()) {
        throw badRequest('A reservation can only be marked completed or no-show after its start time');
      }
    }
    if (r.status !== 'confirmed') throw conflict(`This reservation is already ${r.status.replace('_', '-')}`);

    await c.query(
      `UPDATE reservations SET status = $2::reservation_status, updated_at = now(),
              cancelled_by = CASE WHEN $2::reservation_status = 'cancelled' THEN $3::int END,
              cancelled_at = CASE WHEN $2::reservation_status = 'cancelled' THEN now() END,
              cancel_reason = CASE WHEN $2::reservation_status = 'cancelled' THEN $4::text END
        WHERE id = $1`,
      [reservationId, nextStatus, actor.id, reason || null]);
    return r;
  });

  const { rows } = await query(`${RESERVATION_SELECT} WHERE r.id = $1`, [reservationId]);
  const full = rows[0];
  broadcastStationChange(full.station_id, result.operator_id, 'availability:changed', {
    slotId: full.slot_id, reason: `reservation:${nextStatus}`,
  });
  const payload = { id: full.id, reference: full.reference, status: nextStatus, station_name: full.station_name, by: actor.role };
  emit([`operator:${result.operator_id}`, 'admins'], 'reservation:updated', payload);
  emit([`user:${full.user_id}`], 'reservation:updated', payload);
  return full;
}
