# Deployment Guide

## Recommended free setup: Netlify (frontend) + Render (API) + Neon (database)

**Important: Netlify can only host the React website (`client/`).** It cannot run the Express API, Socket.io or PostgreSQL. If you deploy only to Netlify, the pages load but every list stays empty. You need three free services:

| Part | Service | What runs there |
|---|---|---|
| Database | **Neon** (neon.tech) | PostgreSQL with PostGIS |
| Backend API | **Render** (render.com), free Web Service | `server/`: Express REST API + Socket.io |
| Frontend | **Netlify** (netlify.com) | `client/`: the built React site |

```
Browser ──► https://<site>.netlify.app            (React, from Netlify)
   │
   └──── API + live updates ──► https://<api>.onrender.com/api   (Express on Render)
                                         │
                                         └──► Neon PostgreSQL (+ PostGIS)
```

First push the whole `ChargeFinder` folder to a GitHub repository (README → *Publishing to GitHub*). `.env` files are ignored, so no passwords are uploaded.

### Step 1: Database on Neon
1. Sign up at https://neon.tech → **Create project**. Name it `chargefinder`. Choose region **AWS Asia Pacific (Singapore)** (closest to Pakistan) and PostgreSQL **16**.
2. On the project dashboard click **Connect**, and copy the connection string. It looks like
   `postgresql://neondb_owner:XXXX@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Optional but recommended: open **SQL Editor** and run `CREATE EXTENSION IF NOT EXISTS postgis;` (the app also tries this itself; without PostGIS it uses the Haversine fallback and still works).

### Step 2: Backend on Render
1. Sign up at https://render.com with GitHub → **New → Web Service** → select your repository.
2. Fill in:
   | Setting | Value |
   |---|---|
   | Root Directory | `server` |
   | Runtime | Node |
   | Build Command | `npm install` |
   | Start Command | `npm run start:prod` |
   | Instance Type | Free |
3. **Environment variables** (*Environment* tab):
   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | the Neon connection string from Step 1 |
   | `DATABASE_SSL` | `true` |
   | `JWT_SECRET` | a long random string, e.g. output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
   | `CLIENT_ORIGIN` | `https://*.netlify.app` for now; change to your exact Netlify URL after Step 3 |
   | `SEED_IF_EMPTY` | `true` (loads the sample stations and demo accounts once, into an empty database) |
   | `APP_TIMEZONE` | `Asia/Karachi` |
4. **Create Web Service.** `npm run start:prod` applies the migrations, loads the sample data if the database is empty, and starts the API. In the *Logs* you should see `geospatial mode: PostGIS` and `ChargeFinder API listening … (database connected)`.
5. Copy your URL, e.g. `https://chargefinder-api.onrender.com`, and open `https://chargefinder-api.onrender.com/api/health`. It must show `"database":"connected"`.

> **Render free plan:** the API sleeps after 15 minutes without visitors and takes about a minute to wake up. Before a demo or viva, open `/api/health` first and wait until it answers.

### Step 3: Frontend on Netlify
1. Netlify → **Add new site → Import an existing project → GitHub** → select the repository.
2. Netlify reads **`netlify.toml`** from the repository, so the build settings fill in automatically: base directory `client`, build command `npm run build`, publish directory `dist`, Node 22, and the page-refresh redirect. *(The earlier "vite: not found" error happened because the build ran in the root folder, where Vite is not installed. `netlify.toml` fixes that.)*
3. Before deploying, open **Site configuration → Environment variables → Add a variable**:
   | Key | Value |
   |---|---|
   | `VITE_API_URL` | your Render URL, e.g. `https://chargefinder-api.onrender.com` (no `/api`, no trailing `/`) |
4. **Deploy site.** If you add or change `VITE_API_URL` later, use **Deploys → Trigger deploy → Clear cache and deploy site**, because Vite writes this value into the site at build time.
5. Your site is at e.g. `https://chargefinder-fyp.netlify.app`.

### Step 4: Lock CORS to your site
On Render, change `CLIENT_ORIGIN` to your exact Netlify address, e.g. `https://chargefinder-fyp.netlify.app` (several addresses can be separated by commas; `https://*.netlify.app` also allows deploy previews). Render redeploys automatically.

### Step 5: Check it
- Open the Netlify site → **Find Stations**: 12 sample stations appear on the map.
- Sign in as `driver@chargefinder.pk` / `Driver@123` and reserve a slot. Demo logins: see the README.
- If a page says *"Cannot reach the ChargeFinder API … set VITE_API_URL"*: `VITE_API_URL` is missing on Netlify, so add it and *Clear cache and deploy*.
- If it says *"Cannot reach the ChargeFinder API at https://…"*: the Render service is asleep or failed (check its Logs), or `CLIENT_ORIGIN` does not match your Netlify URL.

