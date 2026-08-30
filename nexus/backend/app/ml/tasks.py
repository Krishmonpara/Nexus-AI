"""Celery tasks — feature extraction, model training, data quality, and alert engine.

Both ML tasks import from /ml (mounted via docker-compose volume) so the
standalone ML scripts stay single-source-of-truth.

Task flow
─────────
  generate_features_task(sensor_id, config)
    └─ feature_engineering.extract()          → feature DataFrame
    └─ updates feature_sets table in Postgres

  train_model_task(experiment_id, model_id, sensor_id, model_type, hyperparams)
    └─ feature_engineering.extract()          → feature DataFrame
    └─ model_training.train_from_df()         → metrics dict + MLflow run
    └─ _persist_results()                     → updates ml_experiments + ml_models

  compute_data_quality_task()   [beat — every 5 min]
    └─ for each active sensor: query telemetry last 30 min
    └─ compute completeness / freshness_seconds / noise_rate (z-score outlier rate)
    └─ upsert sensor_quality row

  evaluate_alert_rules_task()   [beat — every 5 min]
    └─ fetch active alert_rules
    └─ for each rule: get most-recent telemetry value for sensor
    └─ evaluate threshold condition (>, <, >=, <=, ==, !=)
    └─ insert Alert row if condition holds + no open alert exists for that rule
"""
from __future__ import annotations

import json
import logging
import os
import sys
from datetime import datetime, timedelta, timezone

from celery import shared_task
from sqlalchemy import create_engine, text

# /ml is bind-mounted into both the backend and celery_worker containers.
# PYTHONPATH=/ml is set in docker-compose so this insert is a belt-and-suspenders
# fallback for local dev runs.
if "/ml" not in sys.path:
    sys.path.insert(0, "/ml")

log = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

def _sync_engine():
    url = os.environ.get(
        "SYNC_DATABASE_URL",
        "postgresql://nexus:nexus_dev_password@timescaledb:5432/nexus",
    )
    return create_engine(url, pool_pre_ping=True)


def _persist_results(
    experiment_id: int,
    model_id: int,
    status: str,
    metrics: dict,
    artifact_path: str | None = None,
) -> None:
    """Write training outcome back to Postgres from the Celery worker process."""
    engine = _sync_engine()
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "UPDATE ml_experiments "
                    "SET status = :status, finished_at = :ts "
                    "WHERE id = :eid"
                ),
                {"status": status, "ts": datetime.now(timezone.utc), "eid": experiment_id},
            )
            if metrics:
                params: dict = {
                    "metrics": json.dumps(metrics),
                    "mid": model_id,
                }
                if artifact_path:
                    params["path"] = artifact_path
                    conn.execute(
                        text(
                            "UPDATE ml_models "
                            "SET metrics_json = :metrics::jsonb, "
                            "    artifact_path = :path "
                            "WHERE id = :mid"
                        ),
                        params,
                    )
                else:
                    conn.execute(
                        text(
                            "UPDATE ml_models "
                            "SET metrics_json = :metrics::jsonb "
                            "WHERE id = :mid"
                        ),
                        params,
                    )
    finally:
        engine.dispose()


def _upsert_feature_set(sensor_id: int, name: str, config: dict, n_windows: int, n_features: int) -> None:
    """Record / update the feature set metadata for a sensor."""
    engine = _sync_engine()
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO feature_sets (sensor_id, name, config_json, feature_count) "
                    "VALUES (:sid, :name, :cfg::jsonb, :fc) "
                    "ON CONFLICT DO NOTHING"
                ),
                {
                    "sid": sensor_id,
                    "name": name,
                    "cfg": json.dumps({**config, "n_windows": n_windows}),
                    "fc": n_features,
                },
            )
    finally:
        engine.dispose()


# ─────────────────────────────────────────────────────────────────────────────
# Tasks
# ─────────────────────────────────────────────────────────────────────────────

