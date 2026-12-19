# Database Design: PostgreSQL 16 + PostGIS 3 (optional fallback)

> **Geospatial storage.** Every station stores `latitude` and `longitude` (DOUBLE PRECISION). When PostGIS is installed, `npm run db:migrate` also adds `location GEOGRAPHY(Point,4326)`, a **generated column** computed from latitude/longitude, with a **GiST** spatial index, and the API uses `ST_DWithin` / `ST_Distance`. When PostGIS is not installed (common on Windows), the API uses the Haversine great-circle formula on latitude/longitude instead, so the application still works. The current mode is shown in Admin → System and at `/api/health`.
>
> **System settings.** Migration `002_system_settings.sql` adds `system_settings (key PK, value JSONB, updated_by FK users, updated_at)`, edited by administrators in Admin → System (booking rules, announcement, support contacts, registration switches).

Schema file: `server/src/db/migrations/001_init.sql` · Seed: `server/src/db/seed.js`

## Entity relationship diagram

```
 users (id PK, full_name, email UNIQUE citext, phone, password_hash, role, status, vehicle_model)
   │ 1
   ├──────────── 0..1  operator_profiles (user_id PK/FK, company_name, business_reg_no, status pending|approved|rejected, reviewed_by FK users)
   │ 1
   ├──operates── *  stations (id PK, operator_id FK users, name, address, city, latitude, longitude, [location GEOGRAPHY(Point,4326) generated, PostGIS only],
   │                         opening_time, closing_time, is_24_hours, amenities[], status, is_sample)
   │                    │ 1
   │                    ├── has plugs ── *  charging_slots (id PK, station_id FK, label, connector_type, charger_level,
   │                    │                                   power_kw, price_per_kwh, status)
   │                    │                        │ 1
   │ 1                  │                        │
   ├────books────── *  reservations (id PK, reference UNIQUE, user_id FK, station_id FK, slot_id FK,
   │                                start_time, end_time, estimated_kwh, price_per_kwh, estimated_cost, status, …)
   │ 1                  │ 1
   └───reviews──── *  reviews (id PK, user_id FK, station_id FK, rating 1–5, comment, operator_reply)  UNIQUE(user_id, station_id)

 contact_messages (id, name, email, subject, message, status)
 VIEW station_ratings (station_id, avg_rating, review_count)
```

## Mapping to the Proposal ERD

| Proposal entity / field | Implemented as |
|---|---|
| USER (user_id, name, email, role) | `users` (`id`, `full_name`, `email`, `role`) plus `operator_profiles` for operator business details and approval |
| CHARGING_STATION (station_id, operator_id, name, location) | `stations` (`id`, `operator_id`, `name`, `latitude`, `longitude`, plus generated `location GEOGRAPHY(Point,4326)` when PostGIS is installed) |
| CHARGER_PLUG (plug_id, station_id, connector_type, power_kw, rate) | `charging_slots` (`id`, `station_id`, `connector_type`, `power_kw`, `price_per_kwh`) plus `charger_level` and live `status`. This is the **Connectors** entity: one row per physical connector / charge point. A station's *total slots* = its rows here; *available / occupied* = their live status. |
| Charging time slot (SRS 1.4: "a time period … that a driver can reserve") | Not stored as rows: bookable 15-minute windows are computed from opening hours minus existing `reservations` (`GET /api/stations/:id/availability`), so availability can never drift out of sync with bookings. |
| SLOT_RESERVATION (reservation_id, user_id, station_id, slot_time, status) | `reservations` (`id`, `user_id`, `station_id`, `slot_id`, `start_time`/`end_time` for the slot time, `status`) |
| reviews (review_id, user_id, station_id, rating, comment) | `reviews` (same fields, plus `operator_reply`) |

The table that stores plugs is named `charging_slots` because every plug is the unit a driver books.

## Enumerations
- `user_role`: driver, operator, admin
- `user_status`: active, suspended
- `operator_status`: pending, approved, rejected
- `station_status`: active, inactive, maintenance
- `connector_type`: Type 2, CCS2, CHAdeMO, GB/T, Type 1
- `charger_level`: Level 2, DC Fast
- `slot_status`: available, occupied, maintenance, offline (the API also reports a derived **reserved** status when a confirmed booking covers the current moment)
- `reservation_status`: confirmed, completed, cancelled, no_show
- `message_status`: new, read, resolved

## Duplicate-booking protection (three layers)

1. **Application check:** inside a transaction, the API looks for overlapping confirmed bookings on the charger and for the driver, and returns a clear `409 Conflict`.
2. **Row lock:** `SELECT … FROM charging_slots … FOR UPDATE` serialises concurrent bookings for the same charger.
3. **Database constraints** (the final guarantee, even if the API were bypassed):
```sql
CONSTRAINT no_slot_overlap EXCLUDE USING gist (
  slot_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&
) WHERE (status = 'confirmed'),
CONSTRAINT no_driver_overlap EXCLUDE USING gist (
  user_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&
) WHERE (status = 'confirmed')
```
Half-open ranges `[)` allow back-to-back bookings (10:00–11:00 and 11:00–12:00). Cancelled and completed bookings do not block a slot.

The automated test *"concurrent requests for the same slot: exactly one succeeds"* fires four simultaneous bookings and asserts one `201` and three `409`s.

## Geospatial queries
```sql
-- stations within R km of the user, nearest first (uses the GiST index)
SELECT …, ST_Distance(s.location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography) / 1000 AS distance_km
FROM stations s
WHERE ST_DWithin(s.location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, $radius_m)
ORDER BY distance_km;
```

## Indexes
GiST on `stations.location`; B-tree on foreign keys, `users.role`, `stations.status`, `charging_slots.connector_type` and `charger_level`, `reservations(slot_id, start_time)`; GiST indexes created by the EXCLUDE constraints.

## Automatic completion
Every 60 seconds (and before dashboards load), confirmed reservations whose end time has passed are marked `completed`, and connected clients are notified.

## Commands
| Command | Effect |
|---|---|
| `npm run db:migrate` | Apply pending migrations (tracked in `schema_migrations`) |
| `npm run db:seed` | **Wipe** ChargeFinder tables and insert sample data (refuses in production unless `--force`) |
| `npm run db:reset` | Drop ChargeFinder tables and types, re-migrate and seed (development only; keeps PostGIS) |

## Sample data (Faisalabad)
12 stations, 36 chargers, 4 operators (one pending), 4 drivers, 1 admin, about 45 reservations over the past two weeks plus upcoming ones, 16 reviews and 2 contact messages. Every station has `is_sample = TRUE`; operator names end in "(Sample)"; descriptions state that the data is illustrative.
