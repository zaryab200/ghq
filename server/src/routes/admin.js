import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { badRequest, conflict, notFound } from '../utils/httpError.js';
import { idParams, optionalText, password, phone } from '../utils/schemas.js';
import { stationSummarySelect, SLOT_COLUMNS } from '../services/stationQueries.js';
import { updateReservationStatus, RESERVATION_SELECT } from '../services/reservationService.js';
import { completeElapsedReservations } from '../services/reservationJobs.js';
import { broadcastStationChange, emit } from '../socket/index.js';
import { getSettings, updateSettings, settingsSchema, publicSettings } from '../services/settings.js';
import { geoMode } from '../db/geo.js';
import { config } from '../config/env.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

// ---------------------------------------------------------------------------
// FR-ADM-04 — oversee system activities
// ---------------------------------------------------------------------------
router.get('/overview', async (_req, res) => {
  await completeElapsedReservations();
  const [totals, daily, byStatus, recentUsers, recentBookings, activity] = await Promise.all([
    query(`SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'driver')::int   AS drivers,
        (SELECT COUNT(*) FROM users WHERE role = 'operator')::int AS operators,
        (SELECT COUNT(*) FROM users WHERE role = 'admin')::int    AS admins,
        (SELECT COUNT(*) FROM users WHERE status = 'suspended')::int AS suspended,
        (SELECT COUNT(*) FROM operator_profiles WHERE status = 'pending')::int AS pending_operators,
        (SELECT COUNT(*) FROM stations)::int AS stations,
        (SELECT COUNT(*) FROM stations WHERE status = 'active')::int AS active_stations,
        (SELECT COUNT(*) FROM charging_slots)::int AS slots,
        (SELECT COUNT(*) FROM reservations)::int AS reservations,
        (SELECT COUNT(*) FROM reservations WHERE status = 'confirmed' AND end_time > now())::int AS upcoming,
        (SELECT COALESCE(SUM(estimated_cost), 0) FROM reservations WHERE status = 'completed')::numeric AS revenue,
        (SELECT COUNT(*) FROM reviews)::int AS reviews,
        (SELECT COUNT(*) FROM contact_messages WHERE status = 'new')::int AS new_messages`),
    query(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
             COUNT(r.id) FILTER (WHERE r.status <> 'cancelled')::int AS bookings,
             COUNT(r.id) FILTER (WHERE r.status = 'cancelled')::int AS cancelled
        FROM generate_series((now() AT TIME ZONE 'Asia/Karachi')::date - 13, (now() AT TIME ZONE 'Asia/Karachi')::date, '1 day') d
        LEFT JOIN reservations r ON (r.start_time AT TIME ZONE 'Asia/Karachi')::date = d
       GROUP BY d ORDER BY d`),
    query(`SELECT status, COUNT(*)::int AS count FROM reservations GROUP BY status`),
    query(`SELECT id, full_name, email, role, status, created_at FROM users ORDER BY created_at DESC LIMIT 6`),
    query(`${RESERVATION_SELECT} ORDER BY r.created_at DESC LIMIT 6`),
    query(`
      (SELECT 'user' AS kind, 'New ' || role || ' account: ' || full_name AS text, created_at AS at FROM users)
      UNION ALL
      (SELECT 'reservation', 'Reservation ' || reference || ' ' || status, updated_at FROM reservations)
      UNION ALL
      (SELECT 'station', 'Station added: ' || name, created_at FROM stations)
      UNION ALL
      (SELECT 'review', 'New ' || rating || '★ review', created_at FROM reviews)
      UNION ALL
      (SELECT 'message', 'Contact message: ' || subject, created_at FROM contact_messages)
      ORDER BY at DESC LIMIT 12`),
  ]);
  res.json({
    totals: totals.rows[0], daily: daily.rows, by_status: byStatus.rows,
    recent_users: recentUsers.rows, recent_bookings: recentBookings.rows, activity: activity.rows,
  });
});

// ---------------------------------------------------------------------------
// FR-ADM-01 — manage registered users
// ---------------------------------------------------------------------------
const usersQuery = z.object({
  role: z.enum(['driver', 'operator', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  q: z.string().trim().max(100).optional(),
});

router.get('/users', validate({ query: usersQuery }), async (req, res) => {
  const f = req.valid.query;
  const params = [];
  const where = ['TRUE'];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (f.role) where.push(`u.role = ${p(f.role)}`);
  if (f.status) where.push(`u.status = ${p(f.status)}`);
  if (f.q) { const t = p(`%${f.q}%`); where.push(`(u.full_name ILIKE ${t} OR u.email ILIKE ${t} OR op.company_name ILIKE ${t})`); }
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.vehicle_model, u.created_at, u.last_login_at,
            op.company_name, op.status AS operator_status,
            (SELECT COUNT(*) FROM reservations r WHERE r.user_id = u.id)::int AS reservation_count,
            (SELECT COUNT(*) FROM stations s WHERE s.operator_id = u.id)::int AS station_count
       FROM users u LEFT JOIN operator_profiles op ON op.user_id = u.id
      WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT 500`, params);
  res.json({ users: rows });
});

const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  phone,
  password,
  role: z.enum(['driver', 'operator', 'admin']),
  company_name: z.string().trim().max(160).optional(),
}).refine((d) => d.role !== 'operator' || (d.company_name && d.company_name.length >= 2), {
  path: ['company_name'], message: 'Company name is required for operators',
});

