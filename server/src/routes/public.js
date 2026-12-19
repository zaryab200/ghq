import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { CONNECTOR_TYPES, CHARGER_LEVELS, AMENITIES } from '../services/stationQueries.js';
import { config } from '../config/env.js';
import { emit } from '../socket/index.js';
import { geoMode } from '../db/geo.js';
import { getSettings, getBookingRules, publicSettings } from '../services/settings.js';

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    const { rows } = await query(`SELECT now() AS time,
      (SELECT extversion FROM pg_extension WHERE extname = 'postgis') AS postgis`);
    const mode = await geoMode();
    res.json({
      status: 'ok', database: 'connected', postgis: rows[0].postgis || null,
      geo_mode: mode, time: rows[0].time,
    });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'unavailable', error: err.message });
  }
});

/** Platform numbers for the landing page */
router.get('/stats', async (_req, res) => {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*) FROM stations s JOIN operator_profiles op ON op.user_id = s.operator_id
         WHERE s.status = 'active' AND op.status = 'approved')::int AS stations,
      (SELECT COUNT(*) FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
         WHERE s.status = 'active')::int AS chargers,
      (SELECT COUNT(DISTINCT city) FROM stations WHERE status = 'active')::int AS cities,
      (SELECT COUNT(*) FROM operator_profiles WHERE status = 'approved')::int AS operators,
      (SELECT COUNT(*) FROM users WHERE role = 'driver')::int AS drivers,
      (SELECT COUNT(*) FROM reservations WHERE status IN ('confirmed','completed'))::int AS reservations,
      (SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) FROM reviews) AS avg_rating`);
  res.json(rows[0]);
});

router.get('/meta', async (_req, res) => {
  const settings = await getSettings();
  const rules = await getBookingRules();
  res.json({
    settings: publicSettings(settings),
    connector_types: CONNECTOR_TYPES,
    charger_levels: CHARGER_LEVELS,
    amenities: AMENITIES,
    booking_rules: rules,
    timezone: config.timezone,
    currency: 'PKR',
  });
});

const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: config.isTest ? 10_000 : 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many messages. Please try again later.' } });

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  email: z.string().trim().email('Enter a valid e-mail address').max(200),
  subject: z.string().trim().min(3, 'Subject is required').max(200),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(5000),
});

router.post('/contact', contactLimiter, validate({ body: contactSchema }), async (req, res) => {
  const d = req.valid.body;
  const { rows } = await query(
    'INSERT INTO contact_messages (name, email, subject, message) VALUES ($1,$2,$3,$4) RETURNING id, created_at',
    [d.name, d.email, d.subject, d.message]);
  emit('admins', 'contact:new', { id: rows[0].id, subject: d.subject });
  res.status(201).json({ message: 'Thank you! Your message has been received.', id: rows[0].id });
});

export default router;
