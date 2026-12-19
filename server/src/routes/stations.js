import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { notFound, forbidden } from '../utils/httpError.js';
import { idParams, optionalText } from '../utils/schemas.js';
import {
  stationSummarySelect, PUBLIC_STATION_FILTER, SLOT_COLUMNS, CONNECTOR_TYPES, CHARGER_LEVELS,
} from '../services/stationQueries.js';
import { emit } from '../socket/index.js';
import { geoMode, withinSql } from '../db/geo.js';

const router = Router();

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  connector: z.union([z.string(), z.array(z.string())]).optional()
    .transform((v) => (v === undefined ? [] : [].concat(v).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean)))
    .refine((arr) => arr.every((c) => CONNECTOR_TYPES.includes(c)), 'Unknown connector type'),
  level: z.enum(CHARGER_LEVELS).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius_km: z.coerce.number().positive().max(500).optional(),
  available: z.enum(['true', 'false']).optional(),
  min_power: z.coerce.number().min(0).optional(),
  max_price: z.coerce.number().min(0).optional(),
  sort: z.enum(['distance', 'rating', 'price', 'name']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

/**
 * GET /api/stations
 * Search / filter / nearby locator. With lat+lng the result carries distance_km
 * and can be limited with radius_km (PostGIS ST_DWithin with a GiST index, or Haversine when PostGIS is not installed).
 */
router.get('/', validate({ query: listSchema }), async (req, res) => {
  const f = req.valid.query;
  const mode = await geoMode();
  const params = [];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  const hasPoint = f.lat !== undefined && f.lng !== undefined;
  let lngIdx, latIdx;
  if (hasPoint) { p(f.lng); lngIdx = params.length; p(f.lat); latIdx = params.length; }

  const where = [PUBLIC_STATION_FILTER];
  if (f.q) {
    const term = p(`%${f.q}%`);
    where.push(`(s.name ILIKE ${term} OR s.address ILIKE ${term} OR s.city ILIKE ${term} OR op.company_name ILIKE ${term})`);
  }
  if (f.connector.length) {
    where.push(`EXISTS (SELECT 1 FROM charging_slots c2 WHERE c2.station_id = s.id AND c2.connector_type::text = ANY(${p(f.connector)}))`);
  }
  if (f.level) {
    where.push(`EXISTS (SELECT 1 FROM charging_slots c3 WHERE c3.station_id = s.id AND c3.charger_level = ${p(f.level)})`);
  }
  if (hasPoint && f.radius_km) {
    where.push(withinSql(mode, `$${latIdx}`, `$${lngIdx}`, p(f.radius_km * 1000)));
  }
  if (f.min_power) where.push(`sl.max_power >= ${p(f.min_power)}`);
  if (f.max_price !== undefined) where.push(`sl.min_price <= ${p(f.max_price)}`);
  if (f.available === 'true') where.push('sl.available_slots > 0');

  const order = {
    distance: hasPoint ? 'distance_km ASC' : 's.name ASC',
    rating: 'avg_rating DESC, review_count DESC',
    price: 'sl.min_price ASC NULLS LAST',
    name: 's.name ASC',
  }[f.sort || (hasPoint ? 'distance' : 'name')];

  const sql = `${stationSummarySelect({ withDistance: hasPoint, lngParam: lngIdx, latParam: latIdx, geoMode: mode })}
    WHERE ${where.join(' AND ')}
    ORDER BY ${order}
    LIMIT ${p(f.limit)}`;
  const { rows } = await query(sql, params);
  res.json({ stations: rows, count: rows.length });
});

/** GET /api/stations/:id — details, slots with live status, operator, rating */
router.get('/:id', validate({ params: idParams }), async (req, res) => {
  const { id } = req.valid.params;
  const { rows } = await query(`${stationSummarySelect()} WHERE s.id = $1 AND ${PUBLIC_STATION_FILTER}`, [id]);
  if (!rows[0]) throw notFound('Station not found');
  const slots = await query(
    `SELECT ${SLOT_COLUMNS} FROM charging_slots cs WHERE cs.station_id = $1 ORDER BY cs.label`, [id]);
  const dist = await query(
    'SELECT rating, COUNT(*)::int AS count FROM reviews WHERE station_id = $1 GROUP BY rating', [id]);
  res.json({ station: { ...rows[0], slots: slots.rows, rating_distribution: dist.rows } });
});

const availabilitySchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
}).refine((d) => d.to > d.from && d.to - d.from <= 8 * 24 * 3600 * 1000, 'Range must be positive and at most 8 days');

