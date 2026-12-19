// Admin system settings, system information and place-name (geocode) search.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// A stand-in for OpenStreetMap Nominatim so the external path is tested without internet access.
let stubCalls = 0;
const stub = http.createServer((req, res) => {
  stubCalls += 1;
  const q = new URL(req.url, 'http://x').searchParams.get('q');
  res.setHeader('Content-Type', 'application/json');
  if (q === 'fail please') { res.statusCode = 500; return res.end('[]'); }
  res.end(JSON.stringify([{ display_name: `${q}, Faisalabad District, Punjab, Pakistan`, lat: '31.45', lon: '73.13' }]));
});
await new Promise((r) => stub.listen(0, r));
process.env.GEOCODER_URL = `http://127.0.0.1:${stub.address().port}/search`;

const { api, auth, freshDatabase, loginDemoUsers, tokens, futureSlot, findSlot, pool } = await import('./helpers.js');

before(async () => {
  await freshDatabase();
  await loginDemoUsers();
});
after(async () => { await pool.end(); stub.close(); });

describe('FR-ADM-04: system settings and information', () => {
  test('only admins can read and change settings', async () => {
    for (const t of [tokens.driver, tokens.operator]) {
      assert.equal((await api().get('/api/admin/settings').set(auth(t))).status, 403);
      assert.equal((await api().put('/api/admin/settings').set(auth(t)).send({ announcement: 'x' })).status, 403);
    }
    assert.equal((await api().get('/api/admin/settings')).status, 401);
    const res = await api().get('/api/admin/settings').set(auth(tokens.admin));
    assert.equal(res.status, 200);
    assert.equal(res.body.settings.booking_max_active, 3);
    assert.equal(res.body.settings.allow_driver_registration, true);
  });

  test('settings are validated', async () => {
    const bad = await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ support_email: 'nope' });
    assert.equal(bad.status, 400);
    const step = await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ booking_min_minutes: 20 });
    assert.equal(step.status, 400);
    const order = await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ booking_min_minutes: 120, booking_max_minutes: 60 });
    assert.equal(order.status, 400);
  });

  test('announcement and contact details are saved and shown publicly', async () => {
    const res = await api().put('/api/admin/settings').set(auth(tokens.admin))
      .send({ announcement: 'Canal Road chargers upgraded to 150 kW', support_phone: '+92 41 1234567' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const meta = await api().get('/api/meta');
    assert.equal(meta.body.settings.announcement, 'Canal Road chargers upgraded to 150 kW');
    assert.equal(meta.body.settings.support_phone, '+92 41 1234567');
    const again = await api().get('/api/admin/settings').set(auth(tokens.admin));
    assert.equal(again.body.updated_by, 'System Administrator');
  });

  test('booking rules changed by the admin are enforced by the reservation API', async () => {
    const slot = await findSlot();
    await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ booking_max_minutes: 60 });
    const meta = await api().get('/api/meta');
    assert.equal(meta.body.booking_rules.maxMinutes, 60);
    const tooLong = await api().post('/api/reservations').set(auth(tokens.driver4))
      .send({ slot_id: slot.id, start_time: futureSlot(5, 5), duration_minutes: 90 });
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.body.error, /between 30 and 60/);
    const ok = await api().post('/api/reservations').set(auth(tokens.driver4))
      .send({ slot_id: slot.id, start_time: futureSlot(5, 5), duration_minutes: 60 });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ booking_max_minutes: 240 });
  });

  test('closing registrations blocks new sign-ups of that role only', async () => {
    await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ allow_operator_registration: false });
    const op = await api().post('/api/auth/register').send({
      full_name: 'Closed Op', email: 'closed.op@example.com', password: 'Passw0rd!', role: 'operator', company_name: 'Closed Co',
    });
    assert.equal(op.status, 403);
    const drv = await api().post('/api/auth/register').send({ full_name: 'Open Driver', email: 'open.driver@example.com', password: 'Passw0rd!' });
    assert.equal(drv.status, 201);
    await api().put('/api/admin/settings').set(auth(tokens.admin)).send({ allow_operator_registration: true });
  });

  test('system information reports database, geospatial mode and table sizes', async () => {
    const res = await api().get('/api/admin/system').set(auth(tokens.admin));
    assert.equal(res.status, 200);
    assert.match(res.body.database.version, /PostgreSQL/);
    assert.ok(['postgis', 'haversine'].includes(res.body.database.geo_mode));
    assert.equal(res.body.database.migrations, 2);
    const stations = res.body.tables.find((t) => t.name === 'stations');
    assert.equal(stations.rows, 12);
    assert.equal((await api().get('/api/admin/system').set(auth(tokens.driver))).status, 403);
  });
});

describe('FR-SRC-01: search by location (place names)', () => {
  test('finds station areas, cities and OpenStreetMap places', async () => {
    const res = await api().get('/api/geocode').query({ q: 'Madina Town' });
    assert.equal(res.status, 200);
    assert.equal(res.body.external, 'ok');
    const sources = res.body.results.map((r) => r.source);
    assert.ok(sources.includes('station'), 'station address match');
    assert.ok(sources.includes('openstreetmap'), 'external geocoder result');
    for (const r of res.body.results) { assert.equal(typeof r.lat, 'number'); assert.equal(typeof r.lng, 'number'); }

    const city = await api().get('/api/geocode').query({ q: 'lahore' });
    assert.deepEqual(city.body.results[0], { name: 'Lahore', detail: 'Lahore, Pakistan', lat: 31.5204, lng: 74.3587, source: 'city' });
  });

  test('results are cached and a geocoder outage still returns local results', async () => {
    const before = stubCalls;
    await api().get('/api/geocode').query({ q: 'Madina Town' });
    assert.equal(stubCalls, before, 'second identical search served from cache');
    const res = await api().get('/api/geocode').query({ q: 'fail please' });
    assert.equal(res.status, 200);
    assert.equal(res.body.external, 'unavailable');
  });

  test('a place found by search can drive the nearby station search', async () => {
    const place = (await api().get('/api/geocode').query({ q: 'Susan Road' })).body.results[0];
    const near = await api().get('/api/stations').query({ lat: place.lat, lng: place.lng, radius_km: 3 });
    assert.equal(near.status, 200);
    assert.ok(near.body.stations.length > 0);
    assert.ok(near.body.stations.every((s) => s.distance_km <= 3));
    assert.equal(near.body.stations[0].name, 'Susan Road Charging Station');
  });

  test('query validation', async () => {
    assert.equal((await api().get('/api/geocode').query({ q: 'a' })).status, 400);
    assert.equal((await api().get('/api/geocode')).status, 400);
  });
});
