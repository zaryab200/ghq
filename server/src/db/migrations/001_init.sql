-- ChargeFinder initial schema
-- PostgreSQL 14+. PostGIS 3+ is used when installed (see migrate.js, which adds
-- the GEOGRAPHY column and spatial index after this file); without PostGIS the
-- app falls back to Haversine distance on latitude/longitude.

CREATE EXTENSION IF NOT EXISTS btree_gist;   -- needed for the reservation overlap EXCLUDE constraints
CREATE EXTENSION IF NOT EXISTS citext;       -- case-insensitive e-mail addresses

-- ---------------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------------
CREATE TYPE user_role          AS ENUM ('driver', 'operator', 'admin');
CREATE TYPE user_status        AS ENUM ('active', 'suspended');
CREATE TYPE operator_status    AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE station_status     AS ENUM ('active', 'inactive', 'maintenance');
CREATE TYPE connector_type     AS ENUM ('Type 2', 'CCS2', 'CHAdeMO', 'GB/T', 'Type 1');
-- SRS FR-STN-01: chargers are classified as Level 2 (AC) or DC Fast Charging
CREATE TYPE charger_level      AS ENUM ('Level 2', 'DC Fast');
CREATE TYPE slot_status        AS ENUM ('available', 'occupied', 'maintenance', 'offline');
CREATE TYPE reservation_status AS ENUM ('confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE message_status     AS ENUM ('new', 'read', 'resolved');

-- ---------------------------------------------------------------------------
-- Users (drivers, operators, administrators)
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          CITEXT       NOT NULL UNIQUE,
  phone          VARCHAR(30),
  password_hash  TEXT         NOT NULL,
  role           user_role    NOT NULL DEFAULT 'driver',
  status         user_status  NOT NULL DEFAULT 'active',
  vehicle_model  VARCHAR(120),
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_users_role ON users(role);

-- One row per operator account: business details + admin approval state
CREATE TABLE operator_profiles (
  user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  company_name   VARCHAR(160)    NOT NULL,
  business_reg_no VARCHAR(80),
  business_phone VARCHAR(30),
  address        TEXT,
  status         operator_status NOT NULL DEFAULT 'pending',
  reviewed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at    TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Charging stations (geospatial)
-- ---------------------------------------------------------------------------
CREATE TABLE stations (
  id             SERIAL PRIMARY KEY,
  operator_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           VARCHAR(160) NOT NULL,
  description    TEXT,
  address        TEXT         NOT NULL,
  city           VARCHAR(80)  NOT NULL DEFAULT 'Faisalabad',
  latitude       DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude      DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  opening_time   TIME NOT NULL DEFAULT '00:00',
  closing_time   TIME NOT NULL DEFAULT '23:59',
  is_24_hours    BOOLEAN NOT NULL DEFAULT TRUE,
  amenities      TEXT[]  NOT NULL DEFAULT '{}',
  contact_phone  VARCHAR(30),
  image_url      TEXT,
  status         station_status NOT NULL DEFAULT 'active',
  is_sample      BOOLEAN NOT NULL DEFAULT FALSE,   -- demonstration data flag
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_stations_lat_lng ON stations(latitude, longitude);
CREATE INDEX idx_stations_operator ON stations(operator_id);
CREATE INDEX idx_stations_status   ON stations(status);

-- ---------------------------------------------------------------------------
-- Charging slots (one physical connector / charge point that can be booked)
-- ---------------------------------------------------------------------------
CREATE TABLE charging_slots (
  id             SERIAL PRIMARY KEY,
  station_id     INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  label          VARCHAR(40)    NOT NULL,
  connector_type connector_type NOT NULL,
  charger_level  charger_level  NOT NULL,
  power_kw       NUMERIC(6,1)   NOT NULL CHECK (power_kw > 0),
  price_per_kwh  NUMERIC(8,2)   NOT NULL CHECK (price_per_kwh >= 0),
  status         slot_status    NOT NULL DEFAULT 'available',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (station_id, label)
);
CREATE INDEX idx_slots_station ON charging_slots(station_id);
CREATE INDEX idx_slots_connector ON charging_slots(connector_type);
CREATE INDEX idx_slots_level ON charging_slots(charger_level);

-- ---------------------------------------------------------------------------
-- Reservations
-- Duplicate-booking protection is enforced by the DATABASE itself:
--   * a slot can never have two overlapping confirmed reservations
--   * a driver can never hold two overlapping confirmed reservations
-- ---------------------------------------------------------------------------
CREATE TABLE reservations (
  id              SERIAL PRIMARY KEY,
  reference       VARCHAR(16) NOT NULL UNIQUE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  station_id      INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  slot_id         INTEGER NOT NULL REFERENCES charging_slots(id) ON DELETE CASCADE,
  start_time      TIMESTAMPTZ NOT NULL,
  end_time        TIMESTAMPTZ NOT NULL,
  vehicle_model   VARCHAR(120),
  estimated_kwh   NUMERIC(8,2) NOT NULL,
  price_per_kwh   NUMERIC(8,2) NOT NULL,      -- price snapshot at booking time
  estimated_cost  NUMERIC(10,2) NOT NULL,
  status          reservation_status NOT NULL DEFAULT 'confirmed',
  cancelled_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  cancel_reason   TEXT,
  cancelled_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CONSTRAINT no_slot_overlap EXCLUDE USING gist (
    slot_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&
  ) WHERE (status = 'confirmed'),
  CONSTRAINT no_driver_overlap EXCLUDE USING gist (
    user_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&
  ) WHERE (status = 'confirmed')
);
CREATE INDEX idx_res_user    ON reservations(user_id);
CREATE INDEX idx_res_station ON reservations(station_id);
CREATE INDEX idx_res_slot_time ON reservations(slot_id, start_time);

-- ---------------------------------------------------------------------------
-- Reviews & ratings (one review per driver per station)
-- ---------------------------------------------------------------------------
CREATE TABLE reviews (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  station_id  INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  operator_reply TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, station_id)
);
CREATE INDEX idx_reviews_station ON reviews(station_id);

-- ---------------------------------------------------------------------------
-- Contact form messages
-- ---------------------------------------------------------------------------
CREATE TABLE contact_messages (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  email       VARCHAR(200) NOT NULL,
  subject     VARCHAR(200) NOT NULL,
  message     TEXT NOT NULL,
  status      message_status NOT NULL DEFAULT 'new',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Convenience view: station rating summary
-- ---------------------------------------------------------------------------
CREATE VIEW station_ratings AS
  SELECT station_id,
         ROUND(AVG(rating)::numeric, 1) AS avg_rating,
         COUNT(*)::int                  AS review_count
    FROM reviews
   GROUP BY station_id;
