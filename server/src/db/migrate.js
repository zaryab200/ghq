/**
 * Minimal SQL migration runner.
 *   npm run db:migrate          -> apply pending migrations
 *   node src/db/migrate.js --reset  -> DROP everything and re-apply (development only)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pool } from './pool.js';
import { config } from '../config/env.js';
import { geoMode, resetGeoMode } from './geo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export async function resetSchema() {
  if (config.isProd) throw new Error('Refusing to reset the schema in production');
  // Drop only ChargeFinder objects so extensions (PostGIS) stay installed.
  await pool.query(`
    DROP VIEW  IF EXISTS station_ratings;
    DROP TABLE IF EXISTS system_settings, contact_messages, reviews, reservations, charging_slots,
                         stations, operator_profiles, users, schema_migrations CASCADE;
    DROP TYPE  IF EXISTS user_role, user_status, operator_status, station_status,
                         connector_type, charger_level, slot_status, reservation_status, message_status CASCADE;
  `);
  resetGeoMode();
}

async function columnExists(table, column) {
  const { rows } = await pool.query(
    `SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`, [table, column]);
  return rows.length > 0;
}

/** Try to enable PostGIS. Returns true when it is available. */
async function enablePostgis(log) {
  if (process.env.DISABLE_POSTGIS === 'true') {
    log('[migrate] DISABLE_POSTGIS=true: PostGIS will not be used.');
    return false;
  }
  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS postgis');
    return true;
  } catch (err) {
    log(`[migrate] PostGIS is not available (${err.message.split('\n')[0]}).`);
    log('[migrate] Continuing WITHOUT PostGIS: nearby search will use the Haversine formula instead.');
    log('[migrate] To use PostGIS, install it (Windows: Stack Builder > Spatial Extensions > PostGIS),');
    log('[migrate] run "CREATE EXTENSION postgis;" as the postgres superuser, then "npm run db:migrate" again.');
    return false;
  }
}

export async function migrate({ log = console.log } = {}) {
  // Schema from the first ChargeFinder version (PostGIS-only `location` column, no lat/lng)
  // cannot be upgraded in place: it only ever held sample data, so ask for a reset.
  if (await columnExists('stations', 'location') && !(await columnExists('stations', 'latitude'))) {
    throw new Error(
      'Your database has the old ChargeFinder schema. Run "npm run db:reset" once to rebuild it with the sample data.');
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const { rows } = await pool.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.name));
  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      log(`[migrate] applied ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      let hint = '';
      if (/extension "(btree_gist|citext)"/.test(err.message)) {
        hint = '\nThe btree_gist and citext extensions ship with PostgreSQL. Run once as the postgres superuser:\n' +
          '  CREATE EXTENSION btree_gist; CREATE EXTENSION citext;';
      }
      throw new Error(`Migration ${file} failed: ${err.message}${hint}`);
    } finally {
      client.release();
    }
  }

  // Spatial column + GiST index, only when PostGIS is available.
  if (await enablePostgis(log)) {
    if (!(await columnExists('stations', 'location'))) {
      await pool.query(`
        ALTER TABLE stations ADD COLUMN location GEOGRAPHY(Point, 4326)
          GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED;
        CREATE INDEX IF NOT EXISTS idx_stations_location ON stations USING GIST(location);`);
      log('[migrate] PostGIS enabled: added stations.location (GEOGRAPHY) with a GiST index');
    }
  }
  resetGeoMode();
  log(`[migrate] geospatial mode: ${(await geoMode()) === 'postgis' ? 'PostGIS' : 'Haversine fallback (no PostGIS)'}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    try {
      if (process.argv.includes('--reset')) {
        await resetSchema();
        console.log('[migrate] schema reset');
      }
      await migrate();
      console.log('[migrate] database is up to date');
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  })();
}
