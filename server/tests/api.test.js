import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  api, auth, freshDatabase, loginDemoUsers, tokens, futureSlot, findSlot, pool, login, DEMO_PASSWORDS,
} from './helpers.js';
import { geoMode } from '../src/db/geo.js';

before(async () => {
  await freshDatabase();
  await loginDemoUsers();
});
after(async () => { await pool.end(); });

// ---------------------------------------------------------------------------
describe('FR-USR: registration, login and security', () => {
  test('health check reports database + geospatial mode', async () => {
    const res = await api().get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.database, 'connected');
    if (process.env.DISABLE_POSTGIS === 'true') assert.equal(res.body.geo_mode, 'haversine');
    else { assert.equal(res.body.geo_mode, 'postgis'); assert.match(res.body.postgis, /^3\./); }
  });

  test('driver can register and receives a token', async () => {
    const res = await api().post('/api/auth/register').send({
      full_name: 'Test Driver', email: 'New.Driver@Example.com', password: 'Passw0rd!', vehicle_model: 'Tesla Model 3',
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'driver');
    assert.equal(res.body.user.email, 'new.driver@example.com');
    assert.equal(res.body.user.password_hash, undefined, 'password hash must never be returned');
  });

  test('duplicate e-mail is rejected (case-insensitive)', async () => {
    const res = await api().post('/api/auth/register').send({ full_name: 'Dup', email: 'NEW.DRIVER@example.com', password: 'Passw0rd!' });
    assert.equal(res.status, 409);
  });

  test('weak password and invalid e-mail are rejected', async () => {
    assert.equal((await api().post('/api/auth/register').send({ full_name: 'Weak', email: 'weak@example.com', password: 'short' })).status, 400);
    assert.equal((await api().post('/api/auth/register').send({ full_name: 'Bad', email: 'not-an-email', password: 'Passw0rd!' })).status, 400);
  });

  test('operator registration needs a company and starts as pending', async () => {
    const bad = await api().post('/api/auth/register').send({ full_name: 'Op', email: 'op.x@example.com', password: 'Passw0rd!', role: 'operator' });
    assert.equal(bad.status, 400);
    const res = await api().post('/api/auth/register').send({
      full_name: 'New Operator', email: 'op.new@example.com', password: 'Passw0rd!', role: 'operator', company_name: 'Test Charging Ltd',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.operator_status, 'pending');
  });

  test('registration cannot create an admin', async () => {
    const res = await api().post('/api/auth/register').send({ full_name: 'Sneaky', email: 'sneaky@example.com', password: 'Passw0rd!', role: 'admin' });
    assert.equal(res.status, 400);
  });

  test('wrong password is rejected; correct password logs in', async () => {
    assert.equal((await api().post('/api/auth/login').send({ email: 'driver@chargefinder.pk', password: 'nope1234' })).status, 401);
    assert.equal((await api().post('/api/auth/login').send({ email: 'unknown@x.com', password: 'nope1234' })).status, 401);
    const ok = await api().post('/api/auth/login').send({ email: 'driver@chargefinder.pk', password: DEMO_PASSWORDS.driver });
    assert.equal(ok.status, 200);
  });

  test('protected routes refuse missing or forged tokens', async () => {
    assert.equal((await api().get('/api/auth/me')).status, 401);
    assert.equal((await api().get('/api/auth/me').set(auth('forged.token.value'))).status, 401);
    assert.equal((await api().get('/api/reservations/mine')).status, 401);
    assert.equal((await api().get('/api/operator/overview')).status, 401);
    assert.equal((await api().get('/api/admin/overview')).status, 401);
  });

  test('role-based access control', async () => {
    assert.equal((await api().get('/api/admin/users').set(auth(tokens.driver))).status, 403);
    assert.equal((await api().get('/api/admin/users').set(auth(tokens.operator))).status, 403);
    assert.equal((await api().get('/api/operator/stations').set(auth(tokens.driver))).status, 403);
    assert.equal((await api().post('/api/reservations').set(auth(tokens.operator)).send({})).status, 403);
  });

  test('pending operator can see status but cannot manage stations', async () => {
    const s = await api().get('/api/operator/status').set(auth(tokens.pendingOperator));
    assert.equal(s.status, 200);
    assert.equal(s.body.profile.status, 'pending');
    assert.equal((await api().get('/api/operator/stations').set(auth(tokens.pendingOperator))).status, 403);
  });

  test('profile update and password change', async () => {
    const p = await api().put('/api/auth/me').set(auth(tokens.driver4)).send({ full_name: 'Ayesha N.', vehicle_model: 'Kia EV6', phone: '+92 300 1234567' });
    assert.equal(p.status, 200);
    assert.equal(p.body.user.vehicle_model, 'Kia EV6');
    assert.equal((await api().put('/api/auth/me/password').set(auth(tokens.driver4)).send({ current_password: 'wrong', new_password: 'NewPass123' })).status, 400);
    assert.equal((await api().put('/api/auth/me/password').set(auth(tokens.driver4)).send({ current_password: DEMO_PASSWORDS.driver, new_password: 'NewPass123' })).status, 200);
    tokens.driver4 = await login('ayesha@chargefinder.pk', 'NewPass123');
  });
});

// ---------------------------------------------------------------------------
describe('FR-SRC / FR-STN: search, map, nearby, filters, details', () => {
  test('lists all public sample stations with coordinates', async () => {
    const res = await api().get('/api/stations');
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 12);
    for (const s of res.body.stations) {
      assert.equal(typeof s.lat, 'number');
      assert.equal(typeof s.lng, 'number');
      assert.equal(s.is_sample, true);
    }
  });

  test('nearby search returns stations sorted by distance within radius (PostGIS)', async () => {
    const res = await api().get('/api/stations').query({ lat: 31.4187, lng: 73.0791, radius_km: 2 });
    assert.equal(res.status, 200);
    assert.ok(res.body.count >= 1);
    const d = res.body.stations.map((s) => s.distance_km);
    assert.deepEqual(d, [...d].sort((a, b) => a - b));
    assert.ok(d.every((x) => x <= 2));
    assert.equal(res.body.stations[0].name, 'Clock Tower City Centre Chargers');
  });

  test('text search by name/area', async () => {
    const res = await api().get('/api/stations').query({ q: 'canal' });
    assert.ok(res.body.stations.every((s) => /canal/i.test(s.name + s.address)));
    assert.ok(res.body.count >= 1);
  });

  test('connector type filter', async () => {
    const res = await api().get('/api/stations').query({ connector: 'CHAdeMO' });
    assert.ok(res.body.count >= 1);
    assert.ok(res.body.stations.every((s) => s.connector_types.includes('CHAdeMO')));
    assert.equal((await api().get('/api/stations').query({ connector: 'Tesla' })).status, 400);
  });

  test('charger level filter (Level 2 / DC Fast)', async () => {
    const dc = await api().get('/api/stations').query({ level: 'DC Fast' });
    assert.ok(dc.body.stations.every((s) => s.charger_levels.includes('DC Fast')));
    const l2 = await api().get('/api/stations').query({ level: 'Level 2' });
    assert.ok(l2.body.stations.every((s) => s.charger_levels.includes('Level 2')));
    assert.notEqual(dc.body.count, 0);
  });

  test('station details include plugs, prices, live status and rating', async () => {
    const res = await api().get('/api/stations/1');
    assert.equal(res.status, 200);
    const st = res.body.station;
    assert.ok(st.slots.length > 0);
    for (const sl of st.slots) {
      assert.ok(['available', 'occupied', 'maintenance', 'offline', 'reserved'].includes(sl.live_status));
      assert.equal(typeof sl.price_per_kwh, 'number');
      assert.ok(['Level 2', 'DC Fast'].includes(sl.charger_level));
    }
    assert.equal((await api().get('/api/stations/99999')).status, 404);
    assert.equal((await api().get('/api/stations/abc')).status, 400);
  });

  test('a slot with a reservation in progress is reported as reserved', async () => {
    const res = await api().get('/api/stations/4');
    assert.ok(res.body.station.slots.some((s) => s.live_status === 'reserved'));
  });

  test('availability endpoint returns booked ranges per slot without personal data', async () => {
    const from = new Date(); const to = new Date(Date.now() + 2 * 86400000);
    const res = await api().get('/api/stations/1/availability').query({ from: from.toISOString(), to: to.toISOString() });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.slots));
    const booked = res.body.slots.flatMap((s) => s.booked);
    assert.ok(booked.length >= 1);
    assert.deepEqual(Object.keys(booked[0]).sort(), ['end', 'start']);
  });
});

