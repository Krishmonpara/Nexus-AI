"""Industrial KPI calculations — OEE, MTBF, MTTR, Availability.

All metrics are derived from real data in the database:
  - Availability   ← alert durations (P1/P2 = downtime events)
  - MTBF           ← number of failure events over observation window
  - MTTR           ← mean duration of resolved failure alerts
  - OEE            ← Availability × Performance × Quality
  - Performance    ← normalised health_score
  - Quality        ← 1 − noise_rate from sensor_quality table

References
──────────
  OEE definition: https://www.oee.com/oee-factors/
  MTBF/MTTR:      standard reliability engineering formulas
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import TypedDict

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.alert import Alert
from app.models.asset import Asset


# ─────────────────────────────────────────────────────────────────────────────
# Return type
# ─────────────────────────────────────────────────────────────────────────────

class AssetKPIs(TypedDict):
    asset_id: int
    observation_days: int
    # Reliability
    mtbf_hours: float | None        # Mean Time Between Failures
    mttr_hours: float | None        # Mean Time To Repair
    failure_count: int
    # Availability
    availability_pct: float         # 0–100
    downtime_hours: float
    uptime_hours: float
    # Performance (proxy: normalised health score)
    performance_pct: float
    # Quality (proxy: 1 - noise_rate from sensor_quality, or health-based)
    quality_pct: float
    # OEE
    oee_pct: float
    # Meta
    computed_at: str


# ─────────────────────────────────────────────────────────────────────────────
# Core calculation
# ─────────────────────────────────────────────────────────────────────────────

FAILURE_SEVERITIES = ("P1", "P2")
OBSERVATION_DAYS   = 90


async def compute_asset_kpis(asset_id: int, db: AsyncSession) -> AssetKPIs:
    """Compute industrial KPIs for a single asset over the last 90 days."""
    now       = datetime.now(timezone.utc)
    window_start = now - timedelta(days=OBSERVATION_DAYS)
    total_hours  = float(OBSERVATION_DAYS * 24)

    # ── Asset health score (used for Performance dimension) ───────────────
    asset = (await db.execute(select(Asset).where(Asset.id == asset_id))).scalar_one_or_none()
    health = float(asset.health_score) if asset else 100.0

    # ── Failure alerts in observation window ─────────────────────────────
    # P1/P2 alerts represent unplanned stoppages / major degradation events.
    alerts_result = await db.execute(
        select(Alert).where(
            Alert.asset_id == asset_id,
            Alert.severity.in_(FAILURE_SEVERITIES),
            Alert.created_at >= window_start,
        ).order_by(Alert.created_at)
    )
    failure_alerts = alerts_result.scalars().all()
    failure_count  = len(failure_alerts)

    # ── MTTR — mean duration of *resolved* failure events ────────────────
    resolved = [
        a for a in failure_alerts
        if a.status == "resolved" and a.resolved_at is not None
    ]
    if resolved:
        durations_h = [
            (a.resolved_at - a.created_at).total_seconds() / 3600.0
            for a in resolved
        ]
        mttr_hours = sum(durations_h) / len(durations_h)
    else:
        mttr_hours = None

    # ── Downtime — sum of all failure-alert durations ─────────────────────
    downtime_hours = 0.0
    for a in failure_alerts:
        end = a.resolved_at if (a.status == "resolved" and a.resolved_at) else now
        dur = (end - a.created_at).total_seconds() / 3600.0
        downtime_hours += min(dur, total_hours)  # cap at window size

    uptime_hours = max(0.0, total_hours - downtime_hours)

    # ── MTBF — uptime divided by number of failure events ─────────────────
    mtbf_hours = (uptime_hours / failure_count) if failure_count > 0 else None

    # ── Availability ──────────────────────────────────────────────────────
    availability_pct = (uptime_hours / total_hours) * 100.0

    # ── Performance — normalised health score (0–100) ─────────────────────
    # Health score is the most direct proxy for how efficiently the asset is
    # operating relative to its rated capacity.
    performance_pct = float(health)

    # ── Quality — use noise_rate from sensor_quality if available ─────────
    quality_result = await db.execute(
        text(
            "SELECT 1 - AVG(noise_rate) * 100 FROM sensor_quality sq "
            "JOIN sensors s ON sq.sensor_id = s.id "
            "WHERE s.asset_id = :aid AND sq.computed_at >= :since"
        ),
        {"aid": asset_id, "since": window_start},
    )
    quality_val = quality_result.scalar()
    quality_pct = float(quality_val) if quality_val is not None else max(0.0, health - 5.0)
    quality_pct = max(0.0, min(100.0, quality_pct))

    # ── OEE = A × P × Q (all expressed as 0–1 fractions) ─────────────────
    oee_pct = (availability_pct / 100.0) * (performance_pct / 100.0) * (quality_pct / 100.0) * 100.0

    return AssetKPIs(
        asset_id          = asset_id,
        observation_days  = OBSERVATION_DAYS,
        mtbf_hours        = round(mtbf_hours, 2) if mtbf_hours is not None else None,
        mttr_hours        = round(mttr_hours, 2) if mttr_hours is not None else None,
        failure_count     = failure_count,
        availability_pct  = round(availability_pct, 2),
        downtime_hours    = round(downtime_hours, 2),
        uptime_hours      = round(uptime_hours, 2),
        performance_pct   = round(performance_pct, 2),
        quality_pct       = round(quality_pct, 2),
        oee_pct           = round(oee_pct, 2),
        computed_at       = now.isoformat(),
    )


async def compute_fleet_kpis(db: AsyncSession) -> dict:
    """Aggregate KPIs across the entire asset fleet."""
    asset_ids_result = await db.execute(select(Asset.id))
    asset_ids = [row[0] for row in asset_ids_result.all()]

    if not asset_ids:
        return {"asset_count": 0, "avg_oee_pct": 0.0, "avg_availability_pct": 0.0,
                "avg_mtbf_hours": None, "avg_mttr_hours": None}

    kpis = [await compute_asset_kpis(aid, db) for aid in asset_ids]

    mtbf_vals  = [k["mtbf_hours"] for k in kpis if k["mtbf_hours"] is not None]
    mttr_vals  = [k["mttr_hours"] for k in kpis if k["mttr_hours"] is not None]

    return {
        "asset_count":          len(kpis),
        "avg_oee_pct":          round(sum(k["oee_pct"] for k in kpis) / len(kpis), 2),
        "avg_availability_pct": round(sum(k["availability_pct"] for k in kpis) / len(kpis), 2),
        "avg_performance_pct":  round(sum(k["performance_pct"] for k in kpis) / len(kpis), 2),
        "avg_quality_pct":      round(sum(k["quality_pct"] for k in kpis) / len(kpis), 2),
        "avg_mtbf_hours":       round(sum(mtbf_vals) / len(mtbf_vals), 2) if mtbf_vals else None,
        "avg_mttr_hours":       round(sum(mttr_vals) / len(mttr_vals), 2) if mttr_vals else None,
        "total_failure_events": sum(k["failure_count"] for k in kpis),
    }
