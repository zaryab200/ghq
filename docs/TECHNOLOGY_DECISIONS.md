# Technology Decisions (for supervisor approval)

The three project documents do not agree on every technology. This note records what was built, why, and where each choice is reflected in the documents.

| Concern | Proposal | Proforma | SRS | **Implemented** |
|---|---|---|---|---|
| Frontend | React.js | React.js / Next.js | HTML, CSS, JavaScript | **React.js (Vite) + Tailwind CSS** |
| Backend | Node.js | Node.js and Express.js | "To be finalized" | **Node.js + Express.js (REST)** |
| Database | PostgreSQL with PostGIS | PostgreSQL with PostGIS | **MongoDB** | **PostgreSQL 16 + PostGIS 3.4** |
| Maps | Google Maps API | Google Maps API / Leaflet.js | "To be integrated" | **Leaflet.js + OpenStreetMap** |
| Real-time | Socket.io | Socket.io | not specified | **Socket.io** |

## 1. PostgreSQL + PostGIS instead of MongoDB

The SRS (sections 2.5, 5.3 and 7.1) names MongoDB, but it also says *"The final database structure will be defined in the design phase."* The Proposal and the Proforma both specify PostgreSQL with PostGIS, and the Proposal's ERD (USER, CHARGING_STATION, CHARGER_PLUG, SLOT_RESERVATION, reviews) is relational. PostgreSQL + PostGIS was therefore chosen for these reasons:

1. **Geospatial search is a core requirement** (FR-SRC-01, "nearby station locator"). PostGIS provides a true `GEOGRAPHY` type, accurate distance on the earth's surface (`ST_Distance`), radius queries (`ST_DWithin`) and GiST spatial indexes. MongoDB has 2dsphere indexes, but PostGIS is the industry standard for spatial SQL and is what the Proposal specified.
2. **Reservations need strong consistency** (NFR-04 Reliability: *"maintain accurate station and booking information"*). Preventing two drivers from booking the same charger for overlapping times is enforced by the database itself with an `EXCLUDE USING gist` constraint on `tstzrange(start_time, end_time)`. Combined with row locking inside ACID transactions, double-booking is impossible even under concurrent requests. MongoDB has no equivalent range-exclusion constraint; it would need application-level locking.
3. **The data is relational.** Users → operator profiles → stations → chargers → reservations → reviews are linked by foreign keys with cascading rules, and unique constraints (one review per driver per station, unique charger labels per station). Dashboards rely on joins and aggregates.
4. **Maintainability** (NFR-07): versioned SQL migrations, typed enums and CHECK constraints document the rules in one place.

**PostGIS is optional at run time.** Installing PostGIS on Windows needs an extra Stack Builder step and superuser rights, which was the most common reason the first version would not start. The schema therefore stores plain `latitude`/`longitude` columns; when PostGIS is present the migration adds a generated `GEOGRAPHY` column with a GiST index and all radius/distance queries use PostGIS. Without PostGIS the same queries use the Haversine formula. Both modes are covered by the automated tests.

**Impact on the SRS:** the functional requirements are unchanged. Only the storage technology in sections 2.5, 5.3 and 7.1 differs. Suggested SRS wording: *"Database: PostgreSQL with the PostGIS spatial extension (as specified in the Project Proposal)."*

## 2. Leaflet.js + OpenStreetMap instead of Google Maps

The Proforma allows *"Google Maps API / Leaflet.js"*.

- Leaflet + OpenStreetMap needs **no API key and no billing account**, so the project runs immediately on any machine and costs nothing to deploy. Google Maps requires a credit-card-backed key.
- All map features required by the documents are covered: station pins, popups, user location, search radius circle, fly-to, and a click-to-place location picker for operators.
- Tiles are configurable (`VITE_MAP_TILE_URL`), so a commercial tile provider can be plugged in without code changes.
- "Directions" opens OpenStreetMap routing to the station, addressing the route-planning gap noted in the Proposal's literature review.

## 3. Other decisions

| Decision | Reason |
|---|---|
| Station search and map are **public**; login is required to **reserve** | SRS 2.6: *"Users must have an account to access reservation features."* UC-02 lists login as a precondition, but public browsing is common practice and makes the platform easier to evaluate. Reservation, dashboards and reviews all require authentication. |
| **Charger level** (Level 2 / DC Fast) stored per charger, alongside connector type | SRS FR-STN-01 and the Proposal require Level 2 and DC Fast information. A connector suggests a default level (Type 2 → Level 2, CCS2 → DC Fast) that operators can override. |
| **Rate per kWh** with a displayed hourly equivalent | The Proposal mentions "hourly rates"; the ERD stores a `rate` per plug. Charging is billed per kWh in practice, so the rate is stored per kWh and the UI also shows the equivalent hourly cost at 85 % of rated power. |
| Charging **slot** = a time window on a charger | SRS 1.4 defines a charging slot as *"a time period at a charging station that a driver can reserve"*. Each charger ("plug" in the ERD) can be booked in 15-minute steps for 30 min – 4 h. |
| Operators require **admin approval** | SRS 2.6: *"Station information must be maintained by authorized operators."* |
| JWT (Bearer token) authentication | Stateless and works for both REST and the Socket.io handshake. Passwords are hashed with bcrypt. |
| Payment is out of scope | None of the documents require online payment; an estimated cost is shown and payment is made at the station. |
