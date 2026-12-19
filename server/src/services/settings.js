/**
 * System settings managed by administrators (Admin dashboard → System).
 * Stored as key/value rows in system_settings; anything not stored uses the
 * defaults below (booking defaults come from server/.env).
 */
import { z } from 'zod';
import { query } from '../db/pool.js';
import { config } from '../config/env.js';
import { badRequest } from '../utils/httpError.js';

export const settingsSchema = z.object({
  platform_name: z.string().trim().min(2).max(80),
  support_email: z.string().trim().email('Enter a valid support e-mail').max(200),
  support_phone: z.string().trim().max(40),
  support_hours: z.string().trim().max(80),
  announcement: z.string().trim().max(300),
  allow_driver_registration: z.boolean(),
  allow_operator_registration: z.boolean(),
  booking_min_minutes: z.number().int().min(15).max(240).refine((v) => v % 15 === 0, 'Must be a multiple of 15'),
  booking_max_minutes: z.number().int().min(15).max(720).refine((v) => v % 15 === 0, 'Must be a multiple of 15'),
  booking_max_days_ahead: z.number().int().min(1).max(60),
  booking_max_active: z.number().int().min(1).max(20),
});

export function defaultSettings() {
  return {
    platform_name: 'ChargeFinder',
    support_email: 'support@chargefinder.pk',
    support_phone: '+92 41 000 0000',
    support_hours: 'Mon–Sat, 9:00 AM – 6:00 PM',
    announcement: '',
    allow_driver_registration: true,
    allow_operator_registration: true,
    booking_min_minutes: config.bookingRules.minMinutes,
    booking_max_minutes: config.bookingRules.maxMinutes,
    booking_max_days_ahead: config.bookingRules.maxDaysAhead,
    booking_max_active: config.bookingRules.maxActivePerDriver,
  };
}

export async function getSettings(db = { query }) {
  const { rows } = await db.query('SELECT key, value FROM system_settings');
  const out = defaultSettings();
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out;
}

export async function updateSettings(patch, userId) {
  const merged = { ...(await getSettings()), ...patch };
  if (merged.booking_min_minutes > merged.booking_max_minutes) {
    throw badRequest('Minimum duration cannot be longer than the maximum duration');
  }
  for (const [key, value] of Object.entries(patch)) {
    await query(
      `INSERT INTO system_settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [key, JSON.stringify(value), userId]);
  }
  return getSettings();
}

/** Booking rules in the shape reservationService expects. */
export async function getBookingRules(db) {
  const s = await getSettings(db);
  return {
    minMinutes: s.booking_min_minutes,
    maxMinutes: s.booking_max_minutes,
    maxDaysAhead: s.booking_max_days_ahead,
    maxActivePerDriver: s.booking_max_active,
    slotStepMinutes: config.bookingRules.slotStepMinutes,
  };
}

/** Settings that are safe to show to everyone. */
export function publicSettings(s) {
  return {
    platform_name: s.platform_name,
    support_email: s.support_email,
    support_phone: s.support_phone,
    support_hours: s.support_hours,
    announcement: s.announcement,
    allow_driver_registration: s.allow_driver_registration,
    allow_operator_registration: s.allow_operator_registration,
  };
}
