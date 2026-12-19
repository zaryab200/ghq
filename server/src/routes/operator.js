import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, requireApprovedOperator } from '../middleware/auth.js';
import { notFound, conflict } from '../utils/httpError.js';
import { id, idParams, optionalText } from '../utils/schemas.js';
import { stationSummarySelect, SLOT_COLUMNS, CONNECTOR_TYPES, CHARGER_LEVELS, DEFAULT_LEVEL, AMENITIES } from '../services/stationQueries.js';
import { updateReservationStatus, RESERVATION_SELECT } from '../services/reservationService.js';
import { completeElapsedReservations } from '../services/reservationJobs.js';
import { broadcastStationChange, emit } from '../socket/index.js';

const router = Router();
router.use(requireAuth, requireRole('operator'));

/** GET /api/operator/status — works while pending so the dashboard can explain the state */
router.get('/status', async (req, res) => {
  const { rows } = await query('SELECT * FROM operator_profiles WHERE user_id = $1', [req.user.id]);
  res.json({ profile: rows[0] || null });
});

router.use(requireApprovedOperator);

/** Ensures the station belongs to the signed-in operator */
async function ownStation(stationId, operatorId) {
  const { rows } = await query('SELECT id, operator_id FROM stations WHERE id = $1 AND operator_id = $2', [stationId, operatorId]);
  if (!rows[0]) throw notFound('Station not found');
  return rows[0];
}
async function ownSlot(slotId, operatorId) {
  const { rows } = await query(
    `SELECT cs.*, s.operator_id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
      WHERE cs.id = $1 AND s.operator_id = $2`, [slotId, operatorId]);
  if (!rows[0]) throw notFound('Charging slot not found');
  return rows[0];
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
router.get('/overview', async (req, res) => {
  await completeElapsedReservations();
  const opId = req.user.id;
  const [totals, daily, recent, slotStates] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*) FROM stations WHERE operator_id = $1)::int AS stations,
        (SELECT COUNT(*) FROM charging_slots cs JOIN stations s ON s.id = cs.station_id WHERE s.operator_id = $1)::int AS slots,
        (SELECT COUNT(*) FROM reservations r JOIN stations s ON s.id = r.station_id
           WHERE s.operator_id = $1 AND r.status = 'confirmed' AND r.end_time > now())::int AS upcoming,
        (SELECT COUNT(*) FROM reservations r JOIN stations s ON s.id = r.station_id
           WHERE s.operator_id = $1 AND r.status <> 'cancelled'
             AND (r.start_time AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)::int AS today,
        (SELECT COALESCE(SUM(r.estimated_cost), 0) FROM reservations r JOIN stations s ON s.id = r.station_id
           WHERE s.operator_id = $1 AND r.status = 'completed'
             AND r.start_time >= date_trunc('month', now()))::numeric AS revenue_month,
        (SELECT COALESCE(SUM(r.estimated_kwh), 0) FROM reservations r JOIN stations s ON s.id = r.station_id
           WHERE s.operator_id = $1 AND r.status = 'completed')::numeric AS energy_kwh,
        (SELECT COALESCE(ROUND(AVG(rv.rating)::numeric, 1), 0) FROM reviews rv JOIN stations s ON s.id = rv.station_id
           WHERE s.operator_id = $1) AS avg_rating,
        (SELECT COUNT(*) FROM reviews rv JOIN stations s ON s.id = rv.station_id WHERE s.operator_id = $1)::int AS reviews`,
    [opId]),
    query(`
      SELECT to_char(d, 'YYYY-MM-DD') AS day,
             COUNT(r.id) FILTER (WHERE r.status <> 'cancelled')::int AS bookings,
             COALESCE(SUM(r.estimated_cost) FILTER (WHERE r.status IN ('completed','confirmed')), 0)::numeric AS revenue
        FROM generate_series((now() AT TIME ZONE 'Asia/Karachi')::date - 13, (now() AT TIME ZONE 'Asia/Karachi')::date, '1 day') d
        LEFT JOIN reservations r ON (r.start_time AT TIME ZONE 'Asia/Karachi')::date = d
             AND r.station_id IN (SELECT id FROM stations WHERE operator_id = $1)
       GROUP BY d ORDER BY d`, [opId]),
    query(`${RESERVATION_SELECT} WHERE s.operator_id = $1 ORDER BY r.created_at DESC LIMIT 6`, [opId]),
    query(`SELECT live_status, COUNT(*)::int AS count FROM (
             SELECT ${SLOT_COLUMNS} FROM charging_slots cs JOIN stations st ON st.id = cs.station_id
              WHERE st.operator_id = $1) x GROUP BY live_status`, [opId]),
  ]);
  res.json({ totals: totals.rows[0], daily: daily.rows, recent: recent.rows, slot_states: slotStates.rows });
});

// ---------------------------------------------------------------------------
// Stations
// ---------------------------------------------------------------------------
const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const stationSchema = z.object({
  name: z.string().trim().min(3, 'Station name is required').max(160),
  description: optionalText(2000),
  address: z.string().trim().min(5, 'Address is required').max(300),
  city: z.string().trim().min(2).max(80).default('Faisalabad'),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  is_24_hours: z.boolean().default(true),
  opening_time: timeStr.default('00:00'),
  closing_time: timeStr.default('23:59'),
  amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length).default([]),
  contact_phone: optionalText(30),
  image_url: z.string().trim().url().max(500).optional().nullable().or(z.literal('').transform(() => null)),
  status: z.enum(['active', 'inactive', 'maintenance']).default('active'),
}).refine((d) => d.is_24_hours || d.opening_time < d.closing_time, {
  path: ['closing_time'], message: 'Closing time must be after opening time',
});

router.get('/stations', async (req, res) => {
  const { rows } = await query(`${stationSummarySelect()} WHERE s.operator_id = $1 ORDER BY s.created_at DESC`, [req.user.id]);
  res.json({ stations: rows });
});

router.get('/stations/:id', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query(`${stationSummarySelect()} WHERE s.id = $1 AND s.operator_id = $2`, [req.valid.params.id, req.user.id]);
  if (!rows[0]) throw notFound('Station not found');
  const slots = await query(`SELECT ${SLOT_COLUMNS} FROM charging_slots cs WHERE cs.station_id = $1 ORDER BY cs.label`, [req.valid.params.id]);
  res.json({ station: { ...rows[0], slots: slots.rows } });
});

router.post('/stations', validate({ body: stationSchema }), async (req, res) => {
  const d = req.valid.body;
  const { rows } = await query(
    `INSERT INTO stations (operator_id, name, description, address, city, latitude, longitude, is_24_hours,
                           opening_time, closing_time, amenities, contact_phone, image_url, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id`,
    [req.user.id, d.name, d.description, d.address, d.city, d.lat, d.lng, d.is_24_hours,
      d.opening_time, d.closing_time, d.amenities, d.contact_phone, d.image_url ?? null, d.status]);
  broadcastStationChange(rows[0].id, req.user.id, 'station:changed', { action: 'created' });
  res.status(201).json({ station: { id: rows[0].id } });
});

router.put('/stations/:id', validate({ params: idParams, body: stationSchema }), async (req, res) => {
  const stationId = req.valid.params.id;
  await ownStation(stationId, req.user.id);
  const d = req.valid.body;
  await query(
    `UPDATE stations SET name=$2, description=$3, address=$4, city=$5,
            latitude = $6, longitude = $7,
            is_24_hours=$8, opening_time=$9, closing_time=$10, amenities=$11, contact_phone=$12,
            image_url=$13, status=$14, updated_at = now()
      WHERE id = $1`,
    [stationId, d.name, d.description, d.address, d.city, d.lat, d.lng, d.is_24_hours,
      d.opening_time, d.closing_time, d.amenities, d.contact_phone, d.image_url ?? null, d.status]);
  broadcastStationChange(stationId, req.user.id, 'station:changed', { action: 'updated' });
  res.json({ station: { id: stationId } });
});

router.delete('/stations/:id', validate({ params: idParams }), async (req, res) => {
  const stationId = req.valid.params.id;
  await ownStation(stationId, req.user.id);
  const upcoming = await query(
    `SELECT COUNT(*)::int AS n FROM reservations WHERE station_id = $1 AND status = 'confirmed' AND end_time > now()`, [stationId]);
  if (upcoming.rows[0].n > 0) {
    throw conflict(`This station has ${upcoming.rows[0].n} upcoming reservation(s). Cancel them or set the station to inactive first.`);
  }
  await query('DELETE FROM stations WHERE id = $1', [stationId]);
  broadcastStationChange(stationId, req.user.id, 'station:changed', { action: 'deleted' });
  res.json({ message: 'Station deleted' });
});

// ---------------------------------------------------------------------------
// Charging slots
// ---------------------------------------------------------------------------
const slotSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(40),
  connector_type: z.enum(CONNECTOR_TYPES),
  charger_level: z.enum(CHARGER_LEVELS).optional(),
  power_kw: z.coerce.number().positive('Power must be positive').max(400),
  price_per_kwh: z.coerce.number().min(0).max(10000),
  status: z.enum(['available', 'occupied', 'maintenance', 'offline']).default('available'),
});

router.post('/stations/:id/slots', validate({ params: idParams, body: slotSchema }), async (req, res) => {
  const stationId = req.valid.params.id;
  await ownStation(stationId, req.user.id);
  const d = req.valid.body;
  const { rows } = await query(
    `INSERT INTO charging_slots (station_id, label, connector_type, charger_level, power_kw, price_per_kwh, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [stationId, d.label, d.connector_type, d.charger_level || DEFAULT_LEVEL[d.connector_type], d.power_kw, d.price_per_kwh, d.status]);
  broadcastStationChange(stationId, req.user.id, 'availability:changed', { slotId: rows[0].id, reason: 'slot:created' });
  res.status(201).json({ slot: rows[0] });
});

router.put('/slots/:id', validate({ params: idParams, body: slotSchema }), async (req, res) => {
  const slot = await ownSlot(req.valid.params.id, req.user.id);
  const d = req.valid.body;
  const { rows } = await query(
    `UPDATE charging_slots SET label=$2, connector_type=$3, charger_level=$4, power_kw=$5, price_per_kwh=$6, status=$7, updated_at=now()
      WHERE id = $1 RETURNING *`,
    [slot.id, d.label, d.connector_type, d.charger_level || DEFAULT_LEVEL[d.connector_type], d.power_kw, d.price_per_kwh, d.status]);
  broadcastStationChange(slot.station_id, req.user.id, 'availability:changed', { slotId: slot.id, status: d.status, reason: 'slot:updated' });
  res.json({ slot: rows[0] });
});

const slotStatusSchema = z.object({ status: z.enum(['available', 'occupied', 'maintenance', 'offline']) });

/** PATCH /api/operator/slots/:id/status — quick live status toggle (pushes to drivers instantly) */
router.patch('/slots/:id/status', validate({ params: idParams, body: slotStatusSchema }), async (req, res) => {
  const slot = await ownSlot(req.valid.params.id, req.user.id);
  const { rows } = await query(
    'UPDATE charging_slots SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [slot.id, req.valid.body.status]);
  broadcastStationChange(slot.station_id, req.user.id, 'availability:changed', {
    slotId: slot.id, status: req.valid.body.status, reason: 'slot:status',
  });
  res.json({ slot: rows[0] });
});

router.delete('/slots/:id', validate({ params: idParams }), async (req, res) => {
  const slot = await ownSlot(req.valid.params.id, req.user.id);
  const upcoming = await query(
    `SELECT COUNT(*)::int AS n FROM reservations WHERE slot_id = $1 AND status = 'confirmed' AND end_time > now()`, [slot.id]);
  if (upcoming.rows[0].n > 0) throw conflict('This charger has upcoming reservations. Cancel them or set it to offline instead.');
  await query('DELETE FROM charging_slots WHERE id = $1', [slot.id]);
  broadcastStationChange(slot.station_id, req.user.id, 'availability:changed', { slotId: slot.id, reason: 'slot:deleted' });
  res.json({ message: 'Charger removed' });
});

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------
const bookingQuery = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']).optional(),
  scope: z.enum(['upcoming', 'today', 'past', 'all']).default('all'),
  station_id: id.optional(),
  q: z.string().trim().max(100).optional(),
});