// ---------------------------------------------------------------------------
describe('FR-RES: reservations and duplicate-booking protection', () => {
  let slot; let reservationId;

  before(async () => { slot = await findSlot(); });

  test('driver books an available slot; cost is calculated server-side', async () => {
    const res = await api().post('/api/reservations').set(auth(tokens.driver)).send({
      slot_id: slot.id, start_time: futureSlot(2), duration_minutes: 60, estimated_kwh: 450,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const r = res.body.reservation;
    assert.match(r.reference, /^CF-[A-Z0-9]{8}$/);
    assert.equal(r.status, 'confirmed');
    assert.ok(r.estimated_kwh <= r.power_kw, 'kWh is capped to what the charger can deliver');
    assert.equal(r.estimated_cost, +(r.estimated_kwh * r.price_per_kwh).toFixed(2));
    reservationId = r.id;
  });

  test('another driver cannot book an overlapping time on the same slot', async () => {
    const res = await api().post('/api/reservations').set(auth(tokens.driver2)).send({
      slot_id: slot.id, start_time: futureSlot(2.5), duration_minutes: 60,
    });
    assert.equal(res.status, 409);
  });

  test('back-to-back booking right after the existing one is allowed', async () => {
    const res = await api().post('/api/reservations').set(auth(tokens.driver2)).send({
      slot_id: slot.id, start_time: futureSlot(3), duration_minutes: 30,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  });

  test('a driver cannot hold two overlapping reservations on different slots', async () => {
    const other = await pool.query(`SELECT cs.id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
      WHERE cs.status = 'available' AND s.is_24_hours AND cs.id <> $1 ORDER BY cs.id DESC LIMIT 1`, [slot.id]);
    const res = await api().post('/api/reservations').set(auth(tokens.driver)).send({
      slot_id: other.rows[0].id, start_time: futureSlot(2), duration_minutes: 30,
    });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /already have reservation/);
  });

  test('concurrent requests for the same slot: exactly one succeeds', async () => {
    const start = futureSlot(10);
    const drivers = [tokens.driver, tokens.driver2, tokens.driver3, tokens.driver4];
    const results = await Promise.all(drivers.map((t) =>
      api().post('/api/reservations').set(auth(t)).send({ slot_id: slot.id, start_time: start, duration_minutes: 60 })));
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409, 409]);
  });

  test('database EXCLUDE constraint blocks overlaps even if the API is bypassed', async () => {
    const r = await pool.query('SELECT * FROM reservations WHERE id = $1', [reservationId]);
    const row = r.rows[0];
    await assert.rejects(
      pool.query(`INSERT INTO reservations (reference, user_id, station_id, slot_id, start_time, end_time, estimated_kwh, price_per_kwh, estimated_cost)
                  VALUES ('CF-TESTDUP1', $1, $2, $3, $4, $5, 1, 1, 1)`,
      [row.user_id === 5 ? 6 : 5, row.station_id, row.slot_id, row.start_time, row.end_time]),
      (err) => err.code === '23P01');
  });

  test('validation: past start, misaligned start, bad duration, too far ahead', async () => {
    const send = (body) => api().post('/api/reservations').set(auth(tokens.driver3)).send({ slot_id: slot.id, ...body });
    assert.equal((await send({ start_time: new Date(Date.now() - 3 * 3600000).toISOString(), duration_minutes: 60 })).status, 400);
    const mis = new Date(futureSlot(30)); mis.setUTCMinutes(7);
    assert.equal((await send({ start_time: mis.toISOString(), duration_minutes: 60 })).status, 400);
    assert.equal((await send({ start_time: futureSlot(30), duration_minutes: 20 })).status, 400);
    assert.equal((await send({ start_time: futureSlot(30), duration_minutes: 600 })).status, 400);
    assert.equal((await send({ start_time: futureSlot(0, 30), duration_minutes: 60 })).status, 400);
    assert.equal((await send({ start_time: 'tomorrow', duration_minutes: 60 })).status, 400);
  });

  test('slots under maintenance cannot be booked', async () => {
    const m = await findSlot({ status: 'maintenance', is24: false });
    const res = await api().post('/api/reservations').set(auth(tokens.driver3)).send({ slot_id: m.id, start_time: futureSlot(4), duration_minutes: 60 });
    assert.equal(res.status, 409);
  });

  test('bookings outside opening hours are rejected', async () => {
    // Clock Tower station: 08:00–23:00 Asia/Karachi. 02:00 PKT = 21:00 UTC previous day.
    const { rows } = await pool.query(`SELECT cs.id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
      WHERE s.name LIKE 'Clock Tower%' AND cs.status = 'available' LIMIT 1`);
    const d = new Date(Date.now() + 3 * 86400000); d.setUTCHours(21, 0, 0, 0);
    const res = await api().post('/api/reservations').set(auth(tokens.driver3)).send({ slot_id: rows[0].id, start_time: d.toISOString(), duration_minutes: 60 });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /open 08:00/);
  });

  test('driver sees upcoming reservations and history', async () => {
    const up = await api().get('/api/reservations/mine?scope=upcoming').set(auth(tokens.driver));
    assert.equal(up.status, 200);
    assert.ok(up.body.reservations.some((r) => r.id === reservationId));
    const past = await api().get('/api/reservations/mine?scope=past').set(auth(tokens.driver));
    assert.ok(past.body.reservations.length > 0);
    assert.ok(past.body.reservations.every((r) => r.status !== 'confirmed' || new Date(r.end_time) <= new Date()));
  });

  test('drivers cannot see or cancel other drivers\' reservations', async () => {
    assert.equal((await api().get(`/api/reservations/${reservationId}`).set(auth(tokens.driver2))).status, 404);
    assert.equal((await api().patch(`/api/reservations/${reservationId}/cancel`).set(auth(tokens.driver2)).send({})).status, 404);
  });

  test('driver cancels; the slot becomes bookable again; double-cancel is rejected', async () => {
    const c = await api().patch(`/api/reservations/${reservationId}/cancel`).set(auth(tokens.driver)).send({ reason: 'Plans changed' });
    assert.equal(c.status, 200);
    assert.equal(c.body.reservation.status, 'cancelled');
    assert.equal((await api().patch(`/api/reservations/${reservationId}/cancel`).set(auth(tokens.driver)).send({})).status, 409);
    const rebook = await api().post('/api/reservations').set(auth(tokens.driver3)).send({ slot_id: slot.id, start_time: futureSlot(2), duration_minutes: 60 });
    assert.equal(rebook.status, 201, JSON.stringify(rebook.body));
  });
});

