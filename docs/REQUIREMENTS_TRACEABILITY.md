# Requirements Traceability

Maps every requirement in the SRS (and the Proposal/Proforma feature lists) to the implementation and the tests that verify it.

## Functional requirements

| ID | Requirement (SRS) | Frontend | Backend | Verified by |
|---|---|---|---|---|
| FR-USR-01 | Users can create accounts | `/register` (driver or operator) | `POST /api/auth/register` | API: register, duplicate e-mail, weak password, operator pending · E2E |
| FR-USR-02 | Authenticate users before account access | `/login`, `ProtectedRoute` | `POST /api/auth/login`, `requireAuth`, `requireRole` | API: wrong password, forged token, RBAC · E2E: redirect from /admin |
| FR-SRC-01 | Search stations by location | `/map`: **location search box** (areas, cities, OpenStreetMap places), station text filter, Near me, Use city centre, radius | `GET /api/geocode?q=`, `GET /api/stations?q=&lat=&lng=&radius_km=` (PostGIS or Haversine) | API: geocode + nearby sorted by distance, text search · E2E: location search |
| FR-SRC-02 | Show station locations on an interactive map | `StationMap` (Leaflet + OSM) on Home, Map, Station, Admin | `lat`/`lng` from `GEOGRAPHY` | E2E: 12 pins rendered |
| FR-STN-01 | Show connector types incl. Level 2 and DC Fast | Station cards, details, filters | `connector_type`, `charger_level`; `?connector=`, `?level=` | API: connector and level filters · E2E |
| FR-STN-02 | Show availability status of charging slots | Live badges, free count, booking grid | `live_status` (available / reserved / occupied / maintenance / offline), `/availability` | API: "reserved" status, availability ranges · Socket + E2E real-time |
| FR-STN-03 | Provide charging prices | Rate per kWh, hourly equivalent, estimated cost | `price_per_kwh`, server-side `estimated_cost` | API: cost calculated server-side |
| FR-RES-01 | Reserve available charging slots | `BookingPanel` on `/stations/:id`; `/driver/reservations` | `POST /api/reservations`, `PATCH …/cancel`, `GET …/mine` | API: 12 reservation tests incl. concurrency · E2E |
| FR-OPR-01 | Operator dashboard after login | `/operator` | `GET /api/operator/overview` | API · E2E |
| FR-OPR-02 | Add, edit, update station information | `/operator/stations`, `/operator/stations/:id` | `POST/PUT/DELETE /api/operator/stations` | API: create, validation, ownership, delete rules · E2E |
| FR-OPR-03 | Manage connector details | Charger modal (connector, level, power, rate) | `POST/PUT/DELETE /api/operator/slots` | API: add charger, duplicate label, edit price |
| FR-OPR-04 | Update slot availability and pricing | One-click status buttons; rate field | `PATCH /api/operator/slots/:id/status`, `PUT /api/operator/slots/:id` | API · Socket · E2E real-time |
| FR-OPR-05 | View and manage user reservations | `/operator/bookings` | `GET /api/operator/reservations`, `PATCH …/status` | API: own-stations-only, complete/no-show/cancel rules · E2E |
| FR-ADM-01 | Manage registered users | `/admin/users` | `/api/admin/users` (list, create, suspend, delete) | API: suspend blocks tokens, self-protection |
| FR-ADM-02 | Monitor charging station records | `/admin/stations` (table + map) | `/api/admin/stations` | API: status change hides station |
| FR-ADM-03 | Manage operator accounts | `/admin/operators` | `PATCH /api/admin/operators/:id` | API + E2E: approval unlocks operator live |
| FR-ADM-04 | Oversee system activities | `/admin` overview, activity feed, reservations, reviews, messages, **`/admin/system`** (system information, booking rules, announcement, support details, registration switches) | `/api/admin/overview`, `/reservations`, `/reviews`, `/messages`, `/settings`, `/system` | API (`system.test.js`) · E2E |

## Additional features from the Proposal / Proforma / brief

| Feature | Where |
|---|---|
| Nearby station locator | `/map`: Near me (geolocation), radius 1–50 km |
| User reviews & ratings | `ReviewSection`, `/driver/reviews`, `/operator/reviews` (replies), `/admin/reviews` (moderation) |
| Real-time availability (Socket.io) | `server/src/socket`, `useSocketEvent`, `useStationRoom` |
| Operator manages power output and rates | Charger form: `power_kw`, `price_per_kwh`, hourly equivalent |
| Landing, About, Contact pages | `/`, `/about`, `/contact` |
| Route planning gap (literature review) | "Directions" button opens OpenStreetMap routing to the station |

## Use cases

| UC | Use case | Implemented flow |
|---|---|---|
| UC-01 | Register and log in | `/register` → `/login` → role dashboard |
| UC-02 | Search charging station | `/map` → enter a location / use Near me → list + map → select → `/stations/:id` |
| UC-03 | Reserve charging slot | `/stations/:id` → choose charger, date, duration → free start time → confirm → reference shown → `/driver/reservations` |
| UC-04 | Manage charging station | `/operator/stations` → select → edit info / map location → manage chargers, availability, pricing → save |
| UC-05 | Manage reservations | `/operator/bookings` → filter → complete / no-show / cancel |
| UC-06 | Administer system | `/admin/*` |

## Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| NFR-01 Performance | Reasonable response time | Indexed queries (GiST spatial, B-tree FKs), single-query station summaries, code-split frontend. Typical API responses in local testing take 2–20 ms |
| NFR-02 Security | Authentication and secure handling | bcrypt hashes, JWT, role checks on every protected route, ownership checks (operators only see their own data), Zod validation, parameterised SQL (no SQL injection), Helmet headers, CORS whitelist, rate limiting on login/register/contact, suspended accounts lose access immediately |
| NFR-03 Usability | Simple, friendly UI | Consistent design system, clear empty / error / loading states, toasts, confirmation dialogs, demo-account buttons |
| NFR-04 Reliability | Accurate station and booking data | ACID transactions, row locks, EXCLUDE constraints, FK/unique/CHECK constraints, automatic completion job |
| NFR-05 Availability | Accessible when needed | Stateless API, deployable to managed hosts (docs/DEPLOYMENT.md), Socket.io auto-reconnect |
| NFR-06 Compatibility | Common browsers and screen sizes | Responsive layouts tested at 390 px and 1440 px in Chrome (automated). React and Leaflet support all current browsers; Firefox, Edge and Safari were not tested automatically |
| NFR-07 Maintainability | Easy future updates | Modular routes/services/components, versioned SQL migrations, environment-based config, automated test suites |
