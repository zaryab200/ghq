/**
 * Seed script — DEMONSTRATION DATA ONLY.
 *
 * Every station inserted here is flagged is_sample = TRUE and is shown in the
 * UI with a "Sample data" label. Station names, operators, prices and
 * coordinates are illustrative and do NOT describe real charging facilities
 * in Faisalabad.
 *
 *   npm run db:seed            (wipes ChargeFinder tables, then inserts demo data)
 */
import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { pool, withTransaction } from './pool.js';
import { config } from '../config/env.js';
import { bookingReference } from '../utils/reference.js';

export const DEMO_PASSWORDS = {
  admin: 'Admin@123',
  operator: 'Operator@123',
  driver: 'Driver@123',
};

const OPERATORS = [
  { name: 'Ahmed Raza', email: 'operator@chargefinder.pk', company: 'Lyallpur EV Networks (Sample)', status: 'approved', phone: '+92 300 1112233' },
  { name: 'Hina Javed', email: 'voltpoint@chargefinder.pk', company: 'VoltPoint Energy (Sample)', status: 'approved', phone: '+92 321 4445566' },
  { name: 'Usman Tariq', email: 'chenab@chargefinder.pk', company: 'Chenab Charge Co. (Sample)', status: 'approved', phone: '+92 333 7778899' },
  { name: 'Bilal Ahmad', email: 'pending.operator@chargefinder.pk', company: 'Canal City Charging (Sample)', status: 'pending', phone: '+92 345 1231234' },
];

const DRIVERS = [
  { name: 'Ali Hassan', email: 'driver@chargefinder.pk', vehicle: 'MG ZS EV', phone: '+92 300 9876543' },
  { name: 'Sara Khan', email: 'sara@chargefinder.pk', vehicle: 'BYD Atto 3', phone: '+92 301 2223344' },
  { name: 'Hamza Iqbal', email: 'hamza@chargefinder.pk', vehicle: 'Hyundai Ioniq 5', phone: '+92 302 5556677' },
  { name: 'Ayesha Noor', email: 'ayesha@chargefinder.pk', vehicle: 'Honda e:NS1', phone: '+92 303 8889900' },
];

