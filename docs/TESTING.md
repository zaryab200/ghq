# Testing

All results below were produced on **17 December 2026** after the fixes in [FIXES_AND_CHANGES.md](FIXES_AND_CHANGES.md) (Ubuntu 24.04, Node.js 22.23, PostgreSQL 16.16, PostGIS 3.4.2, Google Chrome headless). Every suite was run **twice**: once with PostGIS and once **without PostGIS** (Haversine fallback, database created by a non-superuser that cannot install PostGIS).

| Suite | Command | With PostGIS | Without PostGIS |
|---|---|---|---|
| API integration + real-time tests (real database) | `npm test` | **64 / 64 passed** | **64 / 64 passed** (`DISABLE_POSTGIS=true`) |
| Browser end-to-end checks (headless Chrome) | `cd tests-e2e && npm test` | **40 / 40 passed** | **40 / 40 passed** |
| Browser feature checks (location search, reviews, operator edit/delete, admin suspend + System settings, phone/tablet layouts) | `cd tests-e2e && npm run test:features` | **18 / 18 passed** | **18 / 18 passed** |
| One-command setup from an empty PostgreSQL | `npm run setup` | creates `.env`, database, tables, sample data | same, reports Haversine mode |
| Development mode (Vite + API through the proxy) | `npm run dev` | starts; `/api` proxied | not repeated |
| Production build | `npm run build` | succeeds | |
| Lint | `npx oxlint` (client) | 0 errors (style warnings only) | |
| Docker | `docker compose up --build` | **not re-tested in this revision** (Docker is not available on the test machine) | |

No browser console errors were recorded in any run.

The API tests rebuild the test database (`chargefinder_test`) and load the sample data before each run, so they never touch your development data. They refuse to run against a database whose name does not contain "test".

## API tests (`server/tests/api.test.js`)

**FR-USR: registration, login and security**
- health check reports database + PostGIS
- driver can register and receives a token (e-mail normalised; password hash never returned)
- duplicate e-mail is rejected (case-insensitive)
- weak password and invalid e-mail are rejected
- operator registration needs a company and starts as pending
- registration cannot create an admin
- wrong password is rejected; correct password logs in
- protected routes refuse missing or forged tokens
- role-based access control
- pending operator can see status but cannot manage stations
- profile update and password change

**FR-SRC / FR-STN: search, map, nearby, filters, details**
- lists all public sample stations with coordinates
- nearby search returns stations sorted by distance within radius (PostGIS)
- text search by name/area
- connector type filter (and rejects unknown connectors)
- charger level filter (Level 2 / DC Fast)
- station details include plugs, prices, live status and rating
- a slot with a reservation in progress is reported as reserved
- availability endpoint returns booked ranges per slot without personal data

**FR-RES: reservations and duplicate-booking protection**
- driver books an available slot; cost is calculated server-side (client-supplied kWh is capped)
- another driver cannot book an overlapping time on the same slot (409)
- back-to-back booking right after the existing one is allowed
- a driver cannot hold two overlapping reservations on different slots
- **concurrent requests for the same slot: exactly one succeeds** (4 parallel requests → one 201, three 409)
- database EXCLUDE constraint blocks overlaps even if the API is bypassed
- validation: past start, misaligned start, bad duration, too far ahead, non-ISO date
- slots under maintenance cannot be booked
- bookings outside opening hours are rejected
- driver sees upcoming reservations and history
- drivers cannot see or cancel other drivers' reservations
- driver cancels; the slot becomes bookable again; double-cancel is rejected

**FR-OPR: operator dashboard and station management**
- overview returns totals and 14-day chart data
- operator creates a station with a PostGIS location
- station validation (coordinates, required fields, opening/closing order)
- operator adds a charger (default level derived from connector) and edits price; duplicate labels rejected
- new station appears on the public map
- operator cannot touch another operator's station or charger
- status toggle hides availability; inactive station disappears from the public map
- operator sees and manages bookings at own stations only (cannot complete before start)
- station with upcoming bookings cannot be deleted; empty one can
- operator replies to a review

**Reviews and ratings**
- a driver without a completed session cannot review
- eligible driver reviews, edits (upsert) and the average updates; rating 6 is rejected

**FR-ADM: administrator management**
- overview, users, operators, stations, reservations, reviews, messages endpoints
- approving a pending operator unlocks station management
- suspending a user blocks login and existing tokens; re-activation restores access
- admin cannot suspend or delete themselves
- admin creates a user, sets station status and cancels a reservation
- admin removes a review and manages contact messages

**Public endpoints**
- contact form stores a message and validates input
- stats and meta
- unknown API route returns JSON 404; malformed JSON returns 400

## System and location-search tests (`server/tests/system.test.js`)
- only admins can read/change settings; settings are validated (e-mail, 15-minute steps, min ≤ max)
- announcement and support contacts are saved and served publicly by `/api/meta`
- **booking rules changed by the admin are enforced by the reservation API** (e.g. max 60 minutes → a 90-minute booking is refused)
- closing operator registration blocks new operators but not drivers
- `/admin/system` reports PostgreSQL version, PostGIS/Haversine mode, 2 migrations and table row counts
- `/api/geocode` returns station areas, cities and OpenStreetMap results (a local stand-in for Nominatim is used so the test runs offline), caches repeated searches and still answers when the external geocoder fails
- a place found by search drives the nearby search (`Susan Road` → Susan Road station first, all within 3 km)

## Real-time tests (`server/tests/socket.test.js`)
- an anonymous viewer of a station receives `availability:changed` when a driver books; the operator receives `reservation:created`; the viewer receives the operator's charger status change; the driver receives `reservation:updated` when the operator cancels
- another operator does **not** receive those booking events (room isolation)

## Browser end-to-end checks (`tests-e2e/browser.test.mjs`)
Run against the production build served by Express, with a freshly seeded database:

1. Landing page renders hero, live stats and 12 map pins
2. Map page lists all stations; connector filter, charger-level filter, "Use city centre" with 2 km radius and distances, and text search all narrow results
3. Wrong password shows an error; driver logs in and lands on the dashboard
4. Station details show level, power and rate; the driver picks a date and time, reserves, and gets a `CF-XXXXXXXX` reference; the booked time then shows as reserved
5. **Real-time:** a second, anonymous browser on the same station page updates without refresh when the operator sets a charger to maintenance
6. Reservation appears in *My reservations*; the driver cancels through the dialog; it moves to History as cancelled
7. Contact form submits, and the message appears in the admin inbox
8. Operator overview renders charts; the operator creates a station by clicking the map, adds a CCS2 charger (auto DC Fast), and the station is live on the public API; bookings table loads
9. Pending operator sees the approval gate; **the admin approves in another browser, and the pending operator's page unlocks live**
10. Admin overview, users, stations, reservations, reviews and messages pages load data
11. An unauthenticated visit to `/admin` redirects to `/login`
12. Mobile (390 × 844): home, map, station, about, contact, login, register and admin pages have no horizontal page overflow

## Browser feature checks (`tests-e2e/features.test.mjs`)
1. Location search box suggests places; choosing one shows nearby stations sorted by distance, the radius circle and markers; a city with no stations shows the empty state
2. The demo driver submits a 5-star review with a comment on Canal Road; it is stored and shown
3. The same charger and time cannot be booked by two drivers (201, then 409 with a clear message)
4. Operator edits a charger's power (kW) and rate (PKR/kWh) in the dialog and sets a charger to *occupied*; the public API reflects both; operator deletes their own empty station; deleting another operator's station is refused
5. Admin suspends a driver (login refused), then re-activates them
6. Admin → System shows database, PostGIS/Haversine engine and table counts; saving an announcement shows a banner on the public site, and lowering the longest booking to 2 h removes 3 h / 4 h from the booking form
7. Phone (375 px) and tablet (820 px): map with location search, station, admin, operator and driver pages have no horizontal overflow

Screenshots are written to `tests-e2e/shots/`.

**Limitations:** OpenStreetMap place search (Nominatim) could not be reached from the test machine, so the live geocoder was exercised through a local stand-in; station areas and cities were tested for real. Map tiles were blocked in the automated runs (the test environment had no access to the OpenStreetMap tile servers), so screenshots show pins on a grey background. In a normal browser with internet access the OSM street map appears behind the pins.

## Manual test ideas for the viva
- Open the same station in two browsers, book in one, and watch the time disappear from the other's grid after refresh. A conflicting booking attempt is rejected with a clear message.
- Try booking a Clock Tower charger at 02:00 (outside 08:00–23:00) and see the opening-hours error.
- Suspend a driver as admin while the driver is signed in: they are signed out immediately.