router.get('/reservations', validate({ query: bookingQuery }), async (req, res) => {
  await completeElapsedReservations();
  const f = req.valid.query;
  const params = [req.user.id];
  const where = ['s.operator_id = $1'];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (f.status) where.push(`r.status = ${p(f.status)}`);
  if (f.station_id) where.push(`r.station_id = ${p(f.station_id)}`);
  if (f.q) { const t = p(`%${f.q}%`); where.push(`(r.reference ILIKE ${t} OR u.full_name ILIKE ${t} OR u.email ILIKE ${t})`); }
  if (f.scope === 'upcoming') where.push(`r.status = 'confirmed' AND r.end_time > now()`);
  if (f.scope === 'today') where.push(`(r.start_time AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date`);
  if (f.scope === 'past') where.push('r.end_time <= now()');
  const order = f.scope === 'upcoming' || f.scope === 'today' ? 'r.start_time ASC' : 'r.start_time DESC';
  const { rows } = await query(`${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 500`, params);
  res.json({ reservations: rows });
});

const bookingStatusSchema = z.object({
  status: z.enum(['completed', 'cancelled', 'no_show']),
  reason: optionalText(300),
});

router.patch('/reservations/:id/status', validate({ params: idParams, body: bookingStatusSchema }), async (req, res) => {
  const reservation = await updateReservationStatus(req.user, req.valid.params.id, req.valid.body.status, req.valid.body.reason);
  res.json({ reservation });
});

// ---------------------------------------------------------------------------
// Reviews of the operator's stations
// ---------------------------------------------------------------------------
router.get('/reviews', async (req, res) => {
  const { rows } = await query(
    `SELECT rv.*, u.full_name AS author_name, s.name AS station_name
       FROM reviews rv JOIN stations s ON s.id = rv.station_id JOIN users u ON u.id = rv.user_id
      WHERE s.operator_id = $1 ORDER BY rv.created_at DESC`, [req.user.id]);
  res.json({ reviews: rows });
});

router.patch('/reviews/:id/reply', validate({ params: idParams, body: z.object({ reply: optionalText(1000) }) }), async (req, res) => {
  const { rows } = await query(
    `UPDATE reviews rv SET operator_reply = $3, updated_at = now()
       FROM stations s WHERE rv.station_id = s.id AND rv.id = $1 AND s.operator_id = $2
     RETURNING rv.*`, [req.valid.params.id, req.user.id, req.valid.body.reply]);
  if (!rows[0]) throw notFound('Review not found');
  emit([`station:${rows[0].station_id}`], 'review:created', { stationId: rows[0].station_id });
  res.json({ review: rows[0] });
});

export default router;