// [operatorIndex, name, address, lat, lng, amenities, is24h, open, close, plugs[]]
// plug: [label, connector, level, kW, PKR per kWh, status]
const STATIONS = [
  [0, 'D Ground Fast Charge Hub', 'D Ground, Peoples Colony No. 1, Faisalabad', 31.4106, 73.1146,
    ['Wi-Fi', 'Cafe', 'Parking', 'Restroom', 'CCTV'], true, '00:00', '23:59',
    [['DC-1', 'CCS2', 'DC Fast', 60, 95, 'available'], ['DC-2', 'CCS2', 'DC Fast', 60, 95, 'available'],
      ['DC-3', 'CHAdeMO', 'DC Fast', 50, 92, 'occupied'], ['AC-1', 'Type 2', 'Level 2', 22, 70, 'available']]],
  [0, 'Clock Tower City Centre Chargers', 'Near Ghanta Ghar, Kotwali Road, Faisalabad', 31.4187, 73.0791,
    ['Parking', 'Shopping', 'Restaurant', 'ATM'], false, '08:00', '23:00',
    [['AC-1', 'Type 2', 'Level 2', 11, 65, 'available'], ['AC-2', 'Type 2', 'Level 2', 11, 65, 'available'],
      ['AC-3', 'Type 1', 'Level 2', 7.4, 60, 'maintenance']]],
  [0, 'Kohinoor City EV Plaza', 'Kohinoor City, Jaranwala Road, Faisalabad', 31.4021, 73.1104,
    ['Shopping', 'Cafe', 'Restroom', 'Parking', 'Prayer Area'], false, '09:00', '22:00',
    [['DC-1', 'CCS2', 'DC Fast', 120, 105, 'available'], ['DC-2', 'GB/T', 'DC Fast', 80, 98, 'available'],
      ['AC-1', 'Type 2', 'Level 2', 22, 72, 'available'], ['AC-2', 'Type 2', 'Level 2', 22, 72, 'offline']]],
  [1, 'Canal Road Supercharge Point', 'Canal Road, near University of Agriculture, Faisalabad', 31.4316, 73.0702,
    ['Wi-Fi', 'Waiting Lounge', 'Restroom', 'CCTV'], true, '00:00', '23:59',
    [['DC-1', 'CCS2', 'DC Fast', 150, 110, 'available'], ['DC-2', 'CCS2', 'DC Fast', 150, 110, 'available'],
      ['DC-3', 'GB/T', 'DC Fast', 60, 96, 'available']]],
  [1, 'Susan Road Charging Station', 'Susan Road, Madina Town, Faisalabad', 31.4038, 73.1012,
    ['Cafe', 'Parking', 'Wi-Fi'], true, '00:00', '23:59',
    [['AC-1', 'Type 2', 'Level 2', 22, 68, 'available'], ['AC-2', 'Type 2', 'Level 2', 22, 68, 'occupied'],
      ['DC-1', 'CCS2', 'DC Fast', 50, 90, 'available']]],
  [1, 'Satiana Road EV Stop', 'Satiana Road, near Jinnah Colony, Faisalabad', 31.3878, 73.0866,
    ['Parking', 'Prayer Area', 'Restroom'], false, '07:00', '23:00',
    [['AC-1', 'Type 2', 'Level 2', 7.4, 58, 'available'], ['AC-2', 'Type 1', 'Level 2', 7.4, 58, 'available']]],
  [2, 'Sargodha Road Highway Chargers', 'Sargodha Road, near Faisalabad Bypass, Faisalabad', 31.4562, 73.0768,
    ['Restaurant', 'Restroom', 'Parking', 'Prayer Area', 'CCTV'], true, '00:00', '23:59',
    [['DC-1', 'CCS2', 'DC Fast', 120, 102, 'available'], ['DC-2', 'CHAdeMO', 'DC Fast', 50, 92, 'available'],
      ['DC-3', 'GB/T', 'DC Fast', 120, 100, 'available'], ['AC-1', 'Type 2', 'Level 2', 22, 70, 'available']]],
  [2, 'Gulberg Smart Charge', 'Main Boulevard, Gulberg, Faisalabad', 31.4262, 73.0975,
    ['Wi-Fi', 'Cafe', 'Parking'], false, '08:00', '22:00',
    [['AC-1', 'Type 2', 'Level 2', 22, 69, 'available'], ['DC-1', 'CCS2', 'DC Fast', 60, 94, 'available']]],
  [2, 'Samanabad Community Charger', 'Main Bazar, Samanabad, Faisalabad', 31.3938, 73.0662,
    ['Parking', 'Shopping'], false, '09:00', '21:00',
    [['AC-1', 'Type 2', 'Level 2', 11, 62, 'available'], ['AC-2', 'Type 2', 'Level 2', 11, 62, 'available']]],
  [0, 'Millat Road Charging Bay', 'Millat Road, near Faisal Town, Faisalabad', 31.4445, 73.0560,
    ['Parking', 'CCTV'], true, '00:00', '23:59',
    [['DC-1', 'GB/T', 'DC Fast', 60, 95, 'available'], ['AC-1', 'Type 2', 'Level 2', 22, 70, 'available']]],
  [1, 'Jhang Road EV Station', 'Jhang Road, near Abdullahpur, Faisalabad', 31.3995, 73.0425,
    ['Restaurant', 'Restroom', 'Parking'], true, '00:00', '23:59',
    [['DC-1', 'CCS2', 'DC Fast', 60, 93, 'available'], ['DC-2', 'CHAdeMO', 'DC Fast', 50, 91, 'maintenance'],
      ['AC-1', 'Type 2', 'Level 2', 22, 69, 'available']]],
  [2, 'Sheikhupura Road Motorway Link', 'Sheikhupura Road, near M-4 link, Faisalabad', 31.4390, 73.1240,
    ['Restaurant', 'Restroom', 'Parking', 'Prayer Area', 'Waiting Lounge', 'ATM'], true, '00:00', '23:59',
    [['DC-1', 'CCS2', 'DC Fast', 180, 115, 'available'], ['DC-2', 'CCS2', 'DC Fast', 180, 115, 'available'],
      ['DC-3', 'GB/T', 'DC Fast', 120, 104, 'available'], ['AC-1', 'Type 2', 'Level 2', 22, 72, 'available']]],
];

