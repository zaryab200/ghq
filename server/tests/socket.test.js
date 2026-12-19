import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as ioClient } from 'socket.io-client';
import { app, freshDatabase, loginDemoUsers, tokens, futureSlot, pool, auth, api } from './helpers.js';
import { initSocket, getIO } from '../src/socket/index.js';

let server; let url;
const clients = [];

before(async () => {
  await freshDatabase();
  await loginDemoUsers();
  server = http.createServer(app);
  initSocket(server, '*');
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
});

after(async () => {
  clients.forEach((c) => c.close());
  getIO()?.close();
  await new Promise((r) => server.close(r));
  await pool.end();
});

const connect = (token) => new Promise((resolve, reject) => {
  const c = ioClient(url, { auth: token ? { token } : {}, transports: ['websocket'] });
  clients.push(c);
  c.on('connect', () => resolve(c));
  c.on('connect_error', reject);
});
const waitFor = (socket, event, ms = 3000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
  socket.once(event, (p) => { clearTimeout(t); resolve(p); });
});

test('drivers viewing a station and its operator receive real-time updates', async () => {
  const { rows } = await pool.query(`SELECT cs.id, cs.station_id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
     JOIN users u ON u.id = s.operator_id WHERE u.email = 'operator@chargefinder.pk' AND cs.status = 'available' AND s.is_24_hours LIMIT 1`);
  const slot = rows[0];

  const viewer = await connect();               // anonymous visitor on the station page
  viewer.emit('station:subscribe', slot.station_id);
  const operator = await connect(tokens.operator);
  await new Promise((r) => setTimeout(r, 100));

  const viewerEvt = waitFor(viewer, 'availability:changed');
  const operatorEvt = waitFor(operator, 'reservation:created');
  const res = await api().post('/api/reservations').set(auth(tokens.driver)).send({
    slot_id: slot.id, start_time: futureSlot(1), duration_minutes: 60,
  });
  assert.equal(res.status, 201);
  const v = await viewerEvt;
  assert.equal(v.stationId, slot.station_id);
  assert.equal(v.slotId, slot.id);
  const o = await operatorEvt;
  assert.equal(o.reference, res.body.reservation.reference);

  // Operator toggles charger status -> drivers see it instantly
  const statusEvt = waitFor(viewer, 'availability:changed');
  await api().patch(`/api/operator/slots/${slot.id}/status`).set(auth(tokens.operator)).send({ status: 'occupied' });
  const s = await statusEvt;
  assert.equal(s.status, 'occupied');

  // Operator cancels -> the driver's private room is notified
  const driver = await connect(tokens.driver);
  await new Promise((r) => setTimeout(r, 100));
  const driverEvt = waitFor(driver, 'reservation:updated');
  await api().patch(`/api/operator/reservations/${res.body.reservation.id}/status`).set(auth(tokens.operator)).send({ status: 'cancelled' });
  const d = await driverEvt;
  assert.equal(d.status, 'cancelled');
  assert.equal(d.by, 'operator');
});

test('other operators do not receive another operator\'s booking events', async () => {
  const other = await connect(tokens.operator2);
  let leaked = false;
  other.on('reservation:created', () => { leaked = true; });
  const { rows } = await pool.query(`SELECT cs.id FROM charging_slots cs JOIN stations s ON s.id = cs.station_id
     JOIN users u ON u.id = s.operator_id WHERE u.email = 'operator@chargefinder.pk' AND cs.status = 'available' AND s.is_24_hours
     ORDER BY cs.id DESC LIMIT 1`);
  const res = await api().post('/api/reservations').set(auth(tokens.driver2)).send({ slot_id: rows[0].id, start_time: futureSlot(5), duration_minutes: 30 });
  assert.equal(res.status, 201);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(leaked, false);
});
