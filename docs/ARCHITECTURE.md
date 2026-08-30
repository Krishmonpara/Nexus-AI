# NEXUS — Architecture Spec (agent-readable)

> **HTML for the human, Markdown for the agent.**
> The same plan rendered two ways. Humans open [`architecture.html`](architecture.html) — a clickable
> graph where every layer drills in. Agents read *this* file — a flat, executable spec of every
> node, endpoint, schema, cache, and rate-limit rule, with the source file for each.
>
> Open the interactive map: `open docs/architecture.html` (or serve the repo and visit
> `/docs/architecture.html`).

The system is a **7-service Docker stack**: a Next.js console → a FastAPI gateway (12 routers) →
services & two in-process caches → TimescaleDB / Redis / MinIO / MLflow, with Celery doing async +
scheduled work. Response envelope everywhere: `{ data, meta, error }`.

---

## 1. Layers (graph columns)

| Layer | Members | Source |
|---|---|---|
| **Client** | Operator browser (JWT bearer; roles: admin/engineer/viewer) | — |
| **Next.js console** | hub, dashboard, assets, assets/[id], telemetry, alerts, ai-query, models, features, labeling, plants, terminal, Sidebar/TopBar | `frontend/app/**` |
| **Frontend infra** | `nexusApi` client, React Query cache, Auth store (Zustand persist) | `frontend/lib/**` |
| **API gateway** | FastAPI app, CORS middleware, AI rate limiter | `backend/app/main.py`, `backend/app/api/v1/ai.py` |
| **FastAPI routers** | auth, plants, assets, telemetry, labels, features, models, alerts, ai, stats, ingest, ws | `backend/app/api/v1/*.py` |
| **Services / cache** | kpi_service, forecast_service, telemetry_service, ai_service, narrative cache | `backend/app/services/*.py`, `backend/app/api/v1/alerts.py` |
| **Stores / workers / ML** | TimescaleDB, Redis, MinIO, MLflow, Celery worker, Celery beat, ML pipeline, Anthropic API | `docker-compose.yml`, `backend/celery_worker.py`, `ml/**` |

---

## 2. API surface (every endpoint)

All paths are prefixed `/api/v1`. Source: `backend/app/api/v1/`. Registered in `__init__.py`.

### auth — `/auth` · `auth.py`
| Method | Path | Purpose | Response |
|---|---|---|---|
| POST | `/login` | email+password → tokens | `{access_token, refresh_token, token_type, user}` |
| POST | `/signup` | create user | same as login |

### plants — `/plants` · `plants.py`
| Method | Path | Purpose |
|---|---|---|
| GET | `` | list plants → `Plant[]` |
| POST | `` | create plant |
| GET | `/{plant_id}/assets` | `Asset[]` in plant |
| GET | `/{plant_id}/summary` | `PlantSummary` (KPIs, health, alert counts, assets) |

### assets — `/assets` · `assets.py` *(busiest router)*
| Method | Path | Purpose |
|---|---|---|
| GET | `` | list; filters `plant_id`, `status` → `Asset[]` |
| GET | `/{asset_id}` | `AssetDetail` (+ sensor_count, active_alerts) |
| GET | `/{asset_id}/sensors` | `Sensor[]` |
| GET | `/{asset_id}/forecast` | `ForecastResult`; query `sensor_id`, `horizon_hours` |
| GET | `/{asset_id}/kpis` | `AssetKPIs` (OEE/MTBF/MTTR/availability) |

Reaches: `kpi_service`, `forecast_service`, `telemetry_service`, TimescaleDB.

### telemetry — `/telemetry` · `telemetry.py`
| Method | Path | Purpose |
|---|---|---|
| GET | `/{sensor_id}` | points; query `from`, `to`, `agg=1m` |
| GET | `/{sensor_id}/stats` | `TelemetryStats` (mean/std/min/max/last/count) |
| GET | `/{sensor_id}/quality` | `SensorQualityData` (completeness/freshness/noise/score) |

### labels — `/labels` · `labels.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/sessions/ensure` | get-or-create labeling session for `sensor_id` |
| POST | `` | create label |
| GET | `/{sensor_id}` | `Label[]` |
| PUT | `/{label_id}` | update (versioned) |
| DELETE | `/{label_id}` | delete |
| GET | `/export/{sensor_id}` | export JSON/CSV |

