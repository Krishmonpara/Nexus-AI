<div align="center">

# NEXUS — Industrial Telemetry Intelligence Platform

**Live sensor streams → TimescaleDB → features → ML → real-time operator console.**
A production-grade data + MLOps pipeline for manufacturing & energy anomaly detection.

<p>
  <img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-009688?style=flat-square">
  <img alt="Next.js" src="https://img.shields.io/badge/UI-Next.js%2014-000000?style=flat-square">
  <img alt="TimescaleDB" src="https://img.shields.io/badge/DB-TimescaleDB-FDB515?style=flat-square">
  <img alt="Celery" src="https://img.shields.io/badge/Jobs-Celery%2BRedis-37814A?style=flat-square">
  <img alt="MLflow" src="https://img.shields.io/badge/MLOps-MLflow-0194E2?style=flat-square">
  <img alt="Claude" src="https://img.shields.io/badge/AI-Claude%20tool--use-D97757?style=flat-square">
  <img alt="Docker" src="https://img.shields.io/badge/Deploy-Docker%20Compose%20(7)-2496ED?style=flat-square">
</p>

<img src="docs/images/dashboard.png" alt="NEXUS operations dashboard" width="100%">

</div>

---

## What is this?

NEXUS turns raw industrial signal data into operational intelligence. Sensor streams from plant
assets flow into a **TimescaleDB hypertable**, pass through a **sliding-window feature pipeline**,
and feed an **ensemble of anomaly-detection and forecasting models**. Operators see live waveforms,
OEE/MTBF/MTTR KPIs, forecasts, and **AI-generated anomaly narratives** through a fast Next.js console
— plus a dense, keyboard-driven **Bloomberg-style terminal**.

The whole thing runs as a **7-service Docker stack**: `docker compose up` and you're live. A
**deterministic offline fallback** keeps every feature working for demos even with no live feed and
no API keys.

| | |
|---|---|
| 🖥️ **Console** | http://localhost:8001 |
| 📚 **API + Swagger** | http://localhost:8100/docs |
| 🧪 **MLflow** | http://localhost:5001 |
| 🗄️ **MinIO** | http://localhost:9001 |
| 🗺️ **Interactive architecture map** | [`docs/architecture.html`](docs/architecture.html) — open in any browser |
| 🤖 **Architecture spec (for agents)** | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |

---

## 🗺️ The plan isn't text — it's a graph

The architecture ships as **one self-contained HTML file you open in any browser**. Every layer is
drillable, every connection visible:

- **Click the API gateway** → see all 12 routers and what hits them.
- **Click the rate limiter** → see the routes it protects + the storage backend.
- **Click a cache** → see its keys and invalidation rules.
- **Click a router** → see its endpoints, schemas, and *which UI components consume them*.

> **HTML for the human who has to understand the plan. Markdown for the agent who has to execute it.**
> The same architecture lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) as a flat, executable spec.

<div align="center">
<a href="docs/architecture.html"><img src="docs/images/architecture.png" alt="Interactive architecture map — full system" width="100%"></a>
<sub><b>Open <a href="docs/architecture.html">docs/architecture.html</a></b> · drag to pan · scroll to zoom · click any node to drill in</sub>
</div>

<div align="center">
<img src="docs/images/architecture-ratelimit.png" alt="Rate limiter drill-in" width="100%">
<sub>Drill-in example — the <b>AI rate limiter</b>: its rule, the route it protects, and its storage backend.</sub>
</div>

---

## 📸 Screens

<table>
<tr>
<td width="50%"><img src="docs/images/terminal.png" alt="Bloomberg terminal view"><br><sub><b>Terminal</b> — dense, keyboard-driven market-style ops view</sub></td>
<td width="50%"><img src="docs/images/alerts.png" alt="Alerts"><br><sub><b>Alerts</b> — severity charts + AI anomaly narratives</sub></td>
</tr>
<tr>
<td><img src="docs/images/telemetry.png" alt="Telemetry explorer"><br><sub><b>Telemetry</b> — multi-channel viewer, stats, 12h forecast, live WS</sub></td>
<td><img src="docs/images/assets.png" alt="Assets"><br><sub><b>Assets</b> — health rings + sortable registry</sub></td>
</tr>
<tr>
<td><img src="docs/images/models.png" alt="Model hub"><br><sub><b>Models</b> — train, track metrics, one-click deploy</sub></td>
<td><img src="docs/images/ai-query.png" alt="AI query"><br><sub><b>AI Query</b> — Claude with tool-use over the live DB</sub></td>
</tr>
</table>

