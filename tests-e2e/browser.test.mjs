import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:5000';
const OUT = new URL('./shots', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const consoleErrors = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
// Block external map tiles/fonts so the test is deterministic offline
await ctx.route(/tile\.openstreetmap\.org/, (r) => r.abort());

function watch(page, label) {
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|tile\.openstreetmap|Failed to load resource/.test(m.text())) consoleErrors.push(`[${label}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror ${e.message}`));
}

const page = await ctx.newPage();
watch(page, 'main');

try {
  // 1. Landing
  await page.goto(BASE);
  await page.getByText('Find, check & reserve').waitFor();
  await page.waitForFunction(() => document.body.innerText.includes('Charging stations'));
  await page.waitForTimeout(800);
  ok('Landing page renders hero', await page.getByText('Locate. Check. Reserve.').isVisible());
  const markers = await page.locator('.cf-pin').count();
  ok('Landing map shows station pins', markers === 12, `(${markers})`);
  await page.screenshot({ path: `${OUT}/01-home.png` });
  await page.screenshot({ path: `${OUT}/01-home-full.png`, fullPage: true });

  // 2. Map page + filters
  await page.goto(`${BASE}/map`);
  await page.getByText(/stations? found/).waitFor();
  await page.waitForTimeout(500);
  const all = await page.locator('aside a[href^="/stations/"]').count();
  ok('Map page lists all stations', all === 12, `(${all})`);
  await page.getByRole('button', { name: 'CHAdeMO' }).click();
  await page.waitForTimeout(900);
  const chademo = await page.locator('aside a[href^="/stations/"]').count();
  ok('Connector filter narrows results', chademo > 0 && chademo < 12, `(${chademo})`);
  await page.getByRole('button', { name: 'CHAdeMO' }).click();
  await page.getByRole('button', { name: 'DC Fast' }).click();
  await page.waitForTimeout(900);
  const dc = await page.locator('aside a[href^="/stations/"]').count();
  ok('Charger level filter works', dc > 0 && dc <= 12, `(${dc})`);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Use city centre' }).click();
  await page.waitForTimeout(600);
  await page.getByLabel('Search radius').selectOption('2');
  await page.waitForTimeout(1000);
  const near = await page.locator('aside a[href^="/stations/"]').count();
  const distText = await page.locator('aside').innerText();
  ok('Nearby locator shows distances within radius', near > 0 && near < 12 && /\d+(\.\d+)? km/.test(distText), `(${near} within 2 km)`);
  await page.getByPlaceholder('Filter by station name, road or area').fill('canal');
  await page.waitForTimeout(1200);
  ok('Text search filters by area', (await page.locator('aside a[href^="/stations/"]').count()) >= 1 && (await page.locator('aside').innerText()).includes('Canal Road'));
  await page.screenshot({ path: `${OUT}/02-map.png` });

  // 3. Login as driver
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill('driver@chargefinder.pk');
  await page.locator('#password').fill('wrongpass1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('alert').waitFor();
  ok('Wrong password shows error', (await page.getByRole('alert').innerText()).includes('Incorrect'));
  await page.locator('#password').fill('Driver@123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/driver');
  await page.getByText('Hello, Ali').waitFor();
  ok('Driver lands on dashboard', true);
  await page.screenshot({ path: `${OUT}/03-driver-dashboard.png` });

  // 4. Station details + booking (station 4 = 24h Canal Road)
  const viewer = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 } });
  await viewer.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  const vpage = await viewer.newPage();
  watch(vpage, 'viewer');
  await vpage.goto(`${BASE}/stations/4`);
  await vpage.getByText('Chargers & live availability').waitFor();

  await page.goto(`${BASE}/stations/4`);
  await page.getByText('Reserve a charging slot').waitFor();
  await page.getByText('Chargers & live availability').waitFor();
  const det = await page.locator('main').innerText();
  ok('Station details show chargers with level, power and rate', /DC Fast/i.test(det) && /150 kW/.test(det) && /PKR 110/.test(det));
  // choose tomorrow to avoid end-of-day edge cases
  await page.locator('button:has(span.font-display.text-lg)').nth(1).click();
  await page.waitForTimeout(600);
  const freeBtn = page.locator('button[title="Available"]').nth(20);
  const chosen = await freeBtn.innerText();
  await freeBtn.click();
  await page.getByRole('button', { name: /^Reserve \d/ }).click();
  await page.getByText('Reservation confirmed').waitFor();
  const ref = (await page.locator('.font-mono.text-2xl').innerText()).trim();
  ok('Driver can reserve a slot and gets a reference', /^CF-[A-Z0-9]{8}$/.test(ref), `(${ref} at ${chosen})`);
  await page.screenshot({ path: `${OUT}/04-booking-confirmed.png` });
  await page.getByRole('button', { name: 'Book another' }).click();
  await page.waitForTimeout(800);
  const nowBooked = await page.locator('button[title="Already reserved"]').allInnerTexts();
  ok('Booked time is now shown as reserved', nowBooked.includes(chosen), `(${nowBooked.length} reserved times)`);

  // 5. Real-time: operator flips a charger status via API, the anonymous viewer updates without reload
  const opLogin = await (await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'voltpoint@chargefinder.pk', password: 'Operator@123' }) })).json();
  const st = await (await fetch(`${BASE}/api/stations/4`)).json();
  const target = st.station.slots[2];
  const before = await vpage.locator('main').innerText();
  await fetch(`${BASE}/api/operator/slots/${target.id}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${opLogin.token}` }, body: JSON.stringify({ status: 'maintenance' }) });
  await vpage.getByText('Updated just now').waitFor({ timeout: 5000 });
  await vpage.waitForTimeout(500);
  const after = await vpage.locator('main').innerText();
  ok('Real-time: viewer sees operator status change without refresh', before !== after && /maintenance/i.test(after));
  await vpage.screenshot({ path: `${OUT}/05-realtime-viewer.png` });
  await fetch(`${BASE}/api/operator/slots/${target.id}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${opLogin.token}` }, body: JSON.stringify({ status: 'available' }) });
  await viewer.close();

  // 6. Reservation history + cancel
  await page.goto(`${BASE}/driver/reservations`);
  await page.getByText(ref).waitFor();
  ok('Reservation appears in My reservations', true);
  const card = page.locator('.card', { hasText: ref });
  await card.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Cancel reservation' }).click();
  await page.waitForTimeout(1200);
  ok('Driver can cancel; it leaves the upcoming list', !(await page.locator('main').innerText()).includes(ref));
  await page.getByRole('button', { name: 'History' }).click();
  await page.waitForTimeout(800);
  ok('Cancelled reservation shows in history', (await page.locator('.card', { hasText: ref }).innerText()).toLowerCase().includes('cancelled'));
  await page.screenshot({ path: `${OUT}/06-driver-history.png` });

  // 7. Contact form
  await page.goto(`${BASE}/contact`);
  await page.locator('#subject').fill('E2E test message');
  await page.locator('#message').fill('This message was sent by the automated browser test.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.getByText('Thank you!').waitFor();
  ok('Contact form submits to backend', true);

  // 8. Operator dashboard
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill('operator@chargefinder.pk');
  await page.locator('#password').fill('Operator@123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/operator');
  await page.getByText('Operator overview').waitFor();
  await page.waitForTimeout(1200);
  ok('Operator overview renders charts', (await page.locator('.recharts-surface').count()) >= 2);
  await page.screenshot({ path: `${OUT}/07-operator-overview.png` });

  // Create station with a charger
  await page.goto(`${BASE}/operator/stations/new`);
  await page.getByPlaceholder('e.g. Canal Road Supercharge Point').fill('E2E Test Station');
  await page.locator('div:has(> label:text-is("Address")) input').fill('Test Road, Faisalabad');
  await page.locator('.leaflet-container').click({ position: { x: 200, y: 120 } });
  await page.getByRole('button', { name: 'Create station' }).click();
  await page.waitForURL(/\/operator\/stations\/\d+$/);
  await page.getByRole('button', { name: 'Add charger' }).click();
  await page.getByRole('dialog').locator('select').nth(1).selectOption('CCS2');
  await page.getByRole('dialog').getByRole('button', { name: 'Save charger' }).click();
  await page.getByText('Charger saved').waitFor();
  await page.waitForTimeout(500);
  ok('Operator creates station and adds a charger', (await page.locator('main').innerText()).includes('DC Fast'));
  await page.screenshot({ path: `${OUT}/08-operator-station-editor.png` });
  const newId = page.url().split('/').pop();
  const pub = await fetch(`${BASE}/api/stations/${newId}`);
  ok('New station is live on the public API', pub.status === 200);

  await page.goto(`${BASE}/operator/bookings`);
  await page.getByText('Booking management').waitFor();
  await page.waitForTimeout(800);
  ok('Operator bookings table loads', (await page.locator('table tbody tr').count()) >= 1);
  await page.screenshot({ path: `${OUT}/09-operator-bookings.png` });

  // 9. Pending operator sees gate
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill('pending.operator@chargefinder.pk');
  await page.locator('#password').fill('Operator@123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText('under review').waitFor();
  ok('Pending operator sees approval gate', true);
  const pendingPage = page;

  // 10. Admin approves in another context -> pending operator page updates live
  const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await adminCtx.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  const apage = await adminCtx.newPage();
  watch(apage, 'admin');
  await apage.goto(`${BASE}/login`);
  await apage.locator('#email').fill('admin@chargefinder.pk');
  await apage.locator('#password').fill('Admin@123');
  await apage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await apage.waitForURL('**/admin');
  await apage.getByText('Admin console').first().waitFor();
  await apage.waitForTimeout(1000);
  ok('Admin overview renders', (await apage.locator('.recharts-surface').count()) >= 2);
  await apage.screenshot({ path: `${OUT}/10-admin-overview.png` });
  await apage.goto(`${BASE}/admin/operators`);
  await apage.getByText('Canal City Charging (Sample)').waitFor();
  await apage.locator('.card', { hasText: 'Canal City Charging' }).getByRole('button', { name: 'Approve' }).click();
  await apage.getByRole('button', { name: 'Approve operator' }).click();
  await apage.waitForTimeout(800);
  await pendingPage.getByText('Operator overview').waitFor({ timeout: 6000 });
  ok('Admin approval unlocks the operator dashboard in real time', true);
  await apage.screenshot({ path: `${OUT}/11-admin-operators.png` });

  for (const p of ['users', 'stations', 'reservations', 'reviews', 'messages']) {
    await apage.goto(`${BASE}/admin/${p}`);
    await apage.waitForTimeout(700);
    const hasRows = (await apage.locator('table tbody tr, .card').count()) > 0;
    ok(`Admin ${p} page loads data`, hasRows);
  }
  ok('Contact message reached admin inbox', (await apage.locator('main').innerText()).includes('E2E test message'));
  await apage.goto(`${BASE}/admin/users`);
  await apage.waitForTimeout(600);
  await apage.screenshot({ path: `${OUT}/12-admin-users.png` });

  // 11. Route protection
  const anon = await browser.newContext();
  const an = await anon.newPage();
  await an.goto(`${BASE}/admin`);
  await an.waitForURL('**/login');
  ok('Unauthenticated user is redirected from /admin to /login', true);
  await anon.close();

  // 12. Mobile layout
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  await mob.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  const mp = await mob.newPage();
  watch(mp, 'mobile');
  await mp.goto(BASE);
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: `${OUT}/13-mobile-home.png` });
  await mp.goto(`${BASE}/map`);
  await mp.getByText(/stations? found/).waitFor();
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok('Mobile map page has no horizontal overflow', !overflow);
  await mp.screenshot({ path: `${OUT}/14-mobile-map.png` });
  await mp.goto(`${BASE}/stations/1`);
  await mp.getByText('Reserve a charging slot').first().waitFor();
  ok('Mobile station page has no horizontal overflow', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  await mp.screenshot({ path: `${OUT}/15-mobile-station.png`, fullPage: true });
  for (const path of ['/about', '/contact', '/login', '/register']) {
    await mp.goto(`${BASE}${path}`); await mp.waitForTimeout(500);
    ok(`Mobile ${path} has no horizontal overflow`, !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  }
  await mp.evaluate(async () => { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@chargefinder.pk', password: 'Admin@123' }) }); localStorage.setItem('cf_token', (await r.json()).token); });
  for (const path of ['/admin', '/admin/users', '/admin/stations']) {
    await mp.goto(`${BASE}${path}`); await mp.waitForTimeout(900);
    ok(`Mobile ${path} has no page-level horizontal overflow`, !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  }
  await mp.screenshot({ path: `${OUT}/16-mobile-admin.png` });
  await mob.close();
  await adminCtx.close();
} catch (e) {
  ok('Unexpected failure', false, e.message.split('\n')[0]);
  await page.screenshot({ path: `${OUT}/zz-failure.png` }).catch(() => {});
}

console.log('\nConsole errors:', consoleErrors.length ? consoleErrors : 'none');
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
