/**
 * Geospatial helpers.
 *
 * ChargeFinder uses PostGIS when it is installed (as specified in the Project
 * Proposal): stations get a GEOGRAPHY(Point) column with a GiST index, and
 * radius / distance queries use ST_DWithin and ST_Distance.
 *
 * If PostGIS is NOT installed (a common problem on Windows PCs), the app still
 * works: it falls back to the Haversine great-circle formula on the plain
 * latitude / longitude columns. Results are the same to within a few metres.
 *
 * The mode is detected once from the database and cached.
 */
import { pool } from './pool.js';

let modePromise = null;

/** Returns 'postgis' or 'haversine' (cached). */
export function geoMode() {
  if (!modePromise) {
    modePromise = pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'stations' AND column_name = 'location'
       ) AS has_column`
    ).then(({ rows }) => (rows[0].has_column ? 'postgis' : 'haversine'))
      .catch((err) => { modePromise = null; throw err; });
  }
  return modePromise;
}

/** Forget the cached mode (after a migration / reset). */
export function resetGeoMode() { modePromise = null; }

const HAVERSINE_KM = (latP, lngP) => `(6371.0088 * 2 * ASIN(SQRT(
    POWER(SIN(RADIANS(s.latitude - ${latP}) / 2), 2) +
    COS(RADIANS(${latP})) * COS(RADIANS(s.latitude)) * POWER(SIN(RADIANS(s.longitude - ${lngP}) / 2), 2))))`;

/** SQL expression: distance in km from station alias `s` to the point ($lat, $lng). */
export function distanceKmSql(mode, latP, lngP) {
  return mode === 'postgis'
    ? `(ST_Distance(s.location, ST_SetSRID(ST_MakePoint(${lngP}, ${latP}), 4326)::geography) / 1000)`
    : HAVERSINE_KM(latP, lngP);
}

/** SQL condition: station alias `s` is within radiusP metres of ($lat, $lng). */
export function withinSql(mode, latP, lngP, radiusMetresP) {
  return mode === 'postgis'
    ? `ST_DWithin(s.location, ST_SetSRID(ST_MakePoint(${lngP}, ${latP}), 4326)::geography, ${radiusMetresP})`
    : `${HAVERSINE_KM(latP, lngP)} * 1000 <= ${radiusMetresP}`;
}