<details>
<summary>More screens — Hub · Features · Labeling</summary>
<table>
<tr>
<td width="33%"><img src="docs/images/hub.png" alt="Hub"><br><sub><b>Hub</b> — command center</sub></td>
<td width="33%"><img src="docs/images/features.png" alt="Features"><br><sub><b>Features</b> — sliding-window engineering</sub></td>
<td width="33%"><img src="docs/images/labeling.png" alt="Labeling"><br><sub><b>Labeling</b> — drag-to-annotate</sub></td>
</tr>
</table>
</details>

---

## ✨ Highlights

- 🛰️ **Live sensor ingestion** into a TimescaleDB time-series store, with a deterministic offline generator as fallback.
- 📐 **Sliding-window feature pipeline** — RMS, kurtosis, FFT spectral peaks, entropy, skewness, zero-crossing rate.
- 🤖 **Multi-model ensemble** (Random Forest, XGBoost-style, Isolation Forest, + Holt forecasting) tracked in **MLflow**.
- 🚀 **One-click model promotion** — registry-driven deploy instead of a manual multi-step process.
- 📊 **KPI engine** — OEE, MTBF, MTTR computed server-side from telemetry.
- 🧠 **AI anomaly narratives & NL query** — Claude tool-use agentic loop over the live DB, with graceful mock fallback.
- 🔔 **Alert rule engine + data-quality scoring** on a recurring Celery Beat schedule (every 5 min).
- 🧪 **Evaluated & hardened agent** — offline eval harness (groundedness, tool-selection, prompt-injection red-team), cost/latency accounting, and a keyless replay CI gate.
- 🛰️ **Autonomous background agent** — a scheduled "Fleet Intelligence Brief" that runs the tool-use loop unattended, with a kill-switch and a daily spend circuit-breaker.
- 🐳 **7-service Docker Compose** stack — one command to stand up anywhere.

---

## 🧪 Agent evaluation, hardening & autonomy

The NEXUS Intelligence agent is treated as a production system, not a demo: it's **evaluated,
hardened, and gated in CI**, and it also runs **autonomously in the background**.

**Offline eval + hardening harness** ([`nexus/backend/evals/`](nexus/backend/evals/)) — 24 golden
cases across happy-path / ambiguous / out-of-scope / **prompt-injection** categories, scored for
tool-selection and **groundedness** (does the answer only cite entities that appear in the tool
trace?). A **record/replay** design makes the suite keyless and deterministic, so it runs free in
[CI](.github/workflows/agent-eval.yml) on every push, gating on ≥90% pass rate and **zero**
injection/out-of-scope regressions.

| Config | Pass rate | Injection | Out-of-scope |
|---|---|---|---|
| Before hardening (Opus 4.8) | 54% | 0% | 0% |
| **After hardening (Opus 4.8)** | **100%** | **100%** | **100%** |
| After hardening (Haiku 4.5) | 96% | 100% | 100% |

Hardening closed every injection and out-of-scope hole while cutting cost/query ~24%. Fixes include
a groundedness post-check, an untrusted-data boundary in the system prompt, narrowed error handling
(real outages no longer masquerade as healthy answers), retries, and per-run token/cost/latency
accounting. See the [harness README](nexus/backend/evals/README.md) for the before/after report.

**Autonomous Fleet Intelligence agent** — `nexus.generate_fleet_brief` runs the hardened tool-use
loop on a Celery Beat schedule with **no human prompt**, writing a periodic fleet brief
(`GET /api/v1/ai/brief`, surfaced in the AI Query UI). Because it spends money unattended, it ships
the governance controls a real autonomous agent needs: a **kill-switch** (`AGENT_BRIEF_ENABLED`) and
a **daily USD budget circuit-breaker** that refuses to run once the ceiling is hit.

> Note: the committed eval numbers come from authored replay fixtures (the build environment had no
> API key or DB); `MODE=record` regenerates them from live Claude against a seeded database.

---

## 🚀 Quick start (setup guide)