### features — `/features` · `features.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/generate` | **enqueue** Celery feature job |
| GET | `/{sensor_id}` | `FeatureSet[]` |
| GET | `/preview/{feature_set_id}` | feature-matrix rows |

### models — `/models` · `ml_models.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/train` | **enqueue** training experiment |
| GET | `/{model_id}/job` | poll job status |
| GET | `` | `MLModelRow[]` + metrics |
| GET | `/{model_id}` | model detail |
| POST | `/{model_id}/deploy` | one-click promote to deployed |
| POST | `/{model_id}/predict` | score `values[]` → anomaly scores |

### alerts — `/alerts` · `alerts.py`
| Method | Path | Purpose |
|---|---|---|
| GET | `` | list; filters `severity`, `status`, `plant_id` → `Alert[]` |
| POST | `/rules` | create alert rule |
| GET | `/rules` | `AlertRule[]` |
| POST | `/{alert_id}/resolve` | mark resolved |
| POST | `/{alert_id}/narrative` | AI root-cause narrative — **cached** (see §3) |

### ai — `/ai` · `ai.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/query` | Claude tool-use loop — **rate-limited** (see §4) |
| GET | `/history` | last 50 in-memory queries |
| GET | `/brief` | latest autonomous Fleet Intelligence Brief (`AgentBrief`) |
| GET | `/briefs` | recent briefs, newest first (incl. budget-skipped runs) |

### stats — `/stats` · `stats.py`
| Method | Path | Purpose |
|---|---|---|
| GET | `/overview` | `StatsOverview` (assets, sensors, open alerts, deployed models, 24h points, avg health, fleet KPIs) |

### ingest — `/ingest` · `ingest.py`
| Method | Path | Purpose |
|---|---|---|
| POST | `/stream` | single reading → hypertable |
| POST | `/batch` | bulk readings |

### ws — `ws.py`
| Method | Path | Purpose |
|---|---|---|
| WS | `/ws/telemetry/{sensor_id}` | push live frames to signal viewer |

---

## 3. Caching (keys + invalidation)

There are **two server caches** plus the **client cache**. There is **no Redis app cache** — Redis is only the Celery broker.

### 3.1 React Query (client) — `frontend/lib/hooks/useQueryClient.tsx`
- **Config:** `staleTime 10s`, `retry 1`, `refetchOnWindowFocus: false`.
- **Keys (queryKey):** `["stats-overview"]`, `["assets"]` (30s), `["alerts","open","ticker"]` (30s), `["sidebar-alerts-live"]` (15s → P1 toast), `["telemetry", sensorId, …]`, `["models"]`, `["plants"]`.
- **Invalidation:** time-based via per-query `refetchInterval`; event-based via `queryClient.invalidateQueries` after mutations (deploy/resolve/train); window-focus refetch disabled.

### 3.2 Narrative cache (server) — `backend/app/api/v1/alerts.py`
- **Structure:** `_narrative_cache: dict[int, dict]`.
- **Key:** `alert_id`. **Value:** `{root_cause, impact, recommended_actions[], urgency, …}`.
- **Path:** `POST /api/v1/alerts/{alert_id}/narrative` — read-through: return cached if present, else generate via `ai_service` and store.
- **Invalidation:** **no TTL** (narratives are immutable); **cleared on process restart**; bounded by distinct narrated `alert_id`s.

### 3.3 Settings singleton — `backend/app/core/config.py`
- `@lru_cache` on `get_settings()` → one `Settings` instance per process.

---

## 4. Rate limiting (rules + routes + storage)

Source: `backend/app/api/v1/ai.py`.

- **Rule:** `10 requests / minute`, **per client IP**, **sliding 60s window**.
- **Setting:** `RATE_LIMIT_AI_QUERIES_PER_MINUTE` (default 10) in `config.py`.
- **Protected route:** `POST /api/v1/ai/query` *(the only guarded route)*.
- **Storage backend:** in-process `dict[str, deque]` (`_rate_buckets`); entries older than 60s evicted per call.
- **On breach:** `HTTP 429 — "Rate limit exceeded"`.
- **Scaling note:** not Redis-backed → counters are per-worker and reset on restart. Move to Redis for multi-worker horizontal scaling.

Rationale: `/ai/query` fans out to the Anthropic API + DB via a tool-use loop — the one expensive, externally-billed route.