// ---------------------------------------------------------------------------
describe('FR-OPR: operator dashboard and station management', () => {
  let stationId; let slotId;

  test('overview returns totals and 14-day chart data', async () => {
    const res = await api().get('/api/operator/overview').set(auth(tokens.operator));
    assert.equal(res.status, 200);
    assert.equal(res.body.daily.length, 14);
    assert.ok(res.body.totals.stations >= 1);
  });

  test('operator creates a station with a stored location (PostGIS geography when installed)', async () => {
    const res = await api().post('/api/operator/stations').set(auth(tokens.operator)).send({
      name: 'Test Station Alpha', address: 'Test Address, Faisalabad', lat: 31.42, lng: 73.08,
      is_24_hours: false, opening_time: '09:00', closing_time: '21:00', amenities: ['Wi-Fi', 'Parking'],
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    stationId = res.body.station.id;
    const { rows } = await pool.query('SELECT latitude lat, longitude lng FROM stations WHERE id = $1', [stationId]);
    assert.deepEqual(rows[0], { lat: 31.42, lng: 73.08 });
    if ((await geoMode()) === 'postgis') {
      const g = await pool.query('SELECT ST_Y(location::geometry) lat, ST_X(location::geometry) lng FROM stations WHERE id = $1', [stationId]);
      assert.deepEqual(g.rows[0], { lat: 31.42, lng: 73.08 });
    }
  });

  test('station validation', async () => {
    const bad = await api().post('/api/operator/stations').set(auth(tokens.operator)).send({ name: 'X', address: '', lat: 200, lng: 73 });
    assert.equal(bad.status, 400);
    const hours = await api().post('/api/operator/stations').set(auth(tokens.operator)).send({
      name: 'Bad hours', address: 'Somewhere long', lat: 31, lng: 73, is_24_hours: false, opening_time: '22:00', closing_time: '08:00',
    });
    assert.equal(hours.status, 400);
  });

  test('operator adds a charger (default level derived from connector) and edits price', async () => {
    const res = await api().post(`/api/operator/stations/${stationId}/slots`).set(auth(tokens.operator)).send({
      label: 'DC-1', connector_type: 'CCS2', power_kw: 60, price_per_kwh: 90,
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.slot.charger_level, 'DC Fast');
    slotId = res.body.slot.id;
    const dup = await api().post(`/api/operator/stations/${stationId}/slots`).set(auth(tokens.operator)).send({ label: 'DC-1', connector_type: 'Type 2', power_kw: 22, price_per_kwh: 70 });
    assert.equal(dup.status, 409);
    const upd = await api().put(`/api/operator/slots/${slotId}`).set(auth(tokens.operator)).send({
      label: 'DC-1', connector_type: 'CCS2', power_kw: 60, price_per_kwh: 99.5, status: 'available',
    });
    assert.equal(upd.body.slot.price_per_kwh, 99.5);
  });

  test('new station appears on the public map', async () => {
    const res = await api().get(`/api/stations/${stationId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.station.slots[0].price_per_kwh, 99.5);
  });

  test('operator cannot touch another operator\'s station or charger', async () => {
    assert.equal((await api().put(`/api/operator/stations/${stationId}`).set(auth(tokens.operator2)).send({
      name: 'Hijack', address: 'Somewhere long', lat: 31, lng: 73 })).status, 404);
    assert.equal((await api().patch(`/api/operator/slots/${slotId}/status`).set(auth(tokens.operator2)).send({ status: 'offline' })).status, 404);
    assert.equal((await api().delete(`/api/operator/stations/${stationId}`).set(auth(tokens.operator2))).status, 404);
  });

  test('status toggle hides availability; inactive station disappears from the public map', async () => {
    const t = await api().patch(`/api/operator/slots/${slotId}/status`).set(auth(tokens.operator)).send({ status: 'maintenance' });
    assert.equal(t.body.slot.status, 'maintenance');
    await api().put(`/api/operator/stations/${stationId}`).set(auth(tokens.operator)).send({
      name: 'Test Station Alpha', address: 'Test Address, Faisalabad', lat: 31.42, lng: 73.08, status: 'inactive' });
    assert.equal((await api().get(`/api/stations/${stationId}`)).status, 404);
  });

  test('operator sees and manages bookings at own stations only', async () => {
    const list = await api().get('/api/operator/reservations').set(auth(tokens.operator));
    assert.equal(list.status, 200);
    const own = await pool.query('SELECT id FROM stations WHERE operator_id = (SELECT id FROM users WHERE email = $1)', ['operator@chargefinder.pk']);
    const ownIds = new Set(own.rows.map((r) => r.id));
    assert.ok(list.body.reservations.every((r) => ownIds.has(r.station_id)));
    const upcoming = list.body.reservations.find((r) => r.status === 'confirmed' && new Date(r.start_time) > new Date());
    assert.ok(upcoming, 'seeded upcoming reservation expected');
    const early = await api().patch(`/api/operator/reservations/${upcoming.id}/status`).set(auth(tokens.operator)).send({ status: 'completed' });
    assert.equal(early.status, 400);
    const cancel = await api().patch(`/api/operator/reservations/${upcoming.id}/status`).set(auth(tokens.operator)).send({ status: 'cancelled', reason: 'Charger fault' });
    assert.equal(cancel.status, 200);
    const foreign = await api().patch(`/api/operator/reservations/${upcoming.id}/status`).set(auth(tokens.operator2)).send({ status: 'cancelled' });
    assert.equal(foreign.status, 404);
  });

  test('station with upcoming bookings cannot be deleted; empty one can', async () => {
    const busy = await pool.query(`SELECT r.station_id FROM reservations r JOIN stations s ON s.id = r.station_id
       JOIN users u ON u.id = s.operator_id WHERE u.email = 'voltpoint@chargefinder.pk' AND r.status = 'confirmed' AND r.end_time > now() LIMIT 1`);
    assert.equal((await api().delete(`/api/operator/stations/${busy.rows[0].station_id}`).set(auth(tokens.operator2))).status, 409);
    assert.equal((await api().delete(`/api/operator/slots/${slotId}`).set(auth(tokens.operator))).status, 200);
    assert.equal((await api().delete(`/api/operator/stations/${stationId}`).set(auth(tokens.operator))).status, 200);
  });

  test('operator replies to a review', async () => {
    const list = await api().get('/api/operator/reviews').set(auth(tokens.operator));
    assert.ok(list.body.reviews.length > 0);
    const res = await api().patch(`/api/operator/reviews/${list.body.reviews[0].id}/reply`).set(auth(tokens.operator)).send({ reply: 'Thanks!' });
    assert.equal(res.body.review.operator_reply, 'Thanks!');
  });
});

// ---------------------------------------------------------------------------
describe('Reviews and ratings', () => {
  test('a driver without a completed session cannot review', async () => {
    const reg = await api().post('/api/auth/register').send({ full_name: 'Fresh', email: 'fresh@example.com', password: 'Passw0rd!' });
    const res = await api().post('/api/stations/1/reviews').set(auth(reg.body.token)).send({ rating: 5, comment: 'Great' });
    assert.equal(res.status, 403);
  });

  test('eligible driver reviews, edits (upsert) and the average updates', async () => {
    const { rows } = await pool.query(`SELECT r.station_id FROM reservations r JOIN users u ON u.id = r.user_id
      WHERE u.email = 'driver@chargefinder.pk' AND r.status = 'completed' LIMIT 1`);
    const sid = rows[0].station_id;
    const a = await api().post(`/api/stations/${sid}/reviews`).set(auth(tokens.driver)).send({ rating: 1, comment: 'Test' });
    assert.ok([200, 201].includes(a.status));
    const b = await api().post(`/api/stations/${sid}/reviews`).set(auth(tokens.driver)).send({ rating: 5, comment: 'Updated' });
    assert.equal(b.status, 200);
    const list = await api().get(`/api/stations/${sid}/reviews`);
    assert.equal(list.body.reviews.filter((r) => r.comment === 'Updated').length, 1);
    const st = await api().get(`/api/stations/${sid}`);
    const { rows: avg } = await pool.query('SELECT ROUND(AVG(rating)::numeric,1)::float AS a FROM reviews WHERE station_id = $1', [sid]);
    assert.equal(st.body.station.avg_rating, avg[0].a);
    assert.equal((await api().post(`/api/stations/${sid}/reviews`).set(auth(tokens.driver)).send({ rating: 6 })).status, 400);
  });
});

// ---------------------------------------------------------------------------
describe('FR-ADM: administrator management', () => {
  test('overview, users, operators, stations, reservations, messages', async () => {
    for (const path of ['overview', 'users', 'operators', 'stations', 'reservations', 'reviews', 'messages']) {
      const res = await api().get(`/api/admin/${path}`).set(auth(tokens.admin));
      assert.equal(res.status, 200, path);
    }
    const ops = await api().get('/api/admin/operators?status=pending').set(auth(tokens.admin));
    assert.ok(ops.body.operators.every((o) => o.status === 'pending'));
  });

  test('approving a pending operator unlocks station management', async () => {
    const ops = await api().get('/api/admin/operators?status=pending').set(auth(tokens.admin));
    const pending = ops.body.operators.find((o) => o.email === 'pending.operator@chargefinder.pk');
    const res = await api().patch(`/api/admin/operators/${pending.id}`).set(auth(tokens.admin)).send({ status: 'approved' });
    assert.equal(res.status, 200);
    assert.equal((await api().get('/api/operator/stations').set(auth(tokens.pendingOperator))).status, 200);
  });

  test('suspending a user blocks login and existing tokens', async () => {
    const users = await api().get('/api/admin/users?q=hamza').set(auth(tokens.admin));
    const hamza = users.body.users[0];
    assert.equal((await api().patch(`/api/admin/users/${hamza.id}`).set(auth(tokens.admin)).send({ status: 'suspended' })).status, 200);
    assert.equal((await api().get('/api/auth/me').set(auth(tokens.driver3))).status, 403);
    assert.equal((await api().post('/api/auth/login').send({ email: 'hamza@chargefinder.pk', password: DEMO_PASSWORDS.driver })).status, 403);
    await api().patch(`/api/admin/users/${hamza.id}`).set(auth(tokens.admin)).send({ status: 'active' });
    assert.equal((await api().get('/api/auth/me').set(auth(tokens.driver3))).status, 200);
  });

  test('admin cannot suspend or delete themselves', async () => {
    const me = await api().get('/api/auth/me').set(auth(tokens.admin));
    assert.equal((await api().patch(`/api/admin/users/${me.body.user.id}`).set(auth(tokens.admin)).send({ status: 'suspended' })).status, 400);
    assert.equal((await api().delete(`/api/admin/users/${me.body.user.id}`).set(auth(tokens.admin))).status, 400);
  });

  test('admin creates a user, sets station status and cancels a reservation', async () => {
    const u = await api().post('/api/admin/users').set(auth(tokens.admin)).send({
      full_name: 'Second Admin', email: 'admin2@example.com', password: 'Passw0rd!', role: 'admin' });
    assert.equal(u.status, 201);
    const st = await api().patch('/api/admin/stations/2').set(auth(tokens.admin)).send({ status: 'maintenance' });
    assert.equal(st.body.station.status, 'maintenance');
    assert.equal((await api().get('/api/stations/2')).status, 404);
    await api().patch('/api/admin/stations/2').set(auth(tokens.admin)).send({ status: 'active' });
    const list = await api().get('/api/admin/reservations?status=confirmed').set(auth(tokens.admin));
    const future = list.body.reservations.find((r) => new Date(r.start_time) > new Date());
    const c = await api().patch(`/api/admin/reservations/${future.id}/cancel`).set(auth(tokens.admin)).send({});
    assert.equal(c.body.reservation.status, 'cancelled');
  });

  test('admin removes a review and manages contact messages', async () => {
    const reviews = await api().get('/api/admin/reviews').set(auth(tokens.admin));
    assert.equal((await api().delete(`/api/admin/reviews/${reviews.body.reviews[0].id}`).set(auth(tokens.admin))).status, 200);
    const msgs = await api().get('/api/admin/messages').set(auth(tokens.admin));
    const m = await api().patch(`/api/admin/messages/${msgs.body.messages[0].id}`).set(auth(tokens.admin)).send({ status: 'resolved' });
    assert.equal(m.body.message.status, 'resolved');
  });
});

// ---------------------------------------------------------------------------
describe('Public endpoints', () => {
  test('contact form stores a message and validates input', async () => {
    const ok = await api().post('/api/contact').send({ name: 'Visitor', email: 'v@example.com', subject: 'Hello', message: 'I would like to know more.' });
    assert.equal(ok.status, 201);
    assert.equal((await api().post('/api/contact').send({ name: 'V', email: 'bad', subject: '', message: 'x' })).status, 400);
    const { rows } = await pool.query(`SELECT 1 FROM contact_messages WHERE email = 'v@example.com'`);
    assert.equal(rows.length, 1);
  });

  test('stats and meta', async () => {
    const s = await api().get('/api/stats');
    assert.ok(s.body.stations > 0);
    const m = await api().get('/api/meta');
    assert.deepEqual(m.body.charger_levels, ['Level 2', 'DC Fast']);
  });

  test('unknown API route returns JSON 404; malformed JSON returns 400', async () => {
    assert.equal((await api().get('/api/nope')).status, 404);
    const bad = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    assert.equal(bad.status, 400);
  });
});
