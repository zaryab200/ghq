import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { BOOKING } from '../lib/constants';
import { useSocketEvent } from './useSocket';

/**
 * Platform settings managed by the administrator (booking rules, support contacts,
 * announcement). Fetched once from /api/meta and shared by every component;
 * refreshed live when the admin saves new settings.
 */
const FALLBACK = {
  settings: {
    platform_name: 'ChargeFinder', support_email: 'support@chargefinder.pk', support_phone: '+92 41 000 0000',
    support_hours: 'Mon–Sat, 9:00 AM – 6:00 PM', announcement: '', allow_driver_registration: true, allow_operator_registration: true,
  },
  booking_rules: { minMinutes: BOOKING.minMinutes, maxMinutes: BOOKING.maxMinutes, maxDaysAhead: BOOKING.maxDaysAhead, slotStepMinutes: BOOKING.stepMinutes },
};

let cache = null;
let inflight = null;
const listeners = new Set();

function load(force = false) {
  if (!force && (cache || inflight)) return inflight;
  inflight = api.get('/meta')
    .then((r) => { cache = r.data; listeners.forEach((fn) => fn(cache)); })
    .catch(() => {})
    .finally(() => { inflight = null; });
  return inflight;
}

export function refreshMeta() { return load(true); }

export function useMeta() {
  const [meta, setMeta] = useState(cache || FALLBACK);
  useEffect(() => {
    listeners.add(setMeta);
    if (cache) setMeta(cache); else load();
    return () => listeners.delete(setMeta);
  }, []);
  useSocketEvent('settings:changed', () => refreshMeta());
  return meta;
}