router.post('/users', validate({ body: createUserSchema }), async (req, res) => {
  const d = req.valid.body;
  const exists = await query('SELECT 1 FROM users WHERE email = $1', [d.email]);
  if (exists.rowCount) throw conflict('An account with this e-mail already exists');
  const hash = await bcrypt.hash(d.password, 10);
  const user = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, full_name, email, role, status, created_at`,
      [d.full_name, d.email, d.phone ?? null, hash, d.role]);
    if (d.role === 'operator') {
      // Accounts created by an administrator are approved straight away
      await c.query(
        `INSERT INTO operator_profiles (user_id, company_name, status, reviewed_by, reviewed_at)
         VALUES ($1,$2,'approved',$3, now())`, [rows[0].id, d.company_name, req.user.id]);
    }
    return rows[0];
  });
  res.status(201).json({ user });
});

const updateUserSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  full_name: z.string().trim().min(2).max(120).optional(),
  phone,
});

router.patch('/users/:id', validate({ params: idParams, body: updateUserSchema }), async (req, res) => {
  const targetId = req.valid.params.id;
  const d = req.valid.body;
  if (targetId === req.user.id && d.status === 'suspended') throw badRequest('You cannot suspend your own account');
  const { rows } = await query(
    `UPDATE users SET status = COALESCE($2, status), full_name = COALESCE($3, full_name),
            phone = COALESCE($4, phone), updated_at = now()
      WHERE id = $1 RETURNING id, full_name, email, role, status`,
    [targetId, d.status ?? null, d.full_name ?? null, d.phone ?? null]);
  if (!rows[0]) throw notFound('User not found');
  if (d.status === 'suspended') emit(`user:${targetId}`, 'account:suspended', {});
  res.json({ user: rows[0] });
});

router.delete('/users/:id', validate({ params: idParams }), async (req, res) => {
  const targetId = req.valid.params.id;
  if (targetId === req.user.id) throw badRequest('You cannot delete your own account');
  const { rows } = await query('SELECT role FROM users WHERE id = $1', [targetId]);
  if (!rows[0]) throw notFound('User not found');
  if (rows[0].role === 'admin') {
    const admins = await query(`SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'`);
    if (admins.rows[0].n <= 1) throw badRequest('At least one administrator must remain');
  }
  await query('DELETE FROM users WHERE id = $1', [targetId]);
  res.json({ message: 'User deleted' });
});