@shared_task(name="nexus.generate_features", bind=True, max_retries=2)
def generate_features_task(self, sensor_id: int, config: dict) -> dict:
    """Extract sliding-window features for a sensor and record metadata.

    Args:
        sensor_id: Sensor to process.
        config: Dict with optional keys window_size (default 60),
                step_size (default 30).

    Returns:
        Status dict with n_windows, n_features, feature_names.
    """
    try:
        from feature_engineering import extract  # type: ignore[import]
    except ImportError as exc:
        raise RuntimeError(
            "feature_engineering not importable — is /ml mounted and PYTHONPATH set?"
        ) from exc

    window_size: int = int(config.get("window_size", 60))
    step_size: int   = int(config.get("step_size", 30))

    log.info("[generate_features] sensor=%d window=%d step=%d", sensor_id, window_size, step_size)

    df = extract(sensor_id, window_size=window_size, step_size=step_size)

    if df.empty:
        log.warning("[generate_features] no data for sensor %d", sensor_id)
        return {"status": "no_data", "sensor_id": sensor_id, "n_windows": 0}

    feature_cols = [c for c in df.columns if c not in ("t_center", "label")]
    _upsert_feature_set(
        sensor_id=sensor_id,
        name=f"sensor_{sensor_id}_w{window_size}_s{step_size}",
        config=config,
        n_windows=len(df),
        n_features=len(feature_cols),
    )

    log.info("[generate_features] done — %d windows × %d features", len(df), len(feature_cols))
    return {
        "status": "complete",
        "sensor_id": sensor_id,
        "n_windows": len(df),
        "n_features": len(feature_cols),
        "feature_names": feature_cols,
    }


@shared_task(name="nexus.train_model", bind=True, max_retries=1)
def train_model_task(
    self,
    experiment_id: int,
    model_id: int,
    sensor_id: int,
    model_type: str,
    hyperparams: dict,
) -> dict:
    """Full training pipeline: extract features → train → log to MLflow → persist metrics.

    Args:
        experiment_id: MLExperiment row to update on completion.
        model_id:      MLModel row to update with real metrics.
        sensor_id:     Source telemetry sensor.
        model_type:    One of random_forest | xgboost | isolation_forest.
        hyperparams:   Dict passed through; recognises window_size, step_size,
                       val_split.

    Returns:
        Status dict with metrics on success.
    """
    try:
        from feature_engineering import extract          # type: ignore[import]
        from model_training import train_from_df          # type: ignore[import]
    except ImportError as exc:
        _persist_results(experiment_id, model_id, "failed", {})
        raise RuntimeError("/ml imports unavailable") from exc

    window_size: int   = int(hyperparams.get("window_size", 60))
    step_size: int     = int(hyperparams.get("step_size", 30))
    val_split: float   = float(hyperparams.get("val_split", 0.2))
    experiment_name    = f"nexus-exp-{experiment_id}-{model_type}"

    log.info(
        "[train_model] exp=%d model=%d sensor=%d type=%s",
        experiment_id, model_id, sensor_id, model_type,
    )

    # 1. Feature extraction ────────────────────────────────────────────────
    df = extract(sensor_id, window_size=window_size, step_size=step_size)
    if df.empty:
        log.error("[train_model] no telemetry data for sensor %d", sensor_id)
        _persist_results(experiment_id, model_id, "failed", {})
        return {"status": "error", "message": f"No telemetry data for sensor {sensor_id}"}

    feature_cols = [c for c in df.columns if c not in ("label", "t_center")]
    n_windows  = len(df)
    n_features = len(feature_cols)
    log.info("[train_model] extracted %d windows × %d features", n_windows, n_features)

    # 2. Train + MLflow logging ────────────────────────────────────────────
    try:
        metrics = train_from_df(
            df,
            model_type=model_type,
            val_split=val_split,
            experiment_name=experiment_name,
        )
    except Exception as exc:  # noqa: BLE001
        log.exception("[train_model] training failed: %s", exc)
        _persist_results(experiment_id, model_id, "failed", {})
        return {"status": "error", "message": str(exc)}

    # Attach feature names so the frontend can render a labelled importance chart
    if "feature_importances" in metrics and len(metrics["feature_importances"]) == n_features:
        metrics["feature_names"] = feature_cols

    # 3. Persist real metrics back to Postgres ─────────────────────────────
    artifact_path = f"/artifacts/exp_{experiment_id}/{model_type}_v1.pkl"
    _persist_results(experiment_id, model_id, "complete", metrics, artifact_path)

    log.info(
        "[train_model] complete — f1=%.3f auc=%s",
        metrics.get("f1", 0),
        metrics.get("roc_auc"),
    )

    return {
        "status": "complete",
        "experiment_id": experiment_id,
        "model_id": model_id,
        "n_windows": n_windows,
        "n_features": n_features,
        "metrics": {k: v for k, v in metrics.items() if k != "feature_importances"},
    }


# ─────────────────────────────────────────────────────────────────────────────
# Beat task: Data quality scoring
# ─────────────────────────────────────────────────────────────────────────────

