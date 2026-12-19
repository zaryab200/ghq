// Shared test bootstrap: points the app at TEST_DATABASE_URL, rebuilds the schema and seeds demo data.
process.env.NODE_ENV = 'test';
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://chargefinder:chargefinder@localhost:5432/chargefinder_test';
}
if (!/test/i.test(process.env.DATABASE_URL)) {
  throw new Error('Refusing to run tests: DATABASE_URL must point to a database whose name contains "test"');
}

const { createApp } = await import('../src/app.js');
const { migrate, resetSchema } = await import('../src/db/migrate.js');
const { seed, DEMO_PASSWORDS } = await import('../src/db/seed.js');
const { pool } = await import('../src/db/pool.js');
const request = (await import('supertest')).default;

export { pool, DEMO_PASSWORDS };

export async function freshDatabase() {
  await resetSchema();
  await migrate({ log: () => {} });
  await seed({ log: () => {} });
}

export const app = createApp();
export const api = () => request(app);

export async function login(email, password) {
  const res = await api().post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token;
}

export const tokens = {};
export async function loginDemoUsers() {
  tokens.admin = await login('admin@chargefinder.pk', DEMO_PASSWORDS.admin);
  tokens.operator = await login('operator@chargefinder.pk', DEMO_PASSWORDS.operator);
  tokens.operator2 = await login('voltpoint@chargefinder.pk', DEMO_PASSWORDS.operator);
  tokens.pendingOperator = await login('pending.operator@chargefinder.pk', DEMO_PASSWORDS.operator);
  tokens.driver = await login('driver@chargefinder.pk', DEMO_PASSWORDS.driver);
  tokens.driver2 = await login('sara@chargefinder.pk', DEMO_PASSWORDS.driver);
  tokens.driver3 = await login('hamza@chargefinder.pk', DEMO_PASSWORDS.driver);
  tokens.driver4 = await login('ayesha@chargefinder.pk', DEMO_PASSWORDS.driver);
  return tokens;
}

export const auth = (t) => ({ Authorization: `Bearer ${t}` });

/** A future start time aligned to 15 minutes, `hours` from now (plus a day offset to avoid seeded bookings). */
export function futureSlot(hours, dayOffset = 3) {
  const step = 15 * 60 * 1000;
  const t = Date.now() + dayOffset * 24 * 3600 * 1000 + hours * 3600 * 1000;
  return new Date(Math.ceil(t / step) * step).toISOString();
}

/** First slot id at a 24h station with a given status */
export async function findSlot({ status = 'available', is24 = true, level } = {}) {
  const { rows } = await pool.query(
    `SELECT cs.id, cs.station_id, s.operator_id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
      JOIN operator_profiles op ON op.user_id = s.operator_id
      WHERE cs.status = $1 AND s.is_24_hours = $2 AND op.status = 'approved' ${level ? 'AND cs.charger_level = $3' : ''}
      ORDER BY cs.id LIMIT 1`, level ? [status, is24, level] : [status, is24]);
  return rows[0];
}
