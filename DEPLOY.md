# Deploying NEXUS (Vercel frontend + Railway backend)

The frontend runs on **Vercel**. The backend (FastAPI) + **Postgres** + **Redis**
run on **Railway**. This guide gets a public, working demo live.

> Architecture note: locally NEXUS runs 7 Docker services. For a hosted demo you
> only need **backend + Postgres + Redis** — the app degrades gracefully without
> TimescaleDB, MinIO, MLflow, and Celery. Core features (auth, assets, telemetry,
> KPIs, alerts, dashboards) all work with just these three.

---

## Part 1 — Backend on Railway

### 1. Create the project
1. Go to **railway.app** → sign in with GitHub → **New Project**.
2. Choose **Deploy from GitHub repo** → select **Krishmonpara/Nexus-AI**.

### 2. Point the service at the backend
Railway will add a service. Open it → **Settings**:
- **Root Directory** → `nexus/backend`
- **Build** → it will auto-detect the `Dockerfile` (config is in
  `nexus/backend/railway.json` — production start command + `/health` check).

### 3. Add the databases
In the project canvas: **+ New** →
- **Database → Add PostgreSQL**  (service named `Postgres`)
- **Database → Add Redis**  (service named `Redis`)

### 4. Set the backend environment variables
Open the **backend service → Variables** and add (use Railway's reference syntax
so they auto-wire to the database services):

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://${{Postgres.PGUSER}}:${{Postgres.PGPASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}` |
| `SYNC_DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `JWT_SECRET` | any long random string |
| `ANTHROPIC_API_KEY` | *(optional)* your Claude key — AI Query falls back to a mock without it |

> The split matters: `DATABASE_URL` must use the **async** driver
> (`postgresql+asyncpg://`); `SYNC_DATABASE_URL` uses the **sync** driver
> (`postgresql://`, which Railway's `DATABASE_URL` already is).
>
> If you renamed the DB services, replace `Postgres` / `Redis` in the references
> with your actual service names.

### 5. Deploy & grab the URL
1. Railway redeploys automatically. Watch **Deploy Logs** for:
   - `[startup] TimescaleDB extension skipped: ...` ← expected on vanilla Postgres, harmless
   - `[startup] seed: ... ` ← demo data loading
   - `Application startup complete.`
2. Backend service → **Settings → Networking → Generate Domain**.
3. Copy the public URL, e.g. `https://nexus-backend-production.up.railway.app`.
4. Verify it: open `https://<that-url>/health` → should return
   `{"data":{"status":"healthy"},...}` and `/docs` shows the Swagger UI.

---

## Part 2 — Point the Vercel frontend at it

`NEXT_PUBLIC_*` vars are **baked at build time**, so you must redeploy after setting them.

1. Vercel → your project → **Settings → Environment Variables**, set (Production):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://<your-railway-url>` |
   | `NEXT_PUBLIC_WS_URL` | `wss://<your-railway-url>` |

   (Same host — `https` for API, `wss` for the telemetry websocket. No trailing slash.)
2. Confirm **Root Directory** = `nexus/frontend` (Settings → Build and Deployment).
3. **Deployments → ⋯ → Redeploy** so the new env bakes in.

---

## Part 3 — Verify end to end
1. Open your Vercel URL → you should land on `/login`.
2. Click **Admin** (demo quick-fill) → **Sign In**.
3. You should reach `/hub` with live data (assets, alerts, health rings).

### Troubleshooting
- **Login fails / network error** → the frontend can't reach the backend. Re-check
  `NEXT_PUBLIC_API_URL` and that you **redeployed** Vercel after setting it. Open the
  browser console/network tab — calls should hit your Railway URL, not `localhost:8000`.
- **CORS error** → the backend already allows all origins; this usually means the
  request is hitting the wrong host (stale build). Redeploy Vercel.
- **Backend 5xx on first calls** → check Railway logs; usually the `DATABASE_URL`
  async-driver prefix is missing (`postgresql+asyncpg://`).
- **No data** → first boot seeds automatically; if empty, redeploy the backend so
  `startup.py` runs against the now-ready Postgres.