const REVIEW_TEXT = [
  [5, 'Very fast charging and the staff were helpful. Booking in advance saved me a lot of time.'],
  [4, 'Clean and well-lit station. Café nearby is a bonus while you wait.'],
  [5, 'Charger was free exactly at my reserved time. Excellent experience.'],
  [3, 'Charging worked fine but parking was a bit crowded in the evening.'],
  [4, 'Good price per kWh compared to others in the city.'],
  [5, 'Reliable DC fast chargers, my car went from 20% to 80% quickly.'],
  [4, 'Easy to find using the map. Would like more AC chargers here.'],
];

const STEP = 15 * 60 * 1000;
const roundUp = (d) => new Date(Math.ceil(d.getTime() / STEP) * STEP);
const hoursFromNow = (h) => roundUp(new Date(Date.now() + h * 3600 * 1000));

export async function seed({ log = console.log } = {}) {
  const [adminHash, opHash, drvHash] = await Promise.all([
    bcrypt.hash(DEMO_PASSWORDS.admin, 10),
    bcrypt.hash(DEMO_PASSWORDS.operator, 10),
    bcrypt.hash(DEMO_PASSWORDS.driver, 10),
  ]);

  await withTransaction(async (c) => {
    await c.query(`TRUNCATE contact_messages, reviews, reservations, charging_slots, stations,
                   operator_profiles, users RESTART IDENTITY CASCADE`);

    const admin = await c.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ('System Administrator', 'admin@chargefinder.pk', '+92 41 0000000', $1, 'admin') RETURNING id`, [adminHash]);
    const adminId = admin.rows[0].id;

    const operatorIds = [];
    for (const op of OPERATORS) {
      const { rows } = await c.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1,$2,$3,$4,'operator') RETURNING id`,
        [op.name, op.email, op.phone, opHash]);
      await c.query(
        `INSERT INTO operator_profiles (user_id, company_name, business_reg_no, business_phone, address, status, reviewed_by, reviewed_at)
         VALUES ($1,$2,$3,$4,'Faisalabad, Punjab',$5,$6,$7)`,
        [rows[0].id, op.company, `SAMPLE-${1000 + rows[0].id}`, op.phone, op.status,
          op.status === 'approved' ? adminId : null, op.status === 'approved' ? new Date() : null]);
      operatorIds.push(rows[0].id);
    }

    const driverIds = [];
    for (const d of DRIVERS) {
      const { rows } = await c.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role, vehicle_model) VALUES ($1,$2,$3,$4,'driver',$5) RETURNING id`,
        [d.name, d.email, d.phone, drvHash, d.vehicle]);
      driverIds.push(rows[0].id);
    }

    const stations = [];
    for (const [opIdx, name, address, lat, lng, amenities, is24, open, close, plugs] of STATIONS) {
      const { rows } = await c.query(
        `INSERT INTO stations (operator_id, name, description, address, city, latitude, longitude, is_24_hours, opening_time, closing_time,
                               amenities, contact_phone, is_sample)
         VALUES ($1,$2,$3,$4,'Faisalabad', $5, $6, $7,$8,$9,$10,$11, TRUE) RETURNING id`,
        [operatorIds[opIdx], name,
          `Sample demonstration station for the ChargeFinder FYP. ${plugs.length} charger(s) offering ` +
          `${[...new Set(plugs.map((p) => p[2]))].join(' and ')} charging. Location and details are illustrative only.`,
          address, lat, lng, is24, open, close, amenities, OPERATORS[opIdx].phone]);
      const slotIds = [];
      for (const [label, connector, level, kw, price, status] of plugs) {
        const s = await c.query(
          `INSERT INTO charging_slots (station_id, label, connector_type, charger_level, power_kw, price_per_kwh, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, power_kw, price_per_kwh`,
          [rows[0].id, label, connector, level, kw, price, status]);
        slotIds.push(s.rows[0]);
      }
      stations.push({ id: rows[0].id, is24, open, slots: slotIds });
    }

    // --- Reservations -----------------------------------------------------
    const insertRes = async (userIdx, stIdx, slotIdx, start, minutes, status, extra = {}) => {
      const st = stations[stIdx];
      const slot = st.slots[slotIdx];
      const kwh = +(slot.power_kw * (minutes / 60) * 0.85).toFixed(2);
      await c.query(
        `INSERT INTO reservations (reference, user_id, station_id, slot_id, start_time, end_time, vehicle_model,
                                   estimated_kwh, price_per_kwh, estimated_cost, status, cancelled_at, cancel_reason, cancelled_by, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [bookingReference(), driverIds[userIdx], st.id, slot.id, start, new Date(start.getTime() + minutes * 60000),
          DRIVERS[userIdx].vehicle, kwh, slot.price_per_kwh, +(kwh * slot.price_per_kwh).toFixed(2), status,
          status === 'cancelled' ? new Date() : null, extra.reason || null,
          status === 'cancelled' ? driverIds[userIdx] : null,
          new Date(start.getTime() - 24 * 3600 * 1000)]);
    };

    // Past completed sessions across the last two weeks (drives charts + review eligibility)
    const past = [];
    for (let day = 13; day >= 1; day--) {
      for (let k = 0; k < 2 + (day % 3); k++) {
        const stIdx = (day * 3 + k) % stations.length;
        const userIdx = (day + k) % driverIds.length;
        const slotIdx = k % stations[stIdx].slots.length;
        const start = hoursFromNow(-(day * 24) + 2 + k * 3);
        await insertRes(userIdx, stIdx, slotIdx, start, 60 + 15 * (k % 3), day % 5 === 0 && k === 1 ? 'no_show' : 'completed');
        past.push([userIdx, stIdx]);
      }
    }
    await insertRes(1, 4, 0, hoursFromNow(-30), 60, 'cancelled', { reason: 'Change of plans' });
    // Two recent completed sessions for the demo driver (Ali) that are NOT reviewed yet,
    // so a review can be submitted during a demonstration (Canal Road and Susan Road).
    await insertRes(0, 3, 1, hoursFromNow(-20), 60, 'completed');
    await insertRes(0, 4, 0, hoursFromNow(-44), 60, 'completed');

    // A session in progress right now (shows a "Reserved" live status)
    const now = new Date(Math.floor(Date.now() / STEP) * STEP);
    await insertRes(2, 3, 0, now, 60, 'confirmed');
    // Upcoming confirmed bookings (24-hour stations so times are always within opening hours)
    await insertRes(0, 0, 0, hoursFromNow(3), 60, 'confirmed');
    await insertRes(0, 6, 2, hoursFromNow(28), 90, 'confirmed');
    await insertRes(1, 3, 1, hoursFromNow(5), 45, 'confirmed');
    await insertRes(3, 11, 0, hoursFromNow(26), 60, 'confirmed');

    // --- Reviews (only from drivers who completed a session there) --------
    const seen = new Set();
    let i = 0;
    for (const [userIdx, stIdx] of past) {
      const key = `${userIdx}-${stIdx}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [rating, comment] = REVIEW_TEXT[i++ % REVIEW_TEXT.length];
      await c.query(
        `INSERT INTO reviews (user_id, station_id, rating, comment, operator_reply) VALUES ($1,$2,$3,$4,$5)`,
        [driverIds[userIdx], stations[stIdx].id, rating, comment,
          i % 4 === 0 ? 'Thank you for your feedback! We look forward to serving you again.' : null]);
    }

    await c.query(
      `INSERT INTO contact_messages (name, email, subject, message) VALUES
       ('Kamran Ali', 'kamran@example.com', 'Adding my station', 'I own a petrol pump on Jaranwala Road and want to install EV chargers. How can I list them on ChargeFinder?'),
       ('Fatima Zahra', 'fatima@example.com', 'Great platform', 'The map is very easy to use. Please add more stations near Gulistan Colony.')`);
  });

  const counts = await pool.query(`SELECT
     (SELECT COUNT(*) FROM users)::int AS users, (SELECT COUNT(*) FROM stations)::int AS stations,
     (SELECT COUNT(*) FROM charging_slots)::int AS chargers, (SELECT COUNT(*) FROM reservations)::int AS reservations,
     (SELECT COUNT(*) FROM reviews)::int AS reviews`);
  log('[seed] sample data inserted:', counts.rows[0]);
  return counts.rows[0];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    try {
      if (config.isProd && !process.argv.includes('--force')) {
        throw new Error('Refusing to wipe and seed a production database. Re-run with --force if you are sure.');
      }
      await seed();
      console.log('\nDemo accounts (sample data):');
      console.log(`  Admin    admin@chargefinder.pk     / ${DEMO_PASSWORDS.admin}`);
      console.log(`  Operator operator@chargefinder.pk  / ${DEMO_PASSWORDS.operator}`);
      console.log(`  Driver   driver@chargefinder.pk    / ${DEMO_PASSWORDS.driver}`);
    } catch (err) {
      console.error('[seed] failed:', err.message);
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  })();
}