---

## 5. Services

| Service | Computes | Called by | Source |
|---|---|---|---|
| `kpi_service` | OEE = Availability × Performance × Quality; MTBF/MTTR from failure events; per-asset + fleet roll-ups | assets, stats routers | `services/kpi_service.py` |
| `forecast_service` | Holt double-exponential smoothing (α, β); history + yhat/lo/hi; trend dir & magnitude | assets router | `services/forecast_service.py` |
| `telemetry_service` | time-bucketed aggregation + rolling stats over hypertable | telemetry, assets routers | `services/telemetry_service.py` |
| `ai_service` | Claude tool-use loop with 5 read-only DB tools (`get_asset_list`, `get_fleet_kpis`, `get_asset_kpis`, `get_recent_alerts`, `get_sensor_stats`); deterministic mock fallback when no API key | ai router (/query), alerts router (narratives) | `services/ai_service.py` |

---

## 6. Data pipeline (async + scheduled)

```
ingest / generator → TimescaleDB(hypertable) → feature_engineering → model_training(MLflow+MinIO) → serve(API → console)
```

1. **Ingest** — `POST /ingest/*` or the deterministic `ml/data_generator.py` writes readings to the `telemetry` hypertable.
2. **Store** — TimescaleDB (PG15) hypertable for time-range queries.
3. **Feature** — `POST /features/generate` → Celery `nexus.generate_features` → `ml/feature_engineering.py` (RMS, kurtosis, FFT peaks, entropy, skew, ZCR) → `feature_sets`.
4. **Train** — `POST /models/train` → Celery `nexus.train_model` → `ml/model_training.py` (RF / XGBoost-style / IsolationForest) → metrics to MLflow, artifacts to MinIO, row in `ml_models`.
5. **Serve** — KPIs, forecasts, alerts, AI narratives via the API into the console.

### Celery beat (`backend/celery_worker.py`)
| Task | Schedule | Effect |
|---|---|---|
| `nexus.compute_data_quality` | `crontab(*/5)` | data-quality snapshot per active sensor → `sensor_quality` |
| `nexus.evaluate_alert_rules` | `crontab(*/5)` | evaluate `AlertRule`s vs latest telemetry → create alerts |
| `nexus.generate_fleet_brief` | `crontab(0)` (hourly) | autonomous agent: runs the hardened tool-use loop unattended → `agent_briefs`; kill-switch + daily USD budget circuit-breaker |

Worker: concurrency 2, beat embedded (`--beat`), `PersistentScheduler`.

---

## 7. Data stores

| Store | Role | Tables / contents |
|---|---|---|
| **TimescaleDB** | source of truth | hypertable `telemetry`; `plants`, `assets`, `sensors`, `alerts`, `labels`, `feature_sets`, `ml_experiments`, `ml_models`, `users`, `sensor_quality`. Async `asyncpg`; sync `psycopg2` for jobs. |
| **Redis** | Celery broker + result backend | — (not an app cache) |
| **MinIO** | S3-compatible object store | model artifacts, feature exports |
| **MLflow** | experiment tracking + registry | params/metrics/artifacts (→ MinIO) |
| **Anthropic API** | Claude behind `ai_service` | optional — absence → mock mode |

---

## 8. Config (env)

`backend/app/core/config.py` + `docker-compose.yml`.

| Var | Meaning |
|---|---|
| `DATABASE_URL` | async TimescaleDB (asyncpg) |
| `SYNC_DATABASE_URL` | sync conn for migrations / ML jobs |
| `REDIS_URL` | Celery broker/backend |
| `MLFLOW_TRACKING_URI` | MLflow endpoint |
| `ANTHROPIC_API_KEY` | enables live Claude (optional; unset → mock) |
| `CLAUDE_MODEL` | model id |
| `JWT_SECRET` / `JWT_ALGORITHM` / `JWT_EXPIRE_MINUTES` | auth token signing |
| `RATE_LIMIT_AI_QUERIES_PER_MINUTE` | AI limiter (default 10) |
| `SEED_ON_STARTUP` | auto-seed DB on first boot |
| `CORS_ORIGINS` | allowed origins |

Ports (Docker): frontend `8001`, backend `8100`, MLflow `5001`, MinIO `9000/9001`, TimescaleDB `5432`, Redis `6379`.
