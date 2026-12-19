import { distanceKmSql } from '../db/geo.js';

/**
 * Shared SQL fragments for station / slot reads.
 *
 * A slot's "live status" combines the operator-controlled hardware status with
 * reservations: an 'available' slot that has a confirmed reservation covering
 * the current moment is reported as 'reserved'.
 */
export const SLOT_LIVE_STATUS = `
  CASE
    WHEN cs.status <> 'available' THEN cs.status::text
    WHEN EXISTS (
      SELECT 1 FROM reservations r
       WHERE r.slot_id = cs.id AND r.status = 'confirmed'
         AND now() >= r.start_time AND now() < r.end_time
    ) THEN 'reserved'
    ELSE 'available'
  END`;

export const SLOT_COLUMNS = `
  cs.id, cs.station_id, cs.label, cs.connector_type, cs.charger_level, cs.power_kw, cs.price_per_kwh,
  cs.status, ${SLOT_LIVE_STATUS} AS live_status,
  (SELECT MIN(r.start_time) FROM reservations r
     WHERE r.slot_id = cs.id AND r.status = 'confirmed' AND r.start_time > now()) AS next_reservation_at`;

/** Station summary used by lists & the map. $distanceParams optional. */
export function stationSummarySelect({ withDistance = false, lngParam, latParam, geoMode = 'haversine' } = {}) {
  return `
  SELECT s.id, s.name, s.description, s.address, s.city, s.status, s.is_sample,
         s.amenities, s.is_24_hours,
         to_char(s.opening_time, 'HH24:MI') AS opening_time,
         to_char(s.closing_time, 'HH24:MI') AS closing_time,
         s.contact_phone, s.image_url, s.operator_id, s.created_at,
         s.latitude AS lat, s.longitude AS lng,
         op.company_name AS operator_name,
         COALESCE(sr.avg_rating, 0)   AS avg_rating,
         COALESCE(sr.review_count, 0) AS review_count,
         COALESCE(sl.total_slots, 0)     AS total_slots,
         COALESCE(sl.available_slots, 0) AS available_slots,
         COALESCE(sl.connector_types, '{}') AS connector_types,
         COALESCE(sl.charger_levels, '{}') AS charger_levels,
         sl.min_price, sl.max_price, sl.max_power
         ${withDistance ? `, ROUND(${distanceKmSql(geoMode, `$${latParam}`, `$${lngParam}`)}::numeric, 2) AS distance_km` : ''}
    FROM stations s
    JOIN users u ON u.id = s.operator_id
    LEFT JOIN operator_profiles op ON op.user_id = s.operator_id
    LEFT JOIN station_ratings sr ON sr.station_id = s.id
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS total_slots,
             COUNT(*) FILTER (WHERE (${SLOT_LIVE_STATUS}) = 'available')::int AS available_slots,
             ARRAY_AGG(DISTINCT cs.connector_type::text) AS connector_types,
             ARRAY_AGG(DISTINCT cs.charger_level::text) AS charger_levels,
             MIN(cs.price_per_kwh) AS min_price,
             MAX(cs.price_per_kwh) AS max_price,
             MAX(cs.power_kw) AS max_power
        FROM charging_slots cs WHERE cs.station_id = s.id
    ) sl ON TRUE`;
}

/** Visible to the public: active station, active operator account, approved operator. */
export const PUBLIC_STATION_FILTER = `s.status = 'active' AND u.status = 'active' AND op.status = 'approved'`;

export const CONNECTOR_TYPES = ['Type 2', 'CCS2', 'CHAdeMO', 'GB/T', 'Type 1'];
export const CHARGER_LEVELS = ['Level 2', 'DC Fast'];
/** Sensible default level for each connector (operators can override) */
export const DEFAULT_LEVEL = { 'Type 2': 'Level 2', 'Type 1': 'Level 2', CCS2: 'DC Fast', CHAdeMO: 'DC Fast', 'GB/T': 'DC Fast' };
export const AMENITIES = ['Wi-Fi', 'Restroom', 'Cafe', 'Parking', 'Shopping', 'Prayer Area', 'Waiting Lounge', 'CCTV', 'Restaurant', 'ATM'];
