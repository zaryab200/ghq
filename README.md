# ⚡ ChargeFinder: Interactive EV Charging Network & Location Portal

ChargeFinder is a full-stack web application that helps electric-vehicle drivers **locate** nearby charging stations on an interactive map, **check** connector types (Level 2 / DC Fast), live slot availability and prices, and **reserve** a charging slot before arriving. Station operators manage their stations, chargers, rates and bookings from a dashboard, and administrators oversee users, operators, stations and platform activity.

> **Final Year Project:** BS Information Technology (2023–2027), Department of Information Technology, Government College Women University Faisalabad (GCWUF).
> **Team:** Muskan Umer Khan (2023-GCWUF-0507, Roll 31) · Maryam Hussain (2023-GCWUF-0479, Roll 03)
> **Supervisor:** Mam Madiha Ramzan

> ⚠️ **Sample data.** All charging stations, operators, prices, bookings and reviews loaded by the seed script are **demonstration data for Faisalabad**. They are flagged `is_sample` in the database and labelled "Sample data" in the UI. They do not describe real facilities.

---

## Contents
1. [Features](#features)
2. [Technology stack](#technology-stack)
3. [Project structure](#project-structure)
4. [Quick start (local)](#quick-start-local)
5. [Demo accounts](#demo-accounts)
6. [Environment variables](#environment-variables)
7. [Testing](#testing)
8. [Deployment](#deployment)
9. [Further documentation](#further-documentation)

---

## Features

| Area | What is implemented |
|---|---|
| **Public site** | Landing page with live statistics and live map preview, About (problem, objectives, architecture, team), Contact form (stored in the database and pushed to the admin inbox in real time) |
| **Authentication** | Registration as driver or operator, login, JWT sessions, bcrypt password hashing, profile and password change, role-based access control (driver / operator / admin), rate limiting on auth endpoints |
| **Interactive map** | Leaflet + OpenStreetMap, colour-coded pins showing free chargers, popups, legend, fly-to on selection, mobile list/map toggle |
| **Station locator & search** | **Location search box** (type an area, road or city such as "Madina Town" or "Lahore": station areas, built-in Pakistani cities and OpenStreetMap places, no API key), "Near me" (browser geolocation) or "Use city centre", radius 1–50 km with PostGIS `ST_DWithin` / `ST_Distance` (or Haversine when PostGIS is not installed), text filter by station, road, area or operator |
| **Filters** | Connector type (Type 2, CCS2, CHAdeMO, GB/T, Type 1), charger level (Level 2 / DC Fast), "available now", sort by distance, rating, price or name |
| **Station details** | Chargers with connector, level, power (kW), rate (PKR/kWh), approximate hourly cost, live status (available / reserved / occupied / maintenance / offline), next booking, amenities, opening hours, directions link, mini-map, ratings breakdown |
| **Reservations** | Pick a charger, date (up to 14 days ahead), duration (30 min – 4 h) and a 15-minute start time from a live availability grid. Cost is estimated server-side. Server checks opening hours, charger status, overlaps, a driver's own overlapping bookings and a limit on active bookings. **Duplicate bookings are impossible:** the slot row is locked (`SELECT … FOR UPDATE`) and PostgreSQL `EXCLUDE` constraints reject overlapping confirmed bookings |
| **Driver dashboard** | Overview stats (upcoming, completed, energy, spend), upcoming reservations, reservation history with tabs, cancellation with reason, directions, "rate this station" prompts, my reviews, profile |
| **Operator dashboard** | Approval gate for new operators, KPIs, 14-day bookings chart, live charger-status donut, latest bookings, toast on each new booking (Socket.io). Station CRUD with map location picker, opening hours and amenities. Charger CRUD (connector, level, power, rate, status) with one-click live status toggle. Booking management (filter by scope, station, status, search; complete / no-show / cancel with reason). Reviews with public replies. Business profile |
| **Admin console** | Platform KPIs, bookings-vs-cancellations chart, status donut, activity feed, newest accounts. User management (search, filter, create users including admins, suspend / activate, delete). Operator approvals (approve / reject with reason / revoke). Station records (table and map view, change status, delete). All reservations (filter, search, cancel). Review moderation. Contact inbox (read / resolved / delete, reply by e-mail). **System page:** database / PostGIS status and table sizes, editable reservation rules (enforced by the API), site-wide announcement banner, support contacts, open/close registrations |
| **Real-time (Socket.io)** | Availability changes, new and cancelled bookings, station edits, operator approval, account suspension, new reviews and contact messages are pushed to the relevant rooms: station viewers, the global map, the operator's private room, the admins room, and the driver's private room |
| **Reviews & ratings** | 1–5 stars plus comment. Only drivers who have charged at the station can review; one review per driver per station (editable, deletable). Operators can reply; admins can moderate |
| **Design** | Dark navy + electric green, Plus Jakarta Sans / Inter (bundled, no CDN), responsive from 360 px phones to desktops, subtle animations, accessible labels and focus states |

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, JavaScript, Tailwind CSS 3, React Router 7, Axios, Leaflet + react-leaflet, Recharts, lucide-react icons, react-hot-toast |
| Backend | Node.js 20.19+ / 22 LTS (tested on 22), Express 5, REST API, Zod validation, JSON Web Tokens, bcryptjs, Helmet, CORS, express-rate-limit, Morgan |
| Database | PostgreSQL 14+ (tested on 16) with **PostGIS 3** (tested on 3.4; optional, Haversine fallback without it), plus the `btree_gist` and `citext` extensions that ship with PostgreSQL |
| Real-time | Socket.io 4 |
| Maps | Leaflet.js with OpenStreetMap tiles (no API key needed) |
| Testing | Node's built-in test runner + Supertest (API, real database), socket.io-client (real-time), playwright-core + Chrome (browser end-to-end) |

PostgreSQL + PostGIS (from the Proposal) is used instead of MongoDB (mentioned in the SRS), and Leaflet/OpenStreetMap instead of Google Maps. The reasons are written up for supervisor approval in [docs/TECHNOLOGY_DECISIONS.md](docs/TECHNOLOGY_DECISIONS.md).

## Project structure

```
ChargeFinder/
├── client/                     React + Vite frontend
│   ├── src/
│   │   ├── components/         Navbar, Footer, StationMap, LocationPicker, BookingPanel, ReviewSection, Charts, ui …
│   │   ├── context/            AuthContext (session, login/register/logout)
│   │   ├── hooks/              useApi, useSocketEvent / useStationRoom, useDebounce
│   │   ├── lib/                api (Axios), socket, format, constants
│   │   └── pages/              Home, About, Contact, Login, Register, MapPage, StationDetails, Profile
│   │       ├── driver/         Overview, Reservations, Reviews
│   │       ├── operator/       Gate, Overview, Stations, StationEditor, Bookings, Reviews
│   │       └── admin/          Overview, Users, Operators, Stations, Reservations, Reviews, Messages, System
│   └── .env.example
├── server/                     Express REST API + Socket.io
│   ├── src/
│   │   ├── config/env.js       environment configuration
│   │   ├── db/                 pool, geo (PostGIS/Haversine), setup, migrate, seed, migrations/001_init.sql, 002_system_settings.sql
│   │   ├── middleware/         auth (JWT + roles), validate (Zod), error handler
│   │   ├── routes/             public, auth, stations, reservations, operator, admin
│   │   ├── services/           reservationService, reservationJobs, stationQueries
│   │   ├── socket/             Socket.io rooms and emit helpers
│   │   ├── app.js              Express app (also serves client/dist in production)
│   │   └── index.js            HTTP + Socket.io server entry point
│   ├── tests/                  api.test.js, system.test.js, socket.test.js (64 tests)
│   └── .env.example
├── tests-e2e/                  browser.test.mjs (40 checks), features.test.mjs (18 checks)
├── docs/                       technology decisions, database, API, deployment, testing, traceability
├── Dockerfile, docker-compose.yml
└── package.json                root convenience scripts
```

## Quick start (local, Visual Studio Code)

> **What changed in this version and why the previous one would not run:** see [docs/FIXES_AND_CHANGES.md](docs/FIXES_AND_CHANGES.md).

### 1. Install these once
| Software | Version | Notes |
|---|---|---|
| **Node.js** | **22 LTS** (20.19+ also works) | https://nodejs.org. Node 18 is **too old**: the React build tool (Vite 8) refuses to start. Check with `node -v`. |
| **PostgreSQL** | 14 or newer (16 recommended) | Windows: the installer from https://www.postgresql.org/download/windows/. **Remember the password you choose for the `postgres` user.** |
| PostGIS | 3.x, **optional** | Windows: at the end of the PostgreSQL installer, open **Stack Builder → Spatial Extensions → PostGIS**. If you skip it, ChargeFinder still works (it uses the Haversine distance formula instead). |
| Visual Studio Code | any | Open the `ChargeFinder` folder with *File → Open Folder*. |

### 2. One command to set everything up
Open the VS Code terminal (*Terminal → New Terminal*) in the `ChargeFinder` folder and run:

```bash
npm run setup
```

This installs all packages, asks for your PostgreSQL details (press Enter to accept defaults, then type your `postgres` password), writes `server/.env` with a random JWT secret, **creates the `chargefinder` database**, creates all tables and constraints, enables PostGIS if it is available, and loads the sample data. It is safe to run again.

### 3. Start the app
```bash
npm run dev
```
- Website: **http://localhost:5173**
- API health check: **http://localhost:5000/api/health** (shows `"database":"connected"` and whether PostGIS or the Haversine fallback is in use)

Stop with `Ctrl + C`. Next time you only need `npm run dev`.

### Useful commands
| Command | What it does |
|---|---|
| `npm run dev` | Start API (port 5000) and website (port 5173) together, with auto-reload |
| `npm run db:reset` | Delete all ChargeFinder data, rebuild tables and reload the sample data |
| `npm run db:seed` | Reload the sample data only |
| `npm run db:migrate` | Apply new database migrations (e.g. after installing PostGIS later) |
| `npm run build` then `npm start` | Production mode: one server at http://localhost:5000 serves the API and the built site |
| `npm test` | 64 automated API tests against a separate `chargefinder_test` database (create it once: `CREATE DATABASE chargefinder_test;`) |

### Manual setup (if you prefer not to use `npm run setup`)
```bash
npm install
npm run install:all
copy server\.env.example server\.env      # macOS/Linux: cp server/.env.example server/.env
# edit server/.env: put your postgres password in DATABASE_URL
```
Create the database in pgAdmin or *SQL Shell (psql)*: `CREATE DATABASE chargefinder;` (and optionally `CREATE EXTENSION postgis;` inside it), then run `npm run db:migrate` and `npm run db:seed`.

### Troubleshooting
| Message | Fix |
|---|---|
| `password authentication failed for user "postgres"` | Wrong password in `server/.env` → fix `DATABASE_URL`, or delete `server/.env` and run `npm run setup` again |
| `connect ECONNREFUSED 127.0.0.1:5432` | PostgreSQL is not running: Windows → Win+R → `services.msc` → start **postgresql-x64-16**. Or your port is not 5432. |
| `Node.js … is too old` / Vite error about Node version | Install Node.js 22 LTS, then close and reopen VS Code |
| `ChargeFinder cannot start yet: …` | Shown by `npm run dev` when packages or `server/.env` are missing → run `npm run setup` |
| `PostGIS is not available` during setup | Only a notice: the app runs with the Haversine fallback. To use PostGIS install it with Stack Builder, run `CREATE EXTENSION postgis;` as `postgres` in the `chargefinder` database, then `npm run db:migrate` |
| `Your database has the old ChargeFinder schema` | Run `npm run db:reset` once |
| Map shows pins on a grey background | No internet access to the OpenStreetMap tile servers. Pins, search and booking still work |
| Port 5000 or 5173 already in use | Close the other program, or change `PORT` in `server/.env` and `VITE_DEV_API_TARGET` in `client/.env` |

### Option B: Docker
Requires Docker Desktop.
```bash
docker compose up --build -d
docker compose exec app node src/db/seed.js --force     # load sample data
```
Open **http://localhost:5000**. The database is exposed on host port **5433**.

**Database only in Docker** (good when PostGIS will not install on Windows): `docker compose up -d db`, then set `DATABASE_URL=postgresql://chargefinder:chargefinder@localhost:5433/chargefinder` in `server/.env` and run `npm run setup`.

## Demo accounts

Created by `npm run db:seed` (sample data):

| Role | E-mail | Password |
|---|---|---|
| Administrator | `admin@chargefinder.pk` | `Admin@123` |
| Operator (approved) | `operator@chargefinder.pk` | `Operator@123` |
| Operator (approved) | `voltpoint@chargefinder.pk` / `chenab@chargefinder.pk` | `Operator@123` |
| Operator (**pending approval**) | `pending.operator@chargefinder.pk` | `Operator@123` |
| Driver | `driver@chargefinder.pk` | `Driver@123` |
| Drivers | `sara@`, `hamza@`, `ayesha@chargefinder.pk` | `Driver@123` |

The login page has one-click buttons that fill these in.

**Suggested demo flow:** sign in as the driver → *Find Stations* → type **Susan Road** in the location box → open the nearest station → reserve a slot → open **Canal Road Supercharge Point** and submit a review (Ali charged there yesterday in the sample data). Filter **CCS2** / **DC Fast** on the map. In a second browser window, sign in as `voltpoint@chargefinder.pk` (operator of Canal Road) and watch the booking toast arrive. Toggle a charger to *maintenance* and watch the driver's station page update without refreshing. Sign in as the admin and approve *Canal City Charging* while the pending operator's dashboard is open, and post an announcement from Admin → System.

## Environment variables

**`server/.env`** (see `server/.env.example`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `DATABASE_SSL` | | `true` for hosted databases that need SSL |
| `JWT_SECRET` | ✅ in production | Long random string used to sign tokens |
| `JWT_EXPIRES_IN` | | Token lifetime (default `7d`) |
| `PORT` | | API port (default `5000`) |
| `CLIENT_ORIGIN` | | Allowed browser origin(s), comma-separated |
| `APP_TIMEZONE` | | Default `Asia/Karachi`, used for opening hours and "today" |
| `TEST_DATABASE_URL` | for tests | Must contain "test"; it is wiped on every run |
| `BOOKING_*` | | Default booking rules (min/max minutes, days ahead, max active). The admin can change them later in Admin → System |
| `GEOCODER_ENABLED`, `GEOCODER_COUNTRY_CODES`, `GEOCODER_URL` | | Place-name search through OpenStreetMap Nominatim (free, no key; limited to Pakistan by default) |
| `DISABLE_POSTGIS` | | `true` to force the Haversine fallback even when PostGIS is installed |

**`client/.env`** (see `client/.env.example`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | API base URL when the frontend is hosted separately (leave empty otherwise) |
| `VITE_DEV_API_TARGET` | Where Vite forwards `/api` in development |
| `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION` | Optional custom map tiles |

**No paid API keys are needed.** Place search uses OpenStreetMap Nominatim, which needs no key but allows about one request per second; the server caches results and spaces requests to respect that. If it cannot be reached, station areas and major Pakistani cities remain searchable. OpenStreetMap tiles are free for light use under the [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/). For heavy production traffic, set `VITE_MAP_TILE_URL` to a tile provider such as MapTiler or Stadia Maps (they issue free keys) and include the key in the URL.

## Testing

```bash
npm test                      # 64 API + real-time tests against chargefinder_test
```
Browser end-to-end checks (needs Google Chrome and a freshly seeded database with the server on port 5000):
```bash
npm run db:reset && npm run build && npm start      # terminal 1
cd tests-e2e && npm install && npm run test:all     # terminal 2 (58 browser checks)
```

Results from the development machine and what each suite covers are in [docs/TESTING.md](docs/TESTING.md).

## Deployment

**Netlify hosts only the React frontend.** The Express API and PostgreSQL need their own hosting. The recommended free setup is **Netlify (frontend) + Render (API) + Neon (PostgreSQL + PostGIS)**: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) walks through it step by step, including `VITE_API_URL` and CORS (`CLIENT_ORIGIN`). `netlify.toml` is included, so Netlify builds the `client` folder correctly.

Other step-by-step guides for **Render** (one service plus managed PostgreSQL), **Railway**, a **VPS with Docker**, and a split **Vercel/Netlify frontend** are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Further documentation

- [docs/TECHNOLOGY_DECISIONS.md](docs/TECHNOLOGY_DECISIONS.md): PostgreSQL + PostGIS vs MongoDB, Leaflet vs Google Maps, and other choices for supervisor approval
- [docs/REQUIREMENTS_TRACEABILITY.md](docs/REQUIREMENTS_TRACEABILITY.md): every SRS requirement (FR / NFR / UC) mapped to pages, endpoints and tests
- [docs/DATABASE.md](docs/DATABASE.md): schema, ERD, mapping to the Proposal ERD, duplicate-booking protection
- [docs/API.md](docs/API.md): REST endpoints and Socket.io events
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): production deployment
- [docs/TESTING.md](docs/TESTING.md): test suites and results

## Publishing to GitHub
```bash
cd ChargeFinder
git init && git add . && git commit -m "ChargeFinder FYP"
git branch -M main
git remote add origin https://github.com/<your-username>/chargefinder.git
git push -u origin main
```
`.gitignore` already excludes `node_modules`, `dist` and `.env` files, so secrets are not committed.
