// Browser checks for location search, reviews, operator edits/deletes, admin user management,
// admin System settings and responsive layouts. Run against a freshly seeded database:
//   npm run db:reset && npm run build && npm start      (terminal 1)
//   cd tests-e2e && node features.test.mjs               (terminal 2)
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:5000';
const OUT = new URL('./shots', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const consoleErrors = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });

async function context(viewport = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  return ctx;
}
function watch(page, label) {
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|tile\.openstreetmap|Failed to load resource/.test(m.text())) consoleErrors.push(`[${label}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror ${e.message}`));
}
async function signIn(page, email, password, landing) {
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(`**${landing}`);
}
const apiLogin = async (email, password) => (await (await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
})).json()).token;

const ctx = await context();
const page = await ctx.newPage();
watch(page, 'main');

try {
  // 1. Location search on the map
  await page.goto(`${BASE}/map`);
  await page.getByText(/stations? found/).waitFor();
  await page.getByLabel('Search location').fill('Susan Road');
  await page.locator('#place-results [role="option"]').first().waitFor();
  const suggestion = await page.locator('#place-results [role="option"]').first().innerText();
  ok('Location search suggests places', /Susan Road/.test(suggestion), `(${suggestion.split('\n')[0]})`);
  await page.locator('#place-results [role="option"]').first().click();
  await page.waitForTimeout(1200);
  const aside = await page.locator('aside').innerText();
  const first = await page.locator('aside a[href^="/stations/"]').first().innerText();
  ok('Picking a place shows nearby stations by distance', /Near Susan Road Charging Station/.test(aside) && /Susan Road Charging Station/.test(first) && /\d+(\.\d+)? km/.test(aside));
  ok('Map shows station markers and the search-radius circle', (await page.locator('.cf-pin').count()) > 0 && (await page.locator('path.leaflet-interactive').count()) > 0);
  await page.screenshot({ path: `${OUT}/20-location-search.png` });
  await page.getByLabel('Search location').fill('Lahore');
  await page.locator('#place-results [role="option"]', { hasText: 'Lahore' }).first().click();
  await page.waitForTimeout(1200);
  ok('A city with no stations shows the empty state', (await page.locator('aside').innerText()).includes('No stations match'));
  await page.screenshot({ path: `${OUT}/21-empty-state.png` });

  // 2. Driver submits a review (Ali charged at Canal Road yesterday)
  await signIn(page, 'driver@chargefinder.pk', 'Driver@123', '/driver');
  await page.goto(`${BASE}/stations/4`);
  await page.getByText('Rate this station', { exact: true }).waitFor();
  const stars = page.locator('form:has-text("Rate this station") button[aria-label]');
  await stars.nth(4).click();
  await page.getByPlaceholder('How was the charging experience?').fill('Fast 150 kW charging and a clean waiting lounge. Booking worked perfectly.');
  await page.getByRole('button', { name: 'Submit review' }).click();
  await page.waitForTimeout(1200);
  const reviews = await (await fetch(`${BASE}/api/stations/4/reviews`)).json();
  const mine = (reviews.reviews || reviews).find?.((r) => /Booking worked perfectly/.test(r.comment || ''));
  ok('Driver submits a rating and review', !!mine && mine.rating === 5);
  ok('Review appears on the station page', (await page.locator('main').innerText()).includes('Booking worked perfectly'));
  await page.screenshot({ path: `${OUT}/22-review-submitted.png` });

  // 3. Booking panel shows duration choices and makes a booking; second driver is blocked from the same time
  const drvToken = await apiLogin('driver@chargefinder.pk', 'Driver@123');
  const sara = await apiLogin('sara@chargefinder.pk', 'Driver@123');
  const st = await (await fetch(`${BASE}/api/stations/4`)).json();
  const slotId = st.station.slots[0].id;
  const t = new Date(Date.now() + 4 * 86400000); t.setUTCHours(6, 0, 0, 0);
  const body = JSON.stringify({ slot_id: slotId, start_time: t.toISOString(), duration_minutes: 60 });
  const r1 = await fetch(`${BASE}/api/reservations`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${drvToken}` }, body });
  const r2 = await fetch(`${BASE}/api/reservations`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${sara}` }, body });
  ok('Same charger and time cannot be booked twice', r1.status === 201 && r2.status === 409, `(${r1.status} then ${r2.status}: ${(await r2.json()).error})`);

  // 4. Operator edits a charger's rate and power, then deletes an empty station
  await page.evaluate(() => localStorage.clear());
  await signIn(page, 'voltpoint@chargefinder.pk', 'Operator@123', '/operator');
  await page.goto(`${BASE}/operator/stations/4`);
  await page.getByText('Chargers').first().waitFor();
  await page.getByRole('button', { name: 'Edit charger' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[type="number"]').nth(0).fill('120');
  await dlg.locator('input[type="number"]').nth(1).fill('99.5');
  await dlg.getByRole('button', { name: 'Save charger' }).click();
  await page.getByText('Charger saved').waitFor();
  const after = await (await fetch(`${BASE}/api/stations/4`)).json();
  const edited = after.station.slots.find((s) => s.id === slotId);
  ok('Operator updates charging power and rate', edited.power_kw === 120 && edited.price_per_kwh === 99.5, `(${edited.power_kw} kW, PKR ${edited.price_per_kwh})`);
  await page.getByRole('button', { name: 'occupied' }).nth(1).click();
  await page.waitForTimeout(800);
  const st2 = await (await fetch(`${BASE}/api/stations/4`)).json();
  ok('Operator marks a charger occupied (live status)', st2.station.slots.some((x) => x.status === 'occupied') && st2.station.available_slots < st.station.available_slots, `(${st.station.available_slots} → ${st2.station.available_slots} available)`);
  await page.getByRole('button', { name: 'available', exact: true }).nth(1).click();
  await page.waitForTimeout(500);

  const opToken = await apiLogin('voltpoint@chargefinder.pk', 'Operator@123');
  const created = await (await fetch(`${BASE}/api/operator/stations`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${opToken}` },
    body: JSON.stringify({ name: 'Temporary Pop-up Charger', address: 'Test Road, Faisalabad', lat: 31.41, lng: 73.09 }),
  })).json();
  await page.goto(`${BASE}/operator/stations`);
  await page.getByText('Temporary Pop-up Charger').waitFor();
  await page.locator('tr, .card', { hasText: 'Temporary Pop-up Charger' }).last().getByTitle('Delete').click();
  await page.getByRole('button', { name: 'Delete station' }).click();
  await page.getByText('Station deleted').waitFor();
  ok('Operator deletes own empty station', (await fetch(`${BASE}/api/stations/${created.station.id}`)).status === 404);
  const foreign = await fetch(`${BASE}/api/operator/stations/1`, { method: 'DELETE', headers: { authorization: `Bearer ${opToken}` } });
  ok("Operator cannot delete another operator's station", foreign.status === 404 || foreign.status === 403, `(${foreign.status})`);

  // 5. Admin: suspend and re-activate a user, then System settings
  await page.evaluate(() => localStorage.clear());
  await signIn(page, 'admin@chargefinder.pk', 'Admin@123', '/admin');
  await page.goto(`${BASE}/admin/users`);
  const row = page.locator('tr', { hasText: 'hamza@chargefinder.pk' });
  await row.getByRole('button', { name: 'Suspend' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Suspend/ }).click();
  await page.waitForTimeout(800);
  const blocked = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'hamza@chargefinder.pk', password: 'Driver@123' }) });
  ok('Admin suspends a user and the login is refused', blocked.status === 403);
  await row.getByRole('button', { name: 'Activate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Activate/ }).click();
  await page.waitForTimeout(800);
  ok('Admin re-activates the user', (await apiLogin('hamza@chargefinder.pk', 'Driver@123'))?.length > 20);

  await page.goto(`${BASE}/admin/system`);
  await page.getByText('Geospatial engine').waitFor();
  const sysText = await page.locator('main').innerText();
  ok('Admin System page shows database, PostGIS/Haversine engine and tables', /PostgreSQL/.test(sysText) && /(PostGIS|Haversine)/.test(sysText) && /reservations/.test(sysText));
  await page.locator('#announcement').fill('Demo day: new 150 kW chargers are live at Canal Road');
  await page.locator('#maxm').fill('120');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByText('System settings saved').waitFor();
  await page.screenshot({ path: `${OUT}/23-admin-system.png`, fullPage: true });

  const visitor = await context();
  const vp = await visitor.newPage();
  watch(vp, 'visitor');
  await vp.goto(BASE);
  await vp.getByText('Demo day: new 150 kW chargers').waitFor();
  ok('Announcement banner appears on the public site', true);
  await vp.screenshot({ path: `${OUT}/24-announcement.png` });
  await vp.evaluate(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'sara@chargefinder.pk', password: 'Driver@123' }) }); localStorage.setItem('cf_token', (await r.json()).token); });
  await vp.goto(`${BASE}/stations/4`);
  await vp.getByText('Reserve a charging slot').first().waitFor();
  await vp.waitForTimeout(800);
  const durations = (await vp.locator('button').allInnerTexts()).filter((x) => /^(\d+ min|[\d.]+ h)$/.test(x.trim()));
  ok('Booking form follows the admin maximum duration', durations.includes('2 h') && !durations.includes('3 h') && !durations.includes('4 h'), `(${durations.join(', ')})`);
  await visitor.close();

  // restore defaults
  await page.locator('#announcement').fill('');
  await page.locator('#maxm').fill('240');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByText('System settings saved').waitFor();

  // 6. Responsive layouts at phone, tablet and desktop sizes
  for (const [label, vpSize] of [['phone', { width: 375, height: 812 }], ['tablet', { width: 820, height: 1180 }]]) {
    const c = await context(vpSize, { isMobile: label === 'phone' });
    const p = await c.newPage();
    watch(p, label);
    await p.evaluate?.(() => {});
    await p.goto(`${BASE}/map`);
    await p.getByText(/stations? found/).waitFor();
    const noOverflow = async () => !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
    let good = await noOverflow();
    await p.getByLabel('Search location').fill('Canal');
    await p.locator('#place-results [role="option"]').first().waitFor();
    await p.screenshot({ path: `${OUT}/25-${label}-map-search.png` });
    await p.goto(`${BASE}/stations/4`);
    await p.getByText('Reserve a charging slot').first().waitFor();
    good = good && await noOverflow();
    await p.evaluate(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@chargefinder.pk', password: 'Admin@123' }) }); localStorage.setItem('cf_token', (await r.json()).token); });
    await p.goto(`${BASE}/admin/system`);
    await p.getByText('Geospatial engine').waitFor();
    good = good && await noOverflow();
    await p.screenshot({ path: `${OUT}/26-${label}-admin-system.png` });
    await p.evaluate(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'operator@chargefinder.pk', password: 'Operator@123' }) }); localStorage.setItem('cf_token', (await r.json()).token); });
    for (const path of ['/operator', '/operator/stations', '/operator/bookings']) {
      await p.goto(`${BASE}${path}`); await p.waitForTimeout(900);
      good = good && await noOverflow();
    }
    await p.screenshot({ path: `${OUT}/27-${label}-operator.png` });
    await p.evaluate(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'driver@chargefinder.pk', password: 'Driver@123' }) }); localStorage.setItem('cf_token', (await r.json()).token); });
    for (const path of ['/driver', '/driver/reservations', '/driver/reviews']) {
      await p.goto(`${BASE}${path}`); await p.waitForTimeout(900);
      good = good && await noOverflow();
    }
    await p.screenshot({ path: `${OUT}/28-${label}-driver.png` });
    ok(`No horizontal overflow on ${label} (map, station, admin, operator, driver pages)`, good);
    await c.close();
  }
} catch (e) {
  ok('Unexpected failure', false, e.message.split('\n')[0]);
  await page.screenshot({ path: `${OUT}/zz-features-failure.png` }).catch(() => {});
}

console.log('\nConsole errors:', consoleErrors.length ? consoleErrors : 'none');
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} feature checks passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
