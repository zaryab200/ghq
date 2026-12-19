# REST API & Socket.io Reference

Base URL: `/api` · JSON in and out · Auth: `Authorization: Bearer <token>` (returned by login/register)

Errors look like `{ "error": "message", "details": [{ "field": "...", "message": "..." }] }` with status codes 400 (validation), 401 (not signed in), 403 (wrong role, suspended, or operator not approved), 404, 409 (conflict, e.g. overlapping booking), 429 (rate limited) and 500.

## Public
| Method | Path | Description |
|---|---|---|
| GET | `/health` | API and database status, PostGIS version and geospatial mode (`postgis` or `haversine`) |
| GET | `/stats` | Landing-page figures (stations, chargers, reservations, avg rating …) |
| GET | `/meta` | Connector types, charger levels, amenities, booking rules (set by the admin), public settings (announcement, support contacts) |
| GET | `/geocode?q=` | Location search for the map: station areas, built-in Pakistani cities and OpenStreetMap Nominatim places → `{ results: [{ name, detail, lat, lng, source }], external: ok\|unavailable\|disabled }` |
| POST | `/contact` | `{ name, email, subject, message }` → stored and pushed to admins |

## Authentication `/auth`
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | `{ full_name, email, password, phone?, role: driver\|operator, vehicle_model?, company_name (operators), business_reg_no?, business_phone?, business_address? }` |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | Current user (with operator profile) |
| PUT | `/auth/me` | Update profile / business details |
| PUT | `/auth/me/password` | `{ current_password, new_password }` |

## Stations `/stations`
| Method | Path | Description |
|---|---|---|
| GET | `/stations` | Search & locator. Query: `q`, `connector` (comma list), `level` (`Level 2`\|`DC Fast`), `lat`, `lng`, `radius_km`, `available=true`, `min_power`, `max_price`, `sort` (`distance`\|`rating`\|`price`\|`name`), `limit` |
| GET | `/stations/:id` | Details + chargers with `live_status`, `next_reservation_at`, rating distribution |
| GET | `/stations/:id/availability?from=ISO&to=ISO` | Booked time ranges per charger (no personal data), max 8 days |
| GET | `/stations/:id/reviews` | Reviews |
| POST | `/stations/:id/reviews` | Driver; `{ rating 1–5, comment? }`; requires a session at the station; upserts |
| DELETE | `/stations/:id/reviews/mine` | Delete own review |

## Reservations `/reservations` (signed in)
| Method | Path | Description |
|---|---|---|
| POST | `/reservations` | Driver; `{ slot_id, start_time (ISO, 15-min aligned), duration_minutes (30–240, step 15), vehicle_model?, estimated_kwh? }` |
| GET | `/reservations/mine?scope=upcoming\|past\|all&status=` | Own reservations / history |
| GET | `/reservations/:id` | Own reservation |
| PATCH | `/reservations/:id/cancel` | Driver; `{ reason? }`; only before the start time |

Server-side checks on create: charger exists and is not maintenance/offline; station active; operator approved and active; within opening hours (station time zone); not in the past; ≤ 14 days ahead; no overlap on the charger; no overlap with the driver's own bookings; ≤ 3 active bookings per driver. The cost is calculated on the server.

## Operator `/operator` (role operator; all routes except `/status` need admin approval)
| Method | Path | Description |
|---|---|---|
| GET | `/operator/status` | Operator profile / approval state |
| GET | `/operator/overview` | KPIs, 14-day chart, charger states, recent bookings |
| GET/POST | `/operator/stations` | List / create (`name, address, city, lat, lng, is_24_hours, opening_time, closing_time, amenities[], contact_phone, image_url, status`) |
| GET/PUT/DELETE | `/operator/stations/:id` | Read / update / delete (delete blocked if upcoming bookings) |
| POST | `/operator/stations/:id/slots` | Add charger `{ label, connector_type, charger_level?, power_kw, price_per_kwh, status }` |
| PUT/DELETE | `/operator/slots/:id` | Update / remove charger |
| PATCH | `/operator/slots/:id/status` | `{ status }`: instant live status change |
| GET | `/operator/reservations?scope=&station_id=&status=&q=` | Bookings at own stations |
| PATCH | `/operator/reservations/:id/status` | `{ status: completed\|no_show\|cancelled, reason? }` |
| GET | `/operator/reviews` | Reviews of own stations |
| PATCH | `/operator/reviews/:id/reply` | `{ reply }` |

## Admin `/admin` (role admin)
| Method | Path | Description |
|---|---|---|
| GET | `/admin/overview` | Platform KPIs, charts, activity feed |
| GET/POST | `/admin/users` | List (`role`, `status`, `q`) / create any role |
| PATCH/DELETE | `/admin/users/:id` | `{ status: active\|suspended, full_name?, phone? }` / delete (not self, not last admin) |
| GET | `/admin/operators?status=` | Operator applications |
| PATCH | `/admin/operators/:id` | `{ status: approved\|rejected\|pending, rejection_reason? }` |
| GET | `/admin/stations?status=&q=` · `/admin/stations/:id` | Station records |
| PATCH/DELETE | `/admin/stations/:id` | `{ status }` / delete |
| GET | `/admin/reservations?status=&q=` | All reservations |
| PATCH | `/admin/reservations/:id/cancel` | `{ reason? }` |
| GET / DELETE | `/admin/reviews` · `/admin/reviews/:id` | Moderation |
| GET / PATCH / DELETE | `/admin/messages` · `/admin/messages/:id` | Contact inbox |
| GET / PUT | `/admin/settings` | System settings: `announcement`, `support_email`, `support_phone`, `support_hours`, `platform_name`, `allow_driver_registration`, `allow_operator_registration`, `booking_min_minutes`, `booking_max_minutes`, `booking_max_days_ahead`, `booking_max_active` (PUT accepts any subset) |
| GET | `/admin/system` | System information: Node.js version, uptime, PostgreSQL version and size, PostGIS / Haversine mode, migrations, row counts per table |

## Socket.io
Connect to the same origin; pass `auth: { token }` to join private rooms.

| Room | Who | Events received |
|---|---|---|
| `stations` | everyone | `availability:changed`, `station:changed` |
| `station:<id>` | clients that emit `station:subscribe <id>` | `availability:changed`, `station:changed`, `review:created` |
| `operator:<id>` | that operator | `reservation:created`, `reservation:updated`, `availability:changed`, `review:created` |
| `admins` | administrators | `reservation:created`, `reservation:updated`, `operator:registered`, `contact:new` |
| `user:<id>` | that user | `reservation:updated` (e.g. operator cancelled), `operator:status`, `account:suspended` |
