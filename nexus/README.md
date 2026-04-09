# NEXUS — Industrial Telemetry Intelligence Platform

A production-grade, full-stack web application for industrial sensor telemetry ingestion, labeling, and machine-learning-driven anomaly detection. Built for manufacturing and energy sectors, featuring real-time dashboards, time-series annotation, feature engineering, model training/deployment, and a natural-language AI analyst powered by Claude.

> **Design philosophy:** Dense information, zero clutter. Dark-mode first. Palantir Gotham × Linear aesthetic. Every pixel earns its place.

---

## Feature Highlights

- **Operations Dashboard** — 6 KPI metric cards, animated live signal waveform, SVG plant floor map with pulsing asset nodes, health ring gauges, recent alerts feed.
- **Telemetry Explorer** — Hierarchical sensor tree (plant → asset → sensor), multi-channel overlay (up to 5), zoomable time-series with Recharts brush, time-range presets, rolling statistics, CSV export.
- **Labeling Studio** — SVG-based annotation canvas with click-drag window selection, keyboard shortcuts (`[` / `]`), event type + severity + notes per label, AI pre-label suggestions, JSON/CSV export.
- **Feature Engineering** — Configurable sliding-window feature extraction (mean, std, RMS, peak-to-peak, kurtosis, skewness, FFT top-5, zero-crossing rate, entropy), feature matrix preview, variance-based feature importance chart.
- **Model Hub** — Train Random Forest / XGBoost / Isolation Forest / LSTM / Prophet, real-time training log, metrics dashboard (accuracy, F1, precision, recall, ROC AUC), confusion matrix heatmap, ROC/loss curves, one-click deployment.
- **Alerts Center** — Filterable alert feed with severity/status/plant filters, by-day bar chart, severity pie chart, detail drawer with resolution workflow.
- **AI Query Interface** — Chat UI with suggested queries, natural-language Q&A about assets / alerts / telemetry, powered by Claude Opus 4.6 (with deterministic mock fallback when no API key is set), rate-limited to 10 req/min per client.
- **Authentication** — JWT-based auth with demo accounts, protected routes, persisted session.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         BROWSER (localhost:3000)                     │
│           Next.js 14 (App Router) · TypeScript · Tailwind            │
│       Recharts · D3 · Zustand · React Query · react-grid-layout      │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ HTTP / WebSocket
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    FastAPI BACKEND (localhost:8000)                  │
│   Async SQLAlchemy · Pydantic · JWT Auth · WebSocket · CORS          │
│                                                                      │
│   /api/v1/{auth, plants, assets, ingest, telemetry, labels,          │
│             features, models, alerts, ai}                            │
│   /ws/telemetry/{sensor_id}                                          │
└─────────┬────────────┬───────────────────┬──────────────────────────┘
          │            │                   │
          ▼            ▼                   ▼
   ┌─────────────┐ ┌──────────┐    ┌────────────────┐
   │ TimescaleDB │ │  Redis   │    │  Celery Worker │
   │ (PG+hyper)  │ │ (broker) │───▶│  (async jobs)  │
   │  :5432      │ │  :6379   │    │                │
   └─────────────┘ └──────────┘    └────────────────┘
          │
          ▼
   ┌─────────────┐   ┌──────────┐   ┌──────────────┐
   │    MinIO    │   │  MLflow  │   │  Claude API  │
   │  (artifact  │   │ tracking │   │ (optional —  │
   │    store)   │   │  :5001   │   │ mock fallback│
   │  :9000      │   │          │   │  otherwise)  │
   └─────────────┘   └──────────┘   └──────────────┘
