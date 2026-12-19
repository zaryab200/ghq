import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { query, withTransaction } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { badRequest, conflict, unauthorized, forbidden } from '../utils/httpError.js';
import { password, phone, optionalText } from '../utils/schemas.js';
import { emit } from '../socket/index.js';
import { config } from '../config/env.js';
import { getSettings } from '../services/settings.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 10_000 : 30,
  skipSuccessfulRequests: true, // only failed attempts count, so demos with many logins are not blocked
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const PUBLIC_USER = `u.id, u.full_name, u.email, u.phone, u.role, u.status, u.vehicle_model, u.created_at,
  op.company_name, op.business_reg_no, op.business_phone, op.address AS business_address,
  op.status AS operator_status, op.rejection_reason`;

async function loadUser(id) {
  const { rows } = await query(
    `SELECT ${PUBLIC_USER} FROM users u LEFT JOIN operator_profiles op ON op.user_id = u.id WHERE u.id = $1`, [id]);
  return rows[0];
}

const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Name is too short').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200),
  phone,
  password,
  role: z.enum(['driver', 'operator']).default('driver'),
  vehicle_model: optionalText(120),
  company_name: z.string().trim().max(160).optional(),
  business_reg_no: optionalText(80),
  business_phone: phone,
  business_address: optionalText(300),
}).superRefine((d, ctx) => {
  if (d.role === 'operator' && (!d.company_name || d.company_name.length < 2)) {
    ctx.addIssue({ code: 'custom', path: ['company_name'], message: 'Company name is required for operators' });
  }
});

router.post('/register', authLimiter, validate({ body: registerSchema }), async (req, res) => {
  const d = req.valid.body;
  const settings = await getSettings();
  if (d.role === 'driver' && !settings.allow_driver_registration) {
    throw forbidden('New driver registrations are currently closed by the administrator.');
  }
  if (d.role === 'operator' && !settings.allow_operator_registration) {
    throw forbidden('New operator registrations are currently closed by the administrator.');
  }
  const exists = await query('SELECT 1 FROM users WHERE email = $1', [d.email]);
  if (exists.rowCount) throw conflict('An account with this e-mail already exists');
  const hash = await bcrypt.hash(d.password, 10);

  const userId = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, vehicle_model)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [d.full_name, d.email, d.phone ?? null, hash, d.role, d.role === 'driver' ? d.vehicle_model : null]
    );
    if (d.role === 'operator') {
      await c.query(
        `INSERT INTO operator_profiles (user_id, company_name, business_reg_no, business_phone, address)
         VALUES ($1,$2,$3,$4,$5)`,
        [rows[0].id, d.company_name, d.business_reg_no, d.business_phone ?? null, d.business_address]
      );
    }
    return rows[0].id;
  });

  const user = await loadUser(userId);
  if (user.role === 'operator') emit('admins', 'operator:registered', { id: user.id, company_name: user.company_name });
  res.status(201).json({ token: signToken(user), user });
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { email, password: pw } = req.valid.body;
  const { rows } = await query('SELECT id, password_hash, status FROM users WHERE email = $1', [email]);
  const row = rows[0];
  // Always run bcrypt to keep timing similar for unknown e-mails
  const ok = await bcrypt.compare(pw, row?.password_hash || '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
  if (!row || !ok) throw unauthorized('Incorrect e-mail or password');
  if (row.status !== 'active') throw forbidden('This account has been suspended. Contact support.');
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [row.id]);
  const user = await loadUser(row.id);
  res.json({ token: signToken(user), user });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await loadUser(req.user.id) });
});

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone,
  vehicle_model: optionalText(120),
  company_name: z.string().trim().min(2).max(160).optional(),
  business_reg_no: optionalText(80),
  business_phone: phone,
  business_address: optionalText(300),
});

router.put('/me', requireAuth, validate({ body: profileSchema }), async (req, res) => {
  const d = req.valid.body;
  await withTransaction(async (c) => {
    await c.query(
      `UPDATE users SET full_name = COALESCE($2, full_name), phone = $3,
              vehicle_model = $4, updated_at = now() WHERE id = $1`,
      [req.user.id, d.full_name ?? null, d.phone ?? null, d.vehicle_model]
    );
    if (req.user.role === 'operator') {
      await c.query(
        `UPDATE operator_profiles SET company_name = COALESCE($2, company_name), business_reg_no = $3,
                business_phone = $4, address = $5 WHERE user_id = $1`,
        [req.user.id, d.company_name ?? null, d.business_reg_no, d.business_phone ?? null, d.business_address]
      );
    }
  });
  res.json({ user: await loadUser(req.user.id) });
});

const pwSchema = z.object({ current_password: z.string().min(1), new_password: password });

router.put('/me/password', requireAuth, validate({ body: pwSchema }), async (req, res) => {
  const { current_password, new_password } = req.valid.body;
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current_password, rows[0].password_hash))) throw badRequest('Current password is incorrect');
  await query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1',
    [req.user.id, await bcrypt.hash(new_password, 10)]);
  res.json({ message: 'Password updated' });
});

export default router;
