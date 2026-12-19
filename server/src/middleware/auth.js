import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { query } from '../db/pool.js';
import { unauthorized, forbidden } from '../utils/httpError.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export async function userFromToken(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.role, u.status, op.status AS operator_status
       FROM users u LEFT JOIN operator_profiles op ON op.user_id = u.id
      WHERE u.id = $1`,
    [payload.sub]
  );
  return rows[0] || null;
}

function extractToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

/** Requires a valid JWT and an active account. Sets req.user. */
export async function requireAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next(unauthorized());
  let user;
  try {
    user = await userFromToken(token);
  } catch {
    return next(unauthorized('Your session has expired. Please sign in again.'));
  }
  if (!user) return next(unauthorized('Account no longer exists'));
  if (user.status !== 'active') return next(forbidden('This account has been suspended. Contact support.'));
  req.user = user;
  next();
}

/** Attaches req.user when a valid token is present, otherwise continues anonymously. */
export async function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      const user = await userFromToken(token);
      if (user && user.status === 'active') req.user = user;
    } catch { /* ignore */ }
  }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};

/** Operators may only manage stations once an administrator approved them. */
export function requireApprovedOperator(req, _res, next) {
  if (req.user?.role === 'admin') return next();
  if (req.user?.role !== 'operator') return next(forbidden());
  if (req.user.operator_status !== 'approved') {
    return next(forbidden('Your operator account is awaiting administrator approval.'));
  }
  next();
}