// ---------------------------------------------------------------------------
// FR-ADM-03 — manage operator accounts (approval workflow)
// ---------------------------------------------------------------------------
router.get('/operators', validate({ query: z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }) }), async (req, res) => {
  const params = [];
  let where = 'TRUE';
  if (req.valid.query.status) { params.push(req.valid.query.status); where = 'op.status = $1'; }
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status AS account_status, u.created_at,
            op.company_name, op.business_reg_no, op.business_phone, op.address, op.status,
            op.reviewed_at, op.rejection_reason, rv.full_name AS reviewed_by_name,
            (SELECT COUNT(*) FROM stations s WHERE s.operator_id = u.id)::int AS station_count,
            (SELECT COUNT(*) FROM charging_slots cs JOIN stations s ON s.id = cs.station_id WHERE s.operator_id = u.id)::int AS slot_count
       FROM operator_profiles op JOIN users u ON u.id = op.user_id
       LEFT JOIN users rv ON rv.id = op.reviewed_by
      WHERE ${where}
      ORDER BY (op.status = 'pending') DESC, u.created_at DESC`, params);
  res.json({ operators: rows });
});

const operatorDecision = z.object({
  status: z.enum(['approved', 'rejected', 'pending']),
  rejection_reason: optionalText(500),
});

router.patch('/operators/:id', validate({ params: idParams, body: operatorDecision }), async (req, res) => {
  const { status, rejection_reason } = req.valid.body;
  const { rows } = await query(
    `UPDATE operator_profiles SET status = $2::operator_status,
            rejection_reason = CASE WHEN $2::operator_status = 'rejected' THEN $3::text END,
            reviewed_by = $4, reviewed_at = now()
      WHERE user_id = $1 RETURNING *`,
    [req.valid.params.id, status, rejection_reason, req.user.id]);
  if (!rows[0]) throw notFound('Operator not found');
  emit(`user:${req.valid.params.id}`, 'operator:status', { status });
  // Approval changes which stations are visible on the public map
  emit('stations', 'station:changed', { action: 'operator-status' });
  res.json({ operator: rows[0] });
});

// ---------------------------------------------------------------------------
// FR-ADM-02 — monitor charging station records
// ---------------------------------------------------------------------------
router.get('/stations', validate({ query: z.object({
  status: z.enum(['active', 'inactive', 'maintenance']).optional(),
  q: z.string().trim().max(100).optional(),
}) }), async (req, res) => {
  const f = req.valid.query;
  const params = [];
  const where = ['TRUE'];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (f.status) where.push(`s.status = ${p(f.status)}`);
  if (f.q) { const t = p(`%${f.q}%`); where.push(`(s.name ILIKE ${t} OR s.address ILIKE ${t} OR op.company_name ILIKE ${t})`); }
  const { rows } = await query(
    `${stationSummarySelect()}, LATERAL (SELECT COUNT(*)::int AS reservation_count FROM reservations r WHERE r.station_id = s.id) rc
      WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC`.replace('SELECT s.id,', 'SELECT rc.reservation_count, op.status AS operator_status, s.id,'),
    params);
  res.json({ stations: rows });
});

router.get('/stations/:id', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query(`${stationSummarySelect()} WHERE s.id = $1`, [req.valid.params.id]);
  if (!rows[0]) throw notFound('Station not found');
  const slots = await query(`SELECT ${SLOT_COLUMNS} FROM charging_slots cs WHERE cs.station_id = $1 ORDER BY cs.label`, [req.valid.params.id]);
  res.json({ station: { ...rows[0], slots: slots.rows } });
});

router.patch('/stations/:id', validate({ params: idParams, body: z.object({ status: z.enum(['active', 'inactive', 'maintenance']) }) }), async (req, res) => {
  const { rows } = await query('UPDATE stations SET status = $2, updated_at = now() WHERE id = $1 RETURNING id, operator_id, status',
    [req.valid.params.id, req.valid.body.status]);
  if (!rows[0]) throw notFound('Station not found');
  broadcastStationChange(rows[0].id, rows[0].operator_id, 'station:changed', { action: 'status', status: rows[0].status });
  res.json({ station: rows[0] });
});

router.delete('/stations/:id', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query('DELETE FROM stations WHERE id = $1 RETURNING id, operator_id', [req.valid.params.id]);
  if (!rows[0]) throw notFound('Station not found');
  broadcastStationChange(rows[0].id, rows[0].operator_id, 'station:changed', { action: 'deleted' });
  res.json({ message: 'Station deleted' });
});

// ---------------------------------------------------------------------------
// Reservations, reviews, contact messages
// ---------------------------------------------------------------------------
router.get('/reservations', validate({ query: z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']).optional(),
  q: z.string().trim().max(100).optional(),
}) }), async (req, res) => {
  await completeElapsedReservations();
  const f = req.valid.query;
  const params = [];
  const where = ['TRUE'];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (f.status) where.push(`r.status = ${p(f.status)}`);
  if (f.q) { const t = p(`%${f.q}%`); where.push(`(r.reference ILIKE ${t} OR u.full_name ILIKE ${t} OR s.name ILIKE ${t})`); }
  const { rows } = await query(`${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.start_time DESC LIMIT 500`, params);
  res.json({ reservations: rows });
});

router.patch('/reservations/:id/cancel', validate({ params: idParams, body: z.object({ reason: optionalText(300) }) }), async (req, res) => {
  const reservation = await updateReservationStatus(req.user, req.valid.params.id, 'cancelled', req.valid.body.reason || 'Cancelled by administrator');
  res.json({ reservation });
});

router.get('/reviews', async (_req, res) => {
  const { rows } = await query(
    `SELECT rv.*, u.full_name AS author_name, s.name AS station_name
       FROM reviews rv JOIN users u ON u.id = rv.user_id JOIN stations s ON s.id = rv.station_id
      ORDER BY rv.created_at DESC LIMIT 500`);
  res.json({ reviews: rows });
});

router.delete('/reviews/:id', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query('DELETE FROM reviews WHERE id = $1 RETURNING station_id', [req.valid.params.id]);
  if (!rows[0]) throw notFound('Review not found');
  emit([`station:${rows[0].station_id}`], 'review:created', { stationId: rows[0].station_id });
  res.json({ message: 'Review removed' });
});

router.get('/messages', async (_req, res) => {
  const { rows } = await query('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 500');
  res.json({ messages: rows });
});

router.patch('/messages/:id', validate({ params: idParams, body: z.object({ status: z.enum(['new', 'read', 'resolved']) }) }), async (req, res) => {
  const { rows } = await query('UPDATE contact_messages SET status = $2 WHERE id = $1 RETURNING *', [req.valid.params.id, req.valid.body.status]);
  if (!rows[0]) throw notFound('Message not found');
  res.json({ message: rows[0] });
});

router.delete('/messages/:id', validate({ params: idParams }), async (req, res) => {
  const { rowCount } = await query('DELETE FROM contact_messages WHERE id = $1', [req.valid.params.id]);
  if (!rowCount) throw notFound('Message not found');
  res.json({ message: 'Message deleted' });
});

// ---------------------------------------------------------------------------
// FR-ADM-04 — system information and settings
// ---------------------------------------------------------------------------
router.get('/settings', async (_req, res) => {
  const { rows } = await query(
    `SELECT MAX(ss.updated_at) AS updated_at,
            (SELECT u.full_name FROM system_settings s2 JOIN users u ON u.id = s2.updated_by
              ORDER BY s2.updated_at DESC LIMIT 1) AS updated_by
       FROM system_settings ss`);
  res.json({ settings: await getSettings(), updated_at: rows[0].updated_at, updated_by: rows[0].updated_by });
});

router.put('/settings', validate({ body: settingsSchema.partial() }), async (req, res) => {
  if (!Object.keys(req.valid.body).length) throw badRequest('Nothing to update');
  const settings = await updateSettings(req.valid.body, req.user.id);
  emit('stations', 'settings:changed', publicSettings(settings));
  res.json({ settings });
});

router.get('/system', async (_req, res) => {
  const [db, tables] = await Promise.all([
    query(`SELECT version() AS version, current_database() AS database, pg_size_pretty(pg_database_size(current_database())) AS size,
             (SELECT extversion FROM pg_extension WHERE extname = 'postgis') AS postgis,
             (SELECT MAX(applied_at) FROM schema_migrations) AS last_migration,
             (SELECT COUNT(*) FROM schema_migrations)::int AS migrations`),
    query(`SELECT 'users' AS name, COUNT(*)::int AS rows FROM users
           UNION ALL SELECT 'operator_profiles', COUNT(*)::int FROM operator_profiles
           UNION ALL SELECT 'stations', COUNT(*)::int FROM stations
           UNION ALL SELECT 'charging_slots (connectors)', COUNT(*)::int FROM charging_slots
           UNION ALL SELECT 'reservations', COUNT(*)::int FROM reservations
           UNION ALL SELECT 'reviews', COUNT(*)::int FROM reviews
           UNION ALL SELECT 'contact_messages', COUNT(*)::int FROM contact_messages
           UNION ALL SELECT 'system_settings', COUNT(*)::int FROM system_settings`),
  ]);
  const d = db.rows[0];
  res.json({
    server: {
      node_version: process.versions.node,
      environment: config.nodeEnv,
      uptime_seconds: Math.round(process.uptime()),
      timezone: config.timezone,
      started_at: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    },
    database: {
      name: d.database,
      version: d.version.split(' on ')[0].replace(/,.*$/, ''),
      size: d.size,
      postgis: d.postgis || null,
      geo_mode: await geoMode(),
      migrations: d.migrations,
      last_migration: d.last_migration,
    },
    tables: tables.rows,
  });
});

export default router;