/**
 * GET /api/stations/:id/availability?from=ISO&to=ISO
 * Booked time ranges per slot (no personal data) so the client can render a timeline.
 */
router.get('/:id/availability', validate({ params: idParams, query: availabilitySchema }), async (req, res) => {
  const { id } = req.valid.params;
  const { from, to } = req.valid.query;
  const st = await query(`SELECT s.id FROM stations s JOIN users u ON u.id = s.operator_id
     LEFT JOIN operator_profiles op ON op.user_id = s.operator_id WHERE s.id = $1 AND ${PUBLIC_STATION_FILTER}`, [id]);
  if (!st.rowCount) throw notFound('Station not found');
  const { rows } = await query(
    `SELECT cs.id AS slot_id,
            COALESCE(json_agg(json_build_object('start', r.start_time, 'end', r.end_time) ORDER BY r.start_time)
                     FILTER (WHERE r.id IS NOT NULL), '[]') AS booked
       FROM charging_slots cs
       LEFT JOIN reservations r ON r.slot_id = cs.id AND r.status = 'confirmed'
            AND r.start_time < $3 AND r.end_time > $2
      WHERE cs.station_id = $1
      GROUP BY cs.id ORDER BY cs.id`,
    [id, from, to]
  );
  res.json({ station_id: id, from, to, slots: rows });
});

/** GET /api/stations/:id/reviews */
router.get('/:id/reviews', validate({ params: idParams }), async (req, res) => {
  const { rows } = await query(
    `SELECT rv.id, rv.rating, rv.comment, rv.operator_reply, rv.created_at, rv.updated_at,
            rv.user_id, u.full_name AS author_name
       FROM reviews rv JOIN users u ON u.id = rv.user_id
      WHERE rv.station_id = $1 ORDER BY rv.created_at DESC`, [req.valid.params.id]);
  res.json({ reviews: rows });
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be 1-5').max(5, 'Rating must be 1-5'),
  comment: optionalText(1000),
});

/**
 * POST /api/stations/:id/reviews — drivers who have charged at the station
 * (completed, or a session that has already started) can rate it. Posting
 * again updates their existing review.
 */
router.post('/:id/reviews', requireAuth, requireRole('driver'),
  validate({ params: idParams, body: reviewSchema }), async (req, res) => {
    const stationId = req.valid.params.id;
    const { rating, comment } = req.valid.body;
    const station = await query('SELECT id, operator_id FROM stations WHERE id = $1', [stationId]);
    if (!station.rowCount) throw notFound('Station not found');
    const eligible = await query(
      `SELECT 1 FROM reservations WHERE user_id = $1 AND station_id = $2
          AND (status = 'completed' OR (status = 'confirmed' AND start_time <= now())) LIMIT 1`,
      [req.user.id, stationId]);
    if (!eligible.rowCount) {
      throw forbidden('You can review a station after completing a charging session there.');
    }
    const { rows } = await query(
      `INSERT INTO reviews (user_id, station_id, rating, comment) VALUES ($1,$2,$3,$4)
       ON CONFLICT (user_id, station_id)
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = now()
       RETURNING *, (xmax = 0) AS inserted`,
      [req.user.id, stationId, rating, comment]);
    const review = rows[0];
    emit([`station:${stationId}`, `operator:${station.rows[0].operator_id}`], 'review:created', { stationId, reviewId: review.id });
    res.status(review.inserted ? 201 : 200).json({ review });
  });

/** DELETE /api/stations/:id/reviews/mine */
router.delete('/:id/reviews/mine', requireAuth, validate({ params: idParams }), async (req, res) => {
  const { rowCount } = await query('DELETE FROM reviews WHERE station_id = $1 AND user_id = $2',
    [req.valid.params.id, req.user.id]);
  if (!rowCount) throw notFound('You have not reviewed this station');
  res.json({ message: 'Review deleted' });
});

export default router;
