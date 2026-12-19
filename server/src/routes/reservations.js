import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { notFound } from '../utils/httpError.js';
import { id, idParams, optionalText } from '../utils/schemas.js';
import { createReservation, updateReservationStatus, RESERVATION_SELECT } from '../services/reservationService.js';

const router = Router();
router.use(requireAuth);

const createSchema = z.object({
  slot_id: id,
  start_time: z.string().datetime({ offset: true, message: 'start_time must be an ISO-8601 date-time' }),
  duration_minutes: z.coerce.number().int(),
  vehicle_model: optionalText(120),
  estimated_kwh: z.coerce.number().positive().max(500).optional(),
});

/** POST /api/reservations — drivers book a charging slot */
router.post('/', requireRole('driver'), validate({ body: createSchema }), async (req, res) => {
  const reservation = await createReservation(req.user, req.valid.body);
  res.status(201).json({ reservation });
});

const mineSchema = z.object({
  scope: z.enum(['upcoming', 'past', 'all']).default('all'),
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']).optional(),
});

/** GET /api/reservations/mine — the signed-in driver's reservations / history */
router.get('/mine', validate({ query: mineSchema }), async (req, res) => {
  const { scope, status } = req.valid.query;
  const params = [req.user.id];
  const where = ['r.user_id = $1'];
  if (scope === 'upcoming') where.push(`r.status = 'confirmed' AND r.end_time > now()`);
  if (scope === 'past') where.push(`(r.status <> 'confirmed' OR r.end_time <= now())`);
  if (status) { params.push(status); where.push(`r.status = $${params.length}`); }
  const order = scope === 'upcoming' ? 'r.start_time ASC' : 'r.start_time DESC';
  const { rows } = await query(`${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`, params);
  res.json({ reservations: rows });
});

/** GET /api/reservations/:id — own reservation (operators/admins use their dashboards) */
router.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query(`${RESERVATION_SELECT} WHERE r.id = $1 AND r.user_id = $2`, [req.valid.params.id, req.user.id]);
  if (!rows[0]) throw notFound('Reservation not found');
  res.json({ reservation: rows[0] });
});

const cancelSchema = z.object({ reason: optionalText(300) });

/** PATCH /api/reservations/:id/cancel — driver cancels before the start time */
router.patch('/:id/cancel', requireRole('driver'), validate({ params: idParams, body: cancelSchema }), async (req, res) => {
  const reservation = await updateReservationStatus(req.user, req.valid.params.id, 'cancelled', req.valid.body.reason);
  res.json({ reservation });
});

export default router;
