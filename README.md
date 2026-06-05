# NEXUS — Industrial Telemetry Intelligence Platform

> A production-grade data pipeline and ML platform for **manufacturing & energy anomaly detection** — ingesting live sensor streams into a TimescaleDB time-series store, extracting analysis-ready features, and serving forecasts, KPIs, and AI-driven anomaly narratives through a real-time operator console.

<p align="left">
  <img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-009688">
  <img alt="Next.js" src="https://img.shields.io/badge/UI-Next.js%2014-000000">
  <img alt="TimescaleDB" src="https://img.shields.io/badge/DB-TimescaleDB-FDB515">
  <img alt="MLflow" src="https://img.shields.io/badge/MLOps-MLflow-0194E2">
  <img alt="Docker" src="https://img.shields.io/badge/Deploy-Docker%20Compose-2496ED">
</p>

---

## Table of Contents

- [Overview](#overview)
- [Highlights](#highlights)
- [Architecture](#architecture)
- [The Data Pipeline](#the-data-pipeline)
- [Feature Engineering](#feature-engineering)
- [ML & MLOps](#ml--mlops)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Service Map](#service-map)
- [Project Structure](#project-structure)
- [Key Capabilities](#key-capabilities)
- [Configuration](#configuration)

---

## Overview

NEXUS turns raw industrial signal data into operational intelligence. Sensor
streams from plant assets flow into a TimescaleDB hypertable, pass through a
sliding-window feature pipeline, and feed an ensemble of anomaly-detection and
forecasting models. Operators see live waveforms, OEE/MTBF/MTTR KPIs, forecasts,
and auto-generated anomaly narratives through a fast Next.js console.

The entire system is containerized into a **7-service Docker stack** so it can be
stood up in any client environment with a single command — environment setup
goes from hours to one `docker compose up`.

A **deterministic offline fallback** keeps the platform fully functional for
demos and production resilience even when live ingestion or external API keys are
unavailable.

---

## Highlights

- 🛰️ **Live sensor ingestion** into a TimescaleDB time-series store, with a deterministic offline data generator as a fallback.
- 📐 **Sliding-window feature pipeline** computing RMS, kurtosis, FFT spectral peaks, entropy, skewness, zero-crossing rate, and more — turning raw signals into analysis-ready model inputs.
- 🤖 **Multi-model ensemble** (Random Forest, Gradient-Boosted / XGBoost-style, Isolation Forest, plus LSTM/Prophet-style forecasting) orchestrated through **MLflow** with automated evaluation and performance-regression tracking on every release.
- 🚀 **One-click model promotion** replacing a multi-step manual deployment process.
- 📊 **KPI engine** — OEE, MTBF, MTTR computed server-side from telemetry.
- 🔮 **Forecasting** via Holt's double exponential smoothing.
- 🧠 **AI anomaly narratives** — Claude tool-use agentic loop over the live database, with a graceful mock fallback when no API key is present.
- 🐳 **7-service Docker Compose** stack — deployable across client environments in a single command.

---

## Architecture

```
                ┌─────────────────────────────────────────────────────┐
                │                  Next.js 14 Console                  │
                │  Dashboard · Telemetry · Assets · Alerts · AI Query  │
                └───────────────────────────┬─────────────────────────┘
                                            │ REST + WebSocket
                ┌───────────────────────────▼─────────────────────────┐
                │                   FastAPI Backend                    │
                │  ingest · telemetry · features · ml_models · ai · ws │
                └───┬───────────────┬───────────────┬────────────┬─────┘
                    │               │               │            │
          ┌─────────▼──────┐  ┌─────▼──────┐  ┌─────▼─────┐ ┌────▼─────┐
          │  TimescaleDB   │  │   Redis    │  │   MinIO   │ │  MLflow  │
          │ (hypertables)  │  │ (broker)   │  │ (objects) │ │ (tracking)│
          └────────────────┘  └─────┬──────┘  └───────────┘ └──────────┘
                                    │
                          ┌─────────▼──────────┐
                          │  Celery + Beat     │
                          │ feature jobs ·     │
                          │ alert rule engine ·│
                          │ quality scoring    │
                          └────────────────────┘
```

---

## The Data Pipeline

1. **Ingest** — Live sensor readings stream into TimescaleDB via the `ingest` API
   and WebSocket channels. A deterministic `data_generator` synthesizes realistic
   signals (and labeled anomaly windows) when no live feed is present.
2. **Store** — Raw telemetry lands in TimescaleDB hypertables for efficient
   time-range queries and continuous aggregation.
3. **Feature** — A sliding-window pipeline (`ml/feature_engineering.py`) loads raw
   telemetry and produces a Pandas feature matrix ready for scikit-learn / PyTorch.
4. **Detect & Forecast** — Trained models score windows for anomalies and project
   short-horizon forecasts.
5. **Serve** — KPIs, forecasts, alerts, and AI narratives are exposed through the
   API and rendered in real time in the operator console.

Background Celery beat jobs run the feature pipeline, the alert rule engine, and
data-quality scoring on a recurring schedule.

---

## Feature Engineering

Each sliding window of raw signal is reduced to a vector of statistical and
spectral features:

| Category    | Features |
|-------------|----------|
| Statistical | `mean`, `std`, `rms`, `peak_to_peak`, `kurtosis`, `skewness` |
| Temporal    | `zero_crossing_rate`, `entropy` |
| Spectral    | top-5 FFT peaks (`fft_peak1` … `fft_peak5`) |

This converts noisy raw signal into compact, analysis-ready inputs for the model
ensemble.

---

## ML & MLOps

- **Model zoo:** Random Forest, Gradient-Boosted / XGBoost-style classifiers,
  Isolation Forest for unsupervised anomaly detection, plus LSTM/Prophet-style
  forecasting — orchestrated as an ensemble.
- **MLflow tracking:** every training run logs params, metrics, and artifacts.
- **Automated evaluation & regression tracking:** model performance is evaluated
  and compared against prior releases on each run.
- **One-click promotion:** models move to "production" through the registry
  instead of a manual multi-step deploy.

Train a model directly:

```bash
python nexus/ml/model_training.py --model random_forest    # | xgboost | isolation_forest
```

---

## Tech Stack

| Layer        | Technology |
|--------------|------------|
| Frontend     | Next.js 14 (App Router), React Query, Recharts, Tailwind CSS |
| Backend      | FastAPI, SQLAlchemy 2.0 (async), Pydantic |
| Time-series  | TimescaleDB (PostgreSQL 15) |
| Async / Jobs | Celery + Celery Beat, Redis broker |
| ML / MLOps   | scikit-learn, NumPy, SciPy, Pandas, MLflow |
| Object store | MinIO (S3-compatible) |
| AI           | Anthropic Claude (tool-use agentic loop) |
| Infra        | Docker Compose (7 services) |

---

## Quick Start

**Prerequisites:** Docker & Docker Compose.

```bash
# 1. (optional) add your Anthropic key for live AI narratives
cp nexus/.env.example nexus/.env   # set ANTHROPIC_API_KEY

# 2. build & launch the full stack
cd nexus
docker compose up --build
```

The first run **auto-seeds** the database (`SEED_ON_STARTUP=true`). Once the
containers are healthy, open the console and start exploring.

> Without an `ANTHROPIC_API_KEY`, the AI features fall back to deterministic mock
> narratives, so the platform remains fully demo-able.

---

## Service Map

| Service      | URL                          | Purpose |
|--------------|------------------------------|---------|
| Frontend     | http://localhost:8001        | Operator console |
| Backend API  | http://localhost:8100/docs   | FastAPI + Swagger |
| MLflow       | http://localhost:5001        | Experiment tracking |
| MinIO        | http://localhost:9001        | Object storage console |
| TimescaleDB  | localhost:5432               | Time-series database |
| Redis        | localhost:6379               | Celery broker |

---

## Project Structure

```
nexus/
├── backend/
│   └── app/
│       ├── api/v1/        # ingest, telemetry, features, ml_models, ai, alerts, ws …
│       ├── services/      # kpi_service, forecast_service, ai_service, telemetry_service
│       ├── models/        # SQLAlchemy models (telemetry, asset, plant, alert, sensor …)
│       ├── schemas/       # Pydantic schemas
│       └── core/          # config, startup, seeding
├── ml/
│   ├── data_generator.py      # deterministic offline signal/anomaly generator
│   ├── feature_engineering.py # sliding-window RMS/kurtosis/FFT/entropy pipeline
│   └── model_training.py      # ensemble training + MLflow logging
├── frontend/
│   └── app/               # dashboard, telemetry, assets, alerts, ai-query, models …
└── docker-compose.yml     # 7-service stack
```

---

## Key Capabilities

- **OEE / MTBF / MTTR** KPI computation (`services/kpi_service.py`).
- **Forecasting** via Holt's double exponential smoothing (`services/forecast_service.py`).
- **AI query agent** — Claude tool-use loop with database tools (`services/ai_service.py`).
- **Alert rule engine** + data-quality scoring on a recurring Celery schedule.
- **Anomaly narrative generation** with a deterministic mock fallback.
- **Live waveform & time-series visualizations** in the console.

---

## Configuration

Key environment variables (see `nexus/docker-compose.yml` and `nexus/.env.example`):

| Variable              | Description |
|-----------------------|-------------|
| `DATABASE_URL`        | Async TimescaleDB connection (asyncpg) |
| `SYNC_DATABASE_URL`   | Sync connection for migrations / ML jobs |
| `REDIS_URL`           | Celery broker / result backend |
| `MLFLOW_TRACKING_URI` | MLflow server endpoint |
| `ANTHROPIC_API_KEY`   | Enables live Claude AI narratives (optional) |
| `JWT_SECRET`          | Auth token signing secret |
| `SEED_ON_STARTUP`     | Auto-seed the database on first boot |

---

<p align="center"><sub>Built as a portfolio-grade demonstration of data engineering, MLOps, and full-stack product thinking.</sub></p>
```