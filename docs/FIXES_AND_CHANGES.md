# Fixes and changes (17 December 2026)

This revision started from the previous ChargeFinder ZIP. The whole project was unpacked, every server and client file was inspected, and the application was installed and run on a clean machine before anything was changed.

## 1. What the inspection found

| Area | Finding |
|---|---|
| Structure | React 19 + Vite 8 client, Express 5 REST API + Socket.io, PostgreSQL schema with migrations and seed data, API and browser tests, Docker files. All features of the Proposal and SRS were already wired to the backend and database (no hard-coded station or booking data). |
| Code | No broken imports, missing files or runtime errors were found. Once PostgreSQL + PostGIS was installed correctly, the original 54 API tests and 40 browser checks passed. |
| **Why it did not run on a typical student PC** | 1. **PostGIS was mandatory.** On Windows, PostGIS needs an extra Stack Builder step and must be enabled by the `postgres` superuser. Without it `npm run db:migrate` stopped with "Could not enable PostGIS", no tables were created, and every page failed to load data. <br>2. **No `server/.env` → crash.** The API threw "Missing required environment variable DATABASE_URL" if `.env` had not been copied by hand. <br>3. **Wrong Node.js version in the README.** It said "Node 18+", but Vite 8 needs Node 20.19+ or 22.12+, so `npm run dev` failed to start the website on Node 18. <br>4. **Database user did not exist.** `.env.example` pointed to a `chargefinder` user that a fresh PostgreSQL install does not have, so the connection was refused until the user ran SQL by hand. <br>5. Running `npm run dev` before `npm run install:all` gave a confusing "concurrently not found" error. |
| Demo gaps | The demo driver had already reviewed every station they had charged at, so **"submit a review" could not be shown** in a demonstration. The login rate limiter counted successful logins too, so switching between demo accounts many times could lock logins for 15 minutes. |
| Requirement gaps | "Search charging stations by location" only filtered the station list by text; there was no way to search an arbitrary place. The admin dashboard had no "manage system information" page. |

## 2. What was fixed

| Fix | Files |
|---|---|
| **One-command setup:** `npm run setup` installs packages, asks for the PostgreSQL password, writes `server/.env` (random JWT secret), creates the database if missing, migrates, seeds, and prints the demo logins. Clear messages for wrong password, PostgreSQL not running, old Node.js. | `server/src/db/setup.js`, `package.json` |
| **PostGIS optional:** stations now store `latitude`/`longitude`; when PostGIS exists the migration adds a generated `GEOGRAPHY` column + GiST index and queries use `ST_DWithin`/`ST_Distance`; without PostGIS the same queries use the Haversine formula. Installing PostGIS later and running `npm run db:migrate` switches to PostGIS automatically. | `server/src/db/geo.js`, `migrate.js`, `migrations/001_init.sql`, `services/stationQueries.js`, `routes/stations.js`, `routes/operator.js`, `seed.js` |
| Default `DATABASE_URL` in development and a warning instead of a crash when `.env` is missing; `.env.example` now uses the standard `postgres` user | `server/src/config/env.js`, `server/.env.example` |
| `npm run dev` pre-flight check (Node version, packages installed, `.env` present) | `scripts/preflight.mjs` |
| Correct Node.js requirement (`engines`) in all `package.json` files; README rewritten for Windows + VS Code with a troubleshooting table | `README.md` |
| `nodemon` replaced by Node's built-in `node --watch` (removes 2 npm audit warnings); `npm test` works on Windows (no shell glob) | `server/package.json` |
| `/api/health` reports PostGIS version and geospatial mode, and returns 503 with the reason when the database is unreachable | `server/src/routes/public.js` |
| Sample data: the demo driver has two recent, un-reviewed charging sessions (Canal Road, Susan Road) so a review can be submitted live | `server/src/db/seed.js` |
| Login rate limiter counts only failed attempts | `server/src/routes/auth.js` |

## 3. What was added

| Feature | Details |
|---|---|
| **Location search on the map** (FR-SRC-01) | New "Search a location" box. Suggestions come from station areas in the database, a built-in list of Pakistani cities (works offline) and OpenStreetMap Nominatim (free, no API key). Choosing a place runs the nearby search around it, sorted by distance with the radius circle. API: `GET /api/geocode?q=`. |
| **Admin → System** (FR-ADM-04 "manage system information") | Shows PostgreSQL version and size, PostGIS/Haversine mode, Node.js version, uptime, migrations and row counts of every table. Admins can edit reservation rules (shortest/longest booking, days ahead, active bookings per driver), which the reservation API enforces immediately; post an announcement banner shown on every public page; edit support e-mail/phone/hours shown in the footer and Contact page; open or close driver/operator registration. Stored in the new `system_settings` table (migration 002). |
| Tests | 10 new API tests (`server/tests/system.test.js`) and 18 new browser checks (`tests-e2e/features.test.mjs`): location search, review submission, duplicate booking, operator edits power/rate and status, operator deletes own station, admin suspends/re-activates a user, System settings and announcement, phone and tablet layouts. |

## 4. Test results after the changes

| Suite | With PostGIS | Without PostGIS |
|---|---|---|
| API + real-time tests (`npm test`) | 64 / 64 | 64 / 64 |
| Browser checks (`tests-e2e`, original) | 40 / 40 | 40 / 40 |
| Browser feature checks (new) | 18 / 18 | 18 / 18 |
| `npm run setup` from an empty server | passes | passes (non-superuser, PostGIS refused → fallback) |
| Docker PostGIS database (`docker compose up -d db`) + setup + API | passes | |

Details: [TESTING.md](TESTING.md).

## 5. Known limitations (disclosed)
- **OpenStreetMap services need internet.** Map tiles and Nominatim place search come from openstreetmap.org. The test machine could not reach them, so the tile background and live Nominatim results were not seen in the automated runs (a local stand-in server tested the Nominatim code path). Station areas and cities are searchable without internet, and pins, booking and dashboards work without tiles.
- **Full Docker image build was not re-tested**: the test machine's Docker build had no internet access for `npm ci`. The PostGIS database container from `docker-compose.yml` was tested with the app.
- **Payments are out of scope** (none of the documents require online payment). The estimated cost is calculated on the server and shown on the booking; payment happens at the station.
- **Sample data**: stations, operators, prices and bookings are demonstration data for Faisalabad, labelled "Sample data" in the UI.

## 6. Netlify deployment fix (second revision, 17 December 2026)
- **Error:** `vite: not found` on Netlify. Netlify ran the build in the project root, where Vite is not installed (it is in `client/`).
- **Fix:** `netlify.toml` at the root (base `client`, command `npm run build`, publish `dist`, Node 22, SPA redirect) and `client/public/_redirects`; the root `npm run build` now installs the client packages first.
- **Netlify only hosts the frontend.** Added a step-by-step guide for **Netlify + Render (API) + Neon (PostgreSQL/PostGIS)** in [DEPLOYMENT.md](DEPLOYMENT.md), with `VITE_API_URL` and CORS.
- `npm run start:prod` (server): runs migrations and, with `SEED_IF_EMPTY=true`, loads the sample data once into an empty hosted database (Render's free plan has no shell).
- `CLIENT_ORIGIN` accepts wildcard sub-domains such as `https://*.netlify.app` (REST API and Socket.io).
- When the site is hosted without `VITE_API_URL`, pages now show *"Cannot reach the ChargeFinder API … set VITE_API_URL"* instead of failing silently.
