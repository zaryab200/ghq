import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const required = (name, fallback) => {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing required environment variable ${name}`);
  return v;
};

const nodeEnv = process.env.NODE_ENV || 'development';

if (!process.env.DATABASE_URL && nodeEnv === 'development') {
  console.warn('[config] server/.env not found or DATABASE_URL not set. Run "npm run setup" from the project root,\n' +
    '         or copy server/.env.example to server/.env. Using postgresql://postgres:postgres@localhost:5432/chargefinder');
}

export const config = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 5000),
  databaseUrl: required('DATABASE_URL', nodeEnv === 'test' ? process.env.TEST_DATABASE_URL
    : nodeEnv === 'development' ? 'postgresql://postgres:postgres@localhost:5432/chargefinder' : undefined),
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: required('JWT_SECRET', nodeEnv === 'production' ? undefined : 'dev-only-insecure-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  timezone: process.env.APP_TIMEZONE || 'Asia/Karachi',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',').map((s) => s.trim()).filter(Boolean),
  geocoder: {
    enabled: process.env.GEOCODER_ENABLED !== 'false',
    url: process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search',
    countryCodes: process.env.GEOCODER_COUNTRY_CODES ?? 'pk',
    userAgent: process.env.GEOCODER_USER_AGENT || 'ChargeFinder/1.0 (university project; EV charging station locator)',
  },
  bookingRules: {
    minMinutes: Number(process.env.BOOKING_MIN_MINUTES || 30),
    maxMinutes: Number(process.env.BOOKING_MAX_MINUTES || 240),
    maxDaysAhead: Number(process.env.BOOKING_MAX_DAYS_AHEAD || 14),
    slotStepMinutes: 15,
    maxActivePerDriver: Number(process.env.BOOKING_MAX_ACTIVE || 3),
  },
};

/**
 * CORS origin check. CLIENT_ORIGIN is a comma-separated list; an entry may use one
 * wildcard for the sub-domain, e.g. https://*.netlify.app (covers deploy previews).
 * Trailing slashes are ignored.
 */
export function isAllowedOrigin(origin) {
  if (!origin) return true; // same-origin requests, curl, server-to-server
  const o = origin.replace(/\/$/, '');
  return config.clientOrigins.some((entry) => {
    const e = entry.replace(/\/$/, '');
    if (!e.includes('*')) return e === o;
    const [prefix, suffix] = e.split('*');
    return o.startsWith(prefix) && o.endsWith(suffix) && !o.slice(prefix.length, o.length - suffix.length).includes('/');
  });
}

export const corsOrigin = (origin, cb) => cb(null, isAllowedOrigin(origin));

