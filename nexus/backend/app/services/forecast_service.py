"""Health-score trend forecasting using Holt's linear exponential smoothing.

Algorithm
─────────
Holt's double exponential smoothing (also called Holt's linear trend method)
models both level and trend components using two smoothing parameters (α, β).
It is well-suited for short industrial telemetry windows with clear trend
behaviour. No new dependencies — implemented in pure NumPy.

Formulas
────────
  L_t = α × y_t + (1 - α) × (L_{t-1} + B_{t-1})
  B_t = β × (L_t - L_{t-1}) + (1 - β) × B_{t-1}

  Forecast at step h: ŷ_{t+h} = L_t + h × B_t

  Confidence interval (approximate, scaled by residual std):
    ŷ ± z × σ_ε × √h      where z = 1.96 for 95 %

References
──────────
  Hyndman & Athanasopoulos, "Forecasting: Principles and Practice", 3rd ed., §7.1
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import TypedDict

import numpy as np
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


# ─────────────────────────────────────────────────────────────────────────────
# Return types
# ─────────────────────────────────────────────────────────────────────────────

class ForecastPoint(TypedDict):
    t: str          # ISO-8601 timestamp
    yhat: float     # point forecast
    yhat_lo: float  # lower bound  (95 %)
    yhat_hi: float  # upper bound  (95 %)


class ForecastResult(TypedDict):
    sensor_id: int
    method: str
    alpha: float
    beta: float
    horizon_hours: int
    history: list[dict]      # {t, v} — downsampled input series
    forecast: list[ForecastPoint]
    trend_direction: str     # "up" | "down" | "flat"
    trend_magnitude: float   # absolute slope per hour


# ─────────────────────────────────────────────────────────────────────────────
# Holt's double exponential smoothing
# ─────────────────────────────────────────────────────────────────────────────

def _holts(
    values: np.ndarray,
    alpha: float = 0.3,
    beta: float = 0.1,
) -> tuple[np.ndarray, np.ndarray, float, float]:
    """Fit Holt's linear model and return smoothed series + residuals.

    Returns:
        smoothed   : fitted values for observed points (length n)
        level      : final level L_n
        trend      : final trend B_n
        sigma      : residual std-dev for interval estimation
    """
    n = len(values)
    if n < 2:
        v0 = float(values[0]) if n == 1 else 0.0
        return np.array([v0]), v0, 0.0, 0.0

    # Initialise: L_1 = y_1, B_1 = y_2 - y_1
    L = float(values[0])
    B = float(values[1]) - float(values[0])

    smoothed = np.empty(n)
    smoothed[0] = L

    for i in range(1, n):
        y = float(values[i])
        L_prev, B_prev = L, B
        L = alpha * y + (1 - alpha) * (L_prev + B_prev)
        B = beta * (L - L_prev) + (1 - beta) * B_prev
        smoothed[i] = L + B

    residuals = values - smoothed
    sigma = float(np.std(residuals, ddof=1)) if n > 1 else 0.0
    return smoothed, L, B, sigma


def _forecast_forward(
    L: float,
    B: float,
    sigma: float,
    n_steps: int,
    z: float = 1.96,
) -> list[tuple[float, float, float]]:
    """Return (yhat, yhat_lo, yhat_hi) for n_steps ahead."""
    results = []
    for h in range(1, n_steps + 1):
        yhat = L + h * B
        margin = z * sigma * math.sqrt(h)
        results.append((yhat, yhat - margin, yhat + margin))
    return results


# ─────────────────────────────────────────────────────────────────────────────
# Main entry point
# ─────────────────────────────────────────────────────────────────────────────

HISTORY_HOURS   = 24   # how much history to feed into the model
HISTORY_AGG_MIN = 15   # aggregate to 15-min buckets → 96 points per day

async def forecast_sensor(
    sensor_id: int,
    db: AsyncSession,
    horizon_hours: int = 12,
    alpha: float = 0.3,
    beta: float = 0.1,
) -> ForecastResult | None:
    """Compute a Holt's-smoothing forecast for a sensor's telemetry.

    Args:
        sensor_id:     Sensor to forecast.
        db:            Async DB session.
        horizon_hours: Number of hours to forecast ahead (default 12).
        alpha:         Level smoothing factor (0 < α < 1).
        beta:          Trend smoothing factor (0 < β < 1).

    Returns:
        ForecastResult dict or None if there is insufficient data.
    """
    now = datetime.now(timezone.utc)
    history_start = now - timedelta(hours=HISTORY_HOURS)

    # Pull time-bucketed averages.
    # Try TimescaleDB's time_bucket() first; fall back to standard DATE_TRUNC
    # so the service works on plain PostgreSQL too.
    bucket_seconds = HISTORY_AGG_MIN * 60
    try:
        rows = (
            await db.execute(
                text(
                    "SELECT "
                    "  time_bucket(:bucket, timestamp) AS bucket, "
                    "  AVG(value) AS avg_val "
                    "FROM telemetry "
                    "WHERE sensor_id = :sid "
                    "  AND timestamp >= :since "
                    "GROUP BY bucket "
                    "ORDER BY bucket"
                ),
                {
                    "bucket": f"{HISTORY_AGG_MIN} minutes",
                    "sid":    sensor_id,
                    "since":  history_start,
                },
            )
        ).fetchall()
    except Exception:
        # Fallback: epoch-floor bucketing works on any PostgreSQL version
        rows = (
            await db.execute(
                text(
                    "SELECT "
                    "  to_timestamp(FLOOR(EXTRACT(EPOCH FROM timestamp) / :bucket_s) * :bucket_s) AS bucket, "
                    "  AVG(value) AS avg_val "
                    "FROM telemetry "
                    "WHERE sensor_id = :sid "
                    "  AND timestamp >= :since "
                    "GROUP BY bucket "
                    "ORDER BY bucket"
                ),
                {
                    "bucket_s": bucket_seconds,
                    "sid":      sensor_id,
                    "since":    history_start,
                },
            )
        ).fetchall()

    if len(rows) < 4:
        return None  # too few points

    timestamps = [r[0] for r in rows]
    values     = np.array([float(r[1]) for r in rows], dtype=float)

    # Fit Holt's model
    smoothed, L, B, sigma = _holts(values, alpha=alpha, beta=beta)

    # Generate forecast
    step_minutes = HISTORY_AGG_MIN
    n_steps = int(math.ceil(horizon_hours * 60 / step_minutes))
    forward = _forecast_forward(L, B, sigma, n_steps)

    # Build output
    last_ts = timestamps[-1]
    if hasattr(last_ts, "tzinfo") and last_ts.tzinfo is None:
        last_ts = last_ts.replace(tzinfo=timezone.utc)

    forecast_points: list[ForecastPoint] = []
    for h, (yhat, lo, hi) in enumerate(forward, start=1):
        ft = last_ts + timedelta(minutes=h * step_minutes)
        forecast_points.append(
            ForecastPoint(
                t=ft.isoformat(),
                yhat=round(yhat, 4),
                yhat_lo=round(lo, 4),
                yhat_hi=round(hi, 4),
            )
        )

    # Trend summary
    slope_per_hour = B * (60 / step_minutes)
    if abs(slope_per_hour) < 0.01:
        trend_dir = "flat"
    else:
        trend_dir = "up" if slope_per_hour > 0 else "down"

    history_out = [
        {"t": ts.isoformat() if hasattr(ts, "isoformat") else str(ts), "v": round(float(v), 4)}
        for ts, v in zip(timestamps, values)
    ]

    return ForecastResult(
        sensor_id        = sensor_id,
        method           = "holts_double_exponential",
        alpha            = alpha,
        beta             = beta,
        horizon_hours    = horizon_hours,
        history          = history_out,
        forecast         = forecast_points,
        trend_direction  = trend_dir,
        trend_magnitude  = round(abs(slope_per_hour), 6),
    )