**Prerequisites:** Docker + Docker Compose (Docker Desktop, OrbStack, or Colima — all work).

```bash
# 1. clone
git clone <your-repo-url> && cd Nexus-AI/nexus

# 2. (optional) add an Anthropic key for live AI; without it, AI falls back to mocks
#    create nexus/.env and set:  ANTHROPIC_API_KEY=sk-ant-...

# 3. build & launch the full stack
docker compose up --build
```

First boot **auto-seeds** the database (`SEED_ON_STARTUP=true`) with plants, assets, sensors,
telemetry, alerts, labels, and demo models. When containers are healthy:

| Open | URL | Demo login |
|---|---|---|
| **Console** | http://localhost:8001 | `admin@nexus.io` / `nexus123` |
| **API docs** | http://localhost:8100/docs | — |
| **MLflow** | http://localhost:5001 | — |
| **MinIO** | http://localhost:9001 | `nexus` / `nexus_dev_password` |

> The login page has **one-click demo buttons** (Admin / Engineer) — no typing required.

**Train a model from the CLI** (optional):

```bash
python nexus/ml/model_training.py --model random_forest   # | xgboost | isolation_forest
```

### Troubleshooting

- **Daemon not running?** Start Docker Desktop / OrbStack / Colima first, then re-run.
- **Ports busy?** The stack uses `8001` (console), `8100` (API), `5001`, `9000/9001`, `5432`, `6379`. Stop conflicting services or remap in `docker-compose.yml`.
- **Stale UI after a rebuild?** Hard-refresh the tab (`Cmd/Ctrl + Shift + R`) to flush the cached RSC payload.

---

## 🧭 Use cases

| Role | What NEXUS does for them |
|---|---|
| **Reliability / maintenance engineer** | Spot degrading assets early via health rings + anomaly alerts; read AI root-cause narratives with recommended actions; track MTBF/MTTR. |
| **Plant operations manager** | Monitor fleet OEE, availability, and open P1/P2 alerts across facilities; benchmark plants side-by-side. |
| **Data scientist / ML engineer** | Engineer features from raw signal, label anomaly windows, train & compare models in MLflow, promote the best with one click. |
| **Control-room operator** | Watch live waveforms + the dense Bloomberg terminal; get real-time P1 toast alerts. |
| **Analyst** | Ask plain-English questions ("which assets have the lowest health right now?") and get answers grounded in live DB tool-calls. |

---

## 🏗️ Architecture

> Interactive version: **[`docs/architecture.html`](docs/architecture.html)** · agent spec: **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)**

```
                ┌─────────────────────────────────────────────────────┐
                │                  Next.js 14 Console                  │
                │  Dashboard · Telemetry · Assets · Alerts · AI Query  │
                └───────────────────────────┬─────────────────────────┘
                                            │ REST + WebSocket
                ┌───────────────────────────▼─────────────────────────┐
                │            FastAPI gateway · 12 routers              │
                │  CORS · AI rate limiter · {data,meta,error} envelope │
                └───┬───────────────┬───────────────┬────────────┬─────┘
                    │               │               │            │
          ┌─────────▼──────┐  ┌─────▼──────┐  ┌─────▼─────┐ ┌────▼──────┐
          │  TimescaleDB   │  │   Redis    │  │   MinIO   │ │  MLflow   │
          │ (hypertables)  │  │ (broker)   │  │ (objects) │ │ (tracking)│
          └────────────────┘  └─────┬──────┘  └───────────┘ └───────────┘
                                    │
                          ┌─────────▼──────────┐
                          │  Celery + Beat     │  feature jobs · model training
                          │  every 5 min:      │  alert rule engine · quality scoring
                          └────────────────────┘
```

---

## 🔄 The data pipeline

1. **Ingest** — readings stream in via the `ingest` API + WebSocket; a deterministic `data_generator` synthesizes realistic signals (and labeled anomaly windows) when there's no live feed.
2. **Store** — raw telemetry lands in **TimescaleDB hypertables** for fast time-range queries.
3. **Feature** — a sliding-window pipeline (`ml/feature_engineering.py`) produces an analysis-ready feature matrix.
4. **Detect & forecast** — trained models score windows for anomalies and project short-horizon forecasts.
5. **Serve** — KPIs, forecasts, alerts, and AI narratives stream to the console in real time.