```

### Tech Stack

| Layer        | Stack                                                          |
| ------------ | -------------------------------------------------------------- |
| Frontend     | Next.js 14 (App Router), TypeScript strict, Tailwind CSS       |
| Charts/Viz   | Recharts, D3, custom SVG (plant map, annotation canvas)        |
| State        | Zustand (auth), React Query (server state)                     |
| Backend      | FastAPI, async SQLAlchemy 2.0, Pydantic v2                     |
| Async jobs   | Celery + Redis                                                 |
| Time-series  | TimescaleDB hypertable (PostgreSQL 15)                         |
| ML           | scikit-learn, scipy, numpy, MLflow                             |
| AI           | Anthropic Claude API (`claude-opus-4-6`)                       |
| Infra        | Docker Compose (timescaledb, redis, minio, mlflow, backend, celery, frontend) |

---

## Project Structure

```
nexus/
├── frontend/                    # Next.js app (port 3000)
│   ├── app/
│   │   ├── (auth)/login/        # Auth routes (no sidebar)
│   │   ├── dashboard/           # KPIs + live waveform + plant map
│   │   ├── assets/              # Equipment registry
│   │   ├── telemetry/           # Multi-channel signal explorer
│   │   ├── labeling/            # Annotation studio
│   │   ├── features/            # Feature engineering console
│   │   ├── models/              # Model training + deployment
│   │   ├── alerts/              # Alert feed + rules
│   │   └── ai-query/            # Chat with NEXUS Intelligence
│   ├── components/
│   │   ├── charts/              # LiveWaveform, HealthRing, TimeSeriesChart
│   │   ├── dashboard/           # KpiCard, PlantMap
│   │   ├── labeling/            # AnnotationCanvas (SVG)
│   │   ├── layout/              # Sidebar, TopBar (ticker), AppShell
│   │   └── ui/                  # Panel, Badge, DataTable, Skeleton
│   └── lib/
│       ├── api/client.ts        # Typed API surface
│       ├── stores/auth.ts       # Zustand auth store
│       └── hooks/               # React Query provider
│
├── backend/                     # FastAPI app (port 8000)
│   ├── app/
│   │   ├── api/v1/              # auth, plants, assets, ingest, telemetry,
│   │   │                        # labels, features, ml_models, alerts, ai, ws
│   │   ├── models/              # SQLAlchemy ORM (users, plants, assets,
│   │   │                        #  sensors, telemetry, labels, features,
│   │   │                        #  ml_experiments, ml_models, alerts, rules)
│   │   ├── schemas/             # Pydantic request/response
│   │   ├── services/            # telemetry_service, ai_service
│   │   ├── ml/                  # Celery tasks
│   │   └── core/                # config, database, security, startup+seed
│   ├── celery_worker.py
│   ├── main.py                  # FastAPI entrypoint
│   └── requirements.txt
│
├── ml/                          # Standalone ML scripts
│   ├── data_generator.py        # Synthetic sensor generator → TimescaleDB
│   ├── feature_engineering.py   # Sliding-window feature extraction
│   └── model_training.py        # Training + MLflow tracking
│
├── docker-compose.yml
└── README.md
```

---

## Quickstart

### Prerequisites

- Docker Desktop (or Docker + Docker Compose plugin)
- Git
- (Optional) Anthropic API key for live AI query — otherwise a deterministic mock is used

### 1. Clone and enter

```bash
git clone https://github.com/Krishmonpara/Claude-cursor.git
cd Claude-cursor/nexus
```

### 2. Configure environment (optional)

```bash
cp .env.example .env
# Edit .env and add ANTHROPIC_API_KEY if you want live AI responses
```

### 3. Launch everything

```bash
docker compose up --build
```

This boots: TimescaleDB, Redis, MinIO, MLflow, FastAPI backend, Celery worker, and the Next.js frontend. On first boot the backend runs migrations, enables the TimescaleDB extension, and seeds 2 plants × 8 assets × 3–5 sensors each with 6 hours of 10-second-resolution telemetry, 50 pre-made labels, 2 deployed anomaly models, and 20 alerts.

### 4. Open

- **NEXUS UI**: http://localhost:3000 — login with `admin@nexus.io` / `nexus123`
- **API docs**: http://localhost:8000/docs
- **MLflow**: http://localhost:5001
- **MinIO console**: http://localhost:9001 (`nexus` / `nexus_dev_password`)

### 5. Demo accounts

| Email                  | Password  | Role     |
| ---------------------- | --------- | -------- |
| `admin@nexus.io`       | `nexus123`| admin    |
| `engineer@nexus.io`    | `nexus123`| engineer |

---

## Generating More Data

The startup seed inserts a compact 6-hour telemetry window to keep boot fast. For the full 30-day, 1-second-resolution dataset:

```bash
docker compose exec backend python /ml/data_generator.py --days 30 --rate 1
```

Run feature extraction on a specific sensor:

```bash
docker compose exec backend python /ml/feature_engineering.py --sensor-id 1 --window 60 --step 30 --out /tmp/features.csv
```

Train a model and log to MLflow:

```bash
docker compose exec backend python /ml/model_training.py --features /tmp/features.csv --model random_forest
```

---

## API Reference

All endpoints return a consistent envelope:

```json
{ "data": <T> | null, "meta": { ... } | null, "error": { "code": "...", "message": "..." } | null }
```

### Authentication

| Method | Path                    | Description                |
| ------ | ----------------------- | -------------------------- |
| POST   | `/api/v1/auth/login`    | Email/password → JWT pair  |
| POST   | `/api/v1/auth/signup`   | Register new user          |

### Plants & Assets

| Method | Path                              | Description               |
| ------ | --------------------------------- | ------------------------- |
| GET    | `/api/v1/plants`                  | List plants               |
| POST   | `/api/v1/plants`                  | Create plant              |
| GET    | `/api/v1/plants/{id}/assets`      | Plant's assets            |
| GET    | `/api/v1/assets?plant_id=&status=`| Filtered asset list       |
| GET    | `/api/v1/assets/{id}`             | Asset + sensor/alert count|
| GET    | `/api/v1/assets/{id}/sensors`     | Sensors on asset          |

### Telemetry

| Method | Path                                                         | Description              |
| ------ | ------------------------------------------------------------ | ------------------------ |
| POST   | `/api/v1/ingest/stream`                                      | Single point push        |
| POST   | `/api/v1/ingest/batch`                                       | Bulk insertion           |
| GET    | `/api/v1/telemetry/{sensor_id}?from=&to=&agg=1m`             | Time-series query        |
| GET    | `/api/v1/telemetry/{sensor_id}/stats?from=&to=`              | Rolling stats            |
| WS     | `/ws/telemetry/{sensor_id}`                                  | Live stream (1 Hz)       |

### Labels, Features, Models, Alerts, AI

See source — all endpoints listed in the original spec are implemented and documented at `/docs` (OpenAPI/Swagger).

---

## Database Schema

TimescaleDB schema with a hypertable on `telemetry`:

- `plants` — facility registry
- `assets` — equipment with health score, status, x/y position for plant map
- `sensors` — channels per asset with signal type, unit, sample rate
- `telemetry` — **hypertable** keyed on (sensor_id, timestamp), partitioned by time
- `label_sessions` / `labels` — annotation workflow with version tracking
- `feature_sets` — feature engineering configurations + output metadata
- `ml_experiments` / `ml_models` — model registry with metrics JSON + artifact paths
- `alerts` / `alert_rules` — alert feed + threshold-based rule definitions
- `users` — JWT auth identities

---

## AI Query Interface

The `/ai-query` page sends user questions to `/api/v1/ai/query`. The backend:

1. **Builds structured context** from the database: plants, assets (with health scores), sensor count, avg plant health, and the last 7 days of alerts.
2. **Sends to Claude** with a strict system prompt (`"You are NEXUS Intelligence..."`) that forbids hallucination and requires asset/sensor IDs to be cited.
3. **Falls back to a deterministic mock** if no `ANTHROPIC_API_KEY` is configured — the mock still pulls real stats from the DB and produces plausible markdown output, so the UI demo works fully offline.
4. **Rate limits** to 10 requests per minute per client IP.

---

## Quality Standards

- **TypeScript strict mode**, zero `any` in application code.
- **Consistent API envelope** `{ data, meta, error }` across all endpoints.
- **Async everywhere** in the backend (async SQLAlchemy, asyncpg driver).
- **Loading skeletons** on every React Query fetch.
- **Toast notifications** (`sonner`) for all mutations.
- **Dark mode first** — light mode is intentionally not implemented.
- **Offline-capable** — no external API calls required for the full demo; Claude API is optional.

---

## Useful Commands

```bash
# Rebuild a single service
docker compose up --build backend

# Tail logs
docker compose logs -f backend celery_worker

# Drop into the backend container
docker compose exec backend bash

# Reset all data (nuke volumes)
docker compose down -v

# Run the synthetic data generator against a live DB
docker compose exec backend python /ml/data_generator.py --days 7
```

---

## Screenshots

*(Add screenshots of the Dashboard, Telemetry Explorer, Labeling Studio, Model Hub, and AI Query page here after first boot.)*

---

## License

Built as a portfolio demonstration project. All rights reserved by the author.