@shared_task(name="nexus.compute_data_quality")
def compute_data_quality_task() -> dict:
    """Compute per-sensor data quality metrics and upsert into sensor_quality.

    Metrics
    ───────
    completeness     : fraction of expected 1-Hz samples present in last 30 min
    freshness_seconds: seconds since the most recent telemetry row for the sensor
    noise_rate       : fraction of samples whose z-score > 3 (outlier rate)
    overall_score    : weighted composite 0–100
                       0.40 × completeness + 0.35 × (1 - clamped_freshness) + 0.25 × (1 - noise_rate)

    Runs every 5 minutes via Celery beat.
    """
    import statistics

    WINDOW_SECONDS = 30 * 60         # 30-minute observation window
    EXPECTED_HZ    = 1.0             # expected 1-Hz sample rate
    EXPECTED_SAMPLES = WINDOW_SECONDS * EXPECTED_HZ

    engine = _sync_engine()
    processed = 0
    try:
        with engine.begin() as conn:
            sensors = conn.execute(
                text("SELECT id, sample_rate_hz FROM sensors WHERE is_active = true")
            ).fetchall()

            now_ts = datetime.now(timezone.utc)
            window_start = now_ts - timedelta(seconds=WINDOW_SECONDS)

            for sensor_id, sample_rate_hz in sensors:
                rate = float(sample_rate_hz or 1.0)
                expected = WINDOW_SECONDS * rate

                rows = conn.execute(
                    text(
                        "SELECT value, timestamp FROM telemetry "
                        "WHERE sensor_id = :sid AND timestamp >= :since "
                        "ORDER BY timestamp DESC"
                    ),
                    {"sid": sensor_id, "since": window_start},
                ).fetchall()

                sample_count = len(rows)

                # ── Completeness ──────────────────────────────────────────
                completeness = min(1.0, sample_count / expected) if expected > 0 else 0.0

                # ── Freshness ─────────────────────────────────────────────
                if rows:
                    latest_ts = rows[0][1]
                    # Make aware if naive
                    if latest_ts.tzinfo is None:
                        latest_ts = latest_ts.replace(tzinfo=timezone.utc)
                    freshness_seconds = (now_ts - latest_ts).total_seconds()
                else:
                    freshness_seconds = float(WINDOW_SECONDS)  # treat as stale

                # ── Noise rate (z-score outlier fraction) ─────────────────
                if sample_count >= 4:
                    values = [float(r[0]) for r in rows]
                    mean_v = statistics.mean(values)
                    std_v  = statistics.stdev(values) or 1e-9
                    outliers = sum(1 for v in values if abs((v - mean_v) / std_v) > 3)
                    noise_rate = outliers / sample_count
                else:
                    noise_rate = 0.0

                # ── Overall score (0–100) ─────────────────────────────────
                # Freshness factor: 1.0 when fresh, 0.0 when stale (>= window)
                freshness_factor = max(0.0, 1.0 - freshness_seconds / WINDOW_SECONDS)
                overall_score = (
                    0.40 * completeness
                    + 0.35 * freshness_factor
                    + 0.25 * (1.0 - noise_rate)
                ) * 100.0

                conn.execute(
                    text(
                        "INSERT INTO sensor_quality "
                        "  (sensor_id, completeness, freshness_seconds, noise_rate, overall_score, sample_count, computed_at) "
                        "VALUES "
                        "  (:sid, :comp, :fresh, :noise, :score, :cnt, :ts) "
                        "ON CONFLICT (sensor_id) DO UPDATE SET "
                        "  completeness      = EXCLUDED.completeness, "
                        "  freshness_seconds = EXCLUDED.freshness_seconds, "
                        "  noise_rate        = EXCLUDED.noise_rate, "
                        "  overall_score     = EXCLUDED.overall_score, "
                        "  sample_count      = EXCLUDED.sample_count, "
                        "  computed_at       = EXCLUDED.computed_at"
                    ),
                    {
                        "sid":   sensor_id,
                        "comp":  round(completeness, 4),
                        "fresh": round(freshness_seconds, 1),
                        "noise": round(noise_rate, 4),
                        "score": round(overall_score, 2),
                        "cnt":   sample_count,
                        "ts":    now_ts,
                    },
                )
                processed += 1

    finally:
        engine.dispose()

    log.info("[compute_data_quality] upserted %d sensor quality rows", processed)
    return {"status": "complete", "sensors_processed": processed}


