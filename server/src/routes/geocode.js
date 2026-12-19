/**
 * GET /api/geocode?q=Madina Town
 *
 * Location search for the map (FR-SRC-01 "search for charging stations by location").
 * Results come from three sources, in this order:
 *   1. Station addresses and areas stored in the ChargeFinder database.
 *   2. A small built-in list of Pakistani cities (works offline).
 *   3. OpenStreetMap Nominatim (free, no API key) for any other place name.
 *      Requests are cached and spaced at least 1 s apart, as the Nominatim
 *      usage policy requires. If Nominatim cannot be reached the first two
 *      sources are still returned.
 * The client then runs a "nearby" station search around the chosen place.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { config } from '../config/env.js';

const router = Router();

const CITIES = [
  ['Faisalabad', 31.4187, 73.0791], ['Lahore', 31.5204, 74.3587], ['Islamabad', 33.6844, 73.0479],
  ['Rawalpindi', 33.5651, 73.0169], ['Karachi', 24.8607, 67.0011], ['Multan', 30.1575, 71.5249],
  ['Peshawar', 34.0151, 71.5249], ['Gujranwala', 32.1877, 74.1945], ['Sialkot', 32.4945, 74.5229],
  ['Sargodha', 32.0836, 72.6711], ['Jhang', 31.2681, 72.3181], ['Sheikhupura', 31.7167, 73.985],
  ['Quetta', 30.1798, 66.975], ['Hyderabad', 25.396, 68.3578], ['Bahawalpur', 29.3956, 71.6836],
];

const cache = new Map(); // q -> { at, results }
const CACHE_MS = 24 * 3600 * 1000;
let lastExternalCall = 0;

async function nominatim(q) {
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.results;
  const wait = lastExternalCall + 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastExternalCall = Date.now();
  const url = new URL(config.geocoder.url);
  url.searchParams.set('q', q);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '6');
  if (config.geocoder.countryCodes) url.searchParams.set('countrycodes', config.geocoder.countryCodes);
  const res = await fetch(url, {
    headers: { 'User-Agent': config.geocoder.userAgent, 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Geocoder returned HTTP ${res.status}`);
  const data = await res.json();
  const results = data.map((p) => ({
    name: p.display_name.split(',').slice(0, 2).join(',').trim(),
    detail: p.display_name,
    lat: Number(p.lat),
    lng: Number(p.lon),
    source: 'openstreetmap',
  }));
  cache.set(key, { at: Date.now(), results });
  return results;
}

router.get('/', validate({ query: z.object({ q: z.string().trim().min(2, 'Type at least 2 characters').max(120) }) }), async (req, res) => {
  const q = req.valid.query.q;
  const term = `%${q}%`;
  const { rows } = await query(
    `SELECT s.name, s.address, s.city, s.latitude AS lat, s.longitude AS lng
       FROM stations s JOIN operator_profiles op ON op.user_id = s.operator_id
      WHERE s.status = 'active' AND op.status = 'approved'
        AND (s.address ILIKE $1 OR s.city ILIKE $1 OR s.name ILIKE $1)
      ORDER BY s.name LIMIT 5`, [term]);
  const local = rows.map((r) => ({ name: r.name, detail: `${r.address}`, lat: r.lat, lng: r.lng, source: 'station' }));
  const cities = CITIES.filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
    .map(([name, lat, lng]) => ({ name, detail: `${name}, Pakistan`, lat, lng, source: 'city' }));

  let external = [];
  let externalStatus = 'disabled';
  if (config.geocoder.enabled) {
    try {
      external = await nominatim(q);
      externalStatus = 'ok';
    } catch (err) {
      externalStatus = 'unavailable';
      if (!config.isTest) console.warn('[geocode] OpenStreetMap search unavailable:', err.message);
    }
  }
  res.json({ results: [...cities, ...local, ...external].slice(0, 10), external: externalStatus });
});

export default router;
