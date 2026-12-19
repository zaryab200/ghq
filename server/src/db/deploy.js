/**
 * Start-up step for hosted deployments (Render, Railway…):
 *   node src/db/deploy.js && node src/index.js       (npm run start:prod)
 * 1. Applies pending migrations (PostGIS is used when the database offers it).
 * 2. When SEED_IF_EMPTY=true and the database has no users yet, loads the sample data once.
 *    Existing data is never wiped.
 */
import { migrate } from './migrate.js';
import { seed, DEMO_PASSWORDS } from './seed.js';
import { pool } from './pool.js';

try {
  await migrate();
  if (process.env.SEED_IF_EMPTY === 'true') {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM users');
    if (rows[0].n === 0) {
      await seed();
      console.log(`[deploy] sample data loaded. Demo logins: admin@chargefinder.pk / ${DEMO_PASSWORDS.admin}, ` +
        `operator@chargefinder.pk / ${DEMO_PASSWORDS.operator}, driver@chargefinder.pk / ${DEMO_PASSWORDS.driver}`);
    } else {
      console.log(`[deploy] database already has ${rows[0].n} users; sample data not loaded.`);
    }
  }
} catch (err) {
  console.error('[deploy] database preparation failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