# ─────────────────────────────────────────────────────────────────────────────
# Beat task: Alert rule engine
# ─────────────────────────────────────────────────────────────────────────────

_OPS = {
    ">":  lambda v, t: v > t,
    "<":  lambda v, t: v < t,
    ">=": lambda v, t: v >= t,
    "<=": lambda v, t: v <= t,
    "==": lambda v, t: v == t,
    "!=": lambda v, t: v != t,
}

@shared_task(name="nexus.evaluate_alert_rules")
def evaluate_alert_rules_task() -> dict:
    """Evaluate all active alert rules against the latest telemetry and create alerts.

    Deduplication: if an open alert already exists for (asset_id, sensor_id, severity)
    that was created within the last 30 minutes, no new alert is inserted.

    Runs every 5 minutes via Celery beat.
    """
    engine = _sync_engine()
    fired = 0
    try:
        with engine.begin() as conn:
            rules = conn.execute(
                text(
                    "SELECT ar.id, ar.sensor_id, ar.threshold_value, ar.comparison_op, "
                    "       ar.severity, ar.rule_type, s.asset_id "
                    "FROM alert_rules ar "
                    "JOIN sensors s ON ar.sensor_id = s.id "
                    "WHERE ar.is_active = true"
                )
            ).fetchall()

            now_ts = datetime.now(timezone.utc)
            dedup_window = now_ts - timedelta(minutes=30)

            for rule_id, sensor_id, threshold, op, severity, rule_type, asset_id in rules:
                # Get the most recent telemetry value for this sensor
                row = conn.execute(
                    text(
                        "SELECT value FROM telemetry "
                        "WHERE sensor_id = :sid "
                        "ORDER BY timestamp DESC LIMIT 1"
                    ),
                    {"sid": sensor_id},
                ).fetchone()

                if row is None:
                    continue  # no data yet

                current_value = float(row[0])
                evaluator = _OPS.get(op)
                if evaluator is None:
                    log.warning("[alert_rules] unknown op '%s' for rule %d", op, rule_id)
                    continue

                if not evaluator(current_value, float(threshold)):
                    continue  # condition not met

                # ── Deduplication: skip if open alert already fired recently ──
                existing = conn.execute(
                    text(
                        "SELECT id FROM alerts "
                        "WHERE asset_id = :aid AND sensor_id = :sid "
                        "  AND severity = :sev AND status = 'open' "
                        "  AND created_at >= :since "
                        "LIMIT 1"
                    ),
                    {"aid": asset_id, "sid": sensor_id, "sev": severity, "since": dedup_window},
                ).fetchone()

                if existing:
                    continue  # already have an open alert for this condition

                # ── Insert new alert ──────────────────────────────────────
                title   = f"[{severity}] Rule {rule_type} breach on sensor {sensor_id}"
                message = (
                    f"Sensor {sensor_id} value {current_value:.4g} {op} {threshold:.4g} "
                    f"(rule_id={rule_id})"
                )
                conn.execute(
                    text(
                        "INSERT INTO alerts (asset_id, sensor_id, severity, title, message, status, created_at) "
                        "VALUES (:aid, :sid, :sev, :title, :msg, 'open', :ts)"
                    ),
                    {
                        "aid":   asset_id,
                        "sid":   sensor_id,
                        "sev":   severity,
                        "title": title,
                        "msg":   message,
                        "ts":    now_ts,
                    },
                )
                fired += 1
                log.info(
                    "[alert_rules] fired %s alert — sensor=%d value=%.4g %s %.4g",
                    severity, sensor_id, current_value, op, threshold,
                )

    finally:
        engine.dispose()

    log.info("[evaluate_alert_rules] %d new alerts created", fired)
    return {"status": "complete", "alerts_fired": fired}


@shared_task(name="nexus.generate_fleet_brief")
def generate_fleet_brief_task() -> dict:
    """Autonomous Fleet Intelligence Brief — runs unattended via Celery beat.

    Drives the hardened tool-use agent (no human prompt) to survey the fleet and
    write a periodic brief. Governed by a kill-switch and a daily spend
    circuit-breaker (see app/services/agent_jobs.py). The agent is async; run it on
    a fresh event loop with a throwaway engine so it is safe in the sync worker.
    """
    import asyncio

    from app.services.agent_jobs import run_fleet_brief

    result = asyncio.run(run_fleet_brief())
    log.info("[generate_fleet_brief] %s", result)
    return result