Background **Celery Beat** jobs run data-quality scoring and the alert rule engine every 5 minutes.

---

## 📐 Feature engineering

| Category    | Features |
|-------------|----------|
| Statistical | `mean`, `std`, `rms`, `peak_to_peak`, `kurtosis`, `skewness` |
| Temporal    | `zero_crossing_rate`, `entropy` |
| Spectral    | top-5 FFT peaks (`fft_peak1` … `fft_peak5`) |

---

## 🤖 ML & MLOps

- **Model zoo:** Random Forest, Gradient-Boosted / XGBoost-style, Isolation Forest (unsupervised), + Holt forecasting.
- **MLflow tracking:** every run logs params, metrics, and artifacts (artifacts → MinIO).
- **Automated evaluation & regression tracking** against prior releases on each run.
- **One-click promotion:** models go to "deployed" through the registry, not a manual deploy.

---

## 🧩 Caching & rate limiting

Two server caches + a client cache, and a single targeted rate limiter — all drillable in the [interactive map](docs/architecture.html).

| Concern | Where | Key / rule | Invalidation / backend |
|---|---|---|---|
| **Client cache** | React Query | keys like `["stats-overview"]`, `["assets"]` | `staleTime 10s` + `refetchInterval`; mutations invalidate |
| **Narrative cache** | `alerts.py` | key = `alert_id` | no TTL; cleared on process restart (in-process dict) |
| **Settings** | `config.py` | `@lru_cache` singleton | per-process |
| **AI rate limit** | `ai.py` | 10 req/min **per IP**, sliding 60s → `429` | in-process `dict[str, deque]`; guards **only** `POST /ai/query` |

---

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), React Query, Recharts, Tailwind CSS, Zustand |
| Backend | FastAPI, SQLAlchemy 2.0 (async), Pydantic v2 |
| Time-series | TimescaleDB (PostgreSQL 15) |
| Async / jobs | Celery + Celery Beat, Redis broker |
| ML / MLOps | scikit-learn, NumPy, SciPy, Pandas, MLflow |
| Object store | MinIO (S3-compatible) |
| AI | Anthropic Claude (tool-use agentic loop) |
| Infra | Docker Compose (7 services) |

---

## 📁 Project structure

```
Nexus-AI/
├── README.md                  ← you are here
├── docs/
│   ├── architecture.html      ← interactive, clickable architecture map
│   ├── ARCHITECTURE.md        ← flat architecture spec (agent-readable)
│   └── images/                ← console + graph screenshots
└── nexus/
    ├── backend/app/
    │   ├── api/v1/             # auth, plants, assets, telemetry, labels, features,
    │   │                       #   models, alerts, ai, stats, ingest, ws  (12 routers)
    │   ├── services/           # kpi · forecast · telemetry · ai
    │   ├── models/             # SQLAlchemy models
    │   ├── schemas/            # Pydantic schemas
    │   └── core/               # config, database, security, startup/seeding
    ├── ml/
    │   ├── data_generator.py       # deterministic offline signal/anomaly generator
    │   ├── feature_engineering.py  # sliding-window RMS/kurtosis/FFT/entropy pipeline
    │   └── model_training.py       # ensemble training + MLflow logging
    ├── frontend/app/           # hub, dashboard, telemetry, assets, alerts, ai-query,
    │                           #   models, features, labeling, plants, terminal …
    └── docker-compose.yml      # 7-service stack
```

---

## ⚙️ Configuration

Key env vars (see `nexus/docker-compose.yml`; full table in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#8-config-env)):

| Variable | Description |
|---|---|
| `DATABASE_URL` / `SYNC_DATABASE_URL` | async (asyncpg) + sync TimescaleDB connections |
| `REDIS_URL` | Celery broker / result backend |
| `MLFLOW_TRACKING_URI` | MLflow server endpoint |
| `ANTHROPIC_API_KEY` | enables live Claude narratives (optional → mock) |
| `JWT_SECRET` | auth token signing secret |
| `RATE_LIMIT_AI_QUERIES_PER_MINUTE` | AI limiter (default 10) |
| `SEED_ON_STARTUP` | auto-seed the database on first boot |

---

<div align="center"><sub>Built as a portfolio-grade demonstration of data engineering, MLOps, and full-stack product thinking.</sub></div>