**Drag-and-drop deploy instead of GitHub:** on your PC run `cd client`, then `set VITE_API_URL=https://chargefinder-api.onrender.com` (PowerShell: `$env:VITE_API_URL="https://chargefinder-api.onrender.com"`), then `npm run build`, and drag the **`client/dist`** folder (not the project ZIP) onto Netlify's *Deploys* page.

---

## Other options

ChargeFinder can also deploy as **one Node.js service** (the Express API also serves the built React app and Socket.io) plus **one PostgreSQL database with PostGIS**.

Before any deployment:
- Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- The database must support the **PostGIS** extension (Render, Railway, Neon, Supabase, AWS RDS and Azure all do).

---

## Option 1: Render (free tier available)

1. Push the project to GitHub (see the README).
2. **Database:** Render dashboard → *New → PostgreSQL*. After it is created, open *Connect → PSQL Command* and run `CREATE EXTENSION postgis;` once. Copy the **Internal Database URL**.
3. **Web service:** *New → Web Service* → select the repository.
   - Root directory: *(leave empty)*
   - Build command: `npm install --prefix server && npm install --prefix client --include=dev && npm run build --prefix client`
   - Start command: `npm run db:migrate --prefix server && npm start --prefix server`
   - Environment variables:
     - `NODE_ENV=production`
     - `DATABASE_URL=<internal database URL>`
     - `DATABASE_SSL=false` (internal URL) or `true` (external URL)
     - `JWT_SECRET=<generated secret>`
     - `CLIENT_ORIGIN=https://<your-service>.onrender.com`
4. Deploy. To load the sample data once, open the service *Shell* and run `cd server && node src/db/seed.js --force`.
5. Open `https://<your-service>.onrender.com`. WebSockets work on Render web services without extra settings.

## Option 2: Railway

1. *New project → Deploy from GitHub repo*. Railway detects the `Dockerfile` and builds it.
2. Add a database: *New → Database → PostgreSQL*. In its *Data* tab, run `CREATE EXTENSION postgis;`. If the extension is missing, deploy the **PostGIS** template from Railway's template gallery instead.
3. On the app service, set `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `JWT_SECRET`, `CLIENT_ORIGIN=https://<app>.up.railway.app`, and `PORT=5000`.
4. Load sample data once: `railway run node server/src/db/seed.js --force`, or use the service shell.

## Option 3: Any VPS (Ubuntu) with Docker

```bash
git clone https://github.com/<you>/chargefinder.git && cd chargefinder
export JWT_SECRET=$(openssl rand -hex 48)
docker compose up --build -d
docker compose exec app node src/db/seed.js --force    # optional sample data
```
Put Nginx or Caddy in front for HTTPS. For Nginx, forward WebSocket upgrades:
```nginx
location / {
  proxy_pass http://127.0.0.1:5000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```
Also change `CLIENT_ORIGIN` in `docker-compose.yml` to your domain and the database password from the default.

## Option 4: Frontend on Vercel/Netlify, API elsewhere

For Netlify follow the recommended setup at the top of this guide (`netlify.toml` is included).

1. Deploy the API (Option 1, 2 or 3).
2. On Vercel, set the project root to `client`, build `npm run build`, output `dist`.
3. Set `VITE_API_URL=https://<your-api-host>` in the frontend environment.
4. Add a SPA fallback: Netlify `client/public/_redirects` containing `/* /index.html 200`; Vercel rewrites all routes to `/index.html`.
5. Set `CLIENT_ORIGIN=https://<your-frontend-host>` on the API so CORS and Socket.io accept it.

---

## Production checklist
- [ ] `JWT_SECRET` set to a long random value (the server refuses to start in production without it)
- [ ] Default database password changed
- [ ] `CLIENT_ORIGIN` matches the public URL exactly (scheme + host)
- [ ] HTTPS enabled (all the platforms above provide it)
- [ ] Decide whether to keep the **sample data**. To start empty, skip the seed and create the first admin with SQL: register normally, then run `UPDATE users SET role='admin' WHERE email='you@example.com';`
- [ ] For high map traffic, switch `VITE_MAP_TILE_URL` to a tile provider with an API key (OSM's public tiles are for light use)
- [ ] Database backups enabled on the hosting provider

## What was verified
- Netlify, Render, Neon, Railway and Vercel were **not** deployed during development (no accounts). For the recommended setup, these were tested locally instead: a clean `npm ci && npm run build` of `client/` exactly as `netlify.toml` runs it; the built site served from a separate static host with page-refresh fallback, calling the API on another origin (map, login, station pages worked); the clear error when `VITE_API_URL` is missing; `npm run start:prod` in production mode on an empty database (migrations + one-time sample data, not repeated on restart); and CORS for `https://*.netlify.app` (allowed) vs. other origins (blocked), for both the REST API and Socket.io.
- The full Docker app image build was not re-tested in the latest revision (no internet inside the Docker build on the test machine); the PostGIS database container was.
