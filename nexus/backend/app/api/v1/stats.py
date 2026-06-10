"""Fleet-level statistics endpoint.

GET /api/v1/stats/overview
  Returns aggregated KPIs (OEE, availability, MTBF, MTTR), live counts
  (total assets, active sensors, open alerts, deployed models, telemetry
  volume in the last 24 h), and per-asset health for the dashboard.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.ml_experiment import MLModel
from app.models.sensor import Sensor
from app.schemas.common import ok
from app.services.kpi_service import compute_fleet_kpis

router = APIRouter()


@router.get("/overview")
async def stats_overview(db: AsyncSession = Depends(get_db)):
    """Return dashboard summary: counts, fleet-level KPIs, and health histogram.

    Response shape
    ──────────────
    {
      total_assets:       int,
      active_sensors:     int,
      open_alerts:        int,
      deployed_models:    int,
      telemetry_24h:      int,       # approximate point count last 24 h
      avg_health:         float,     # 0–100
      fleet_kpis: {
        avg_oee_pct,
        avg_availability_pct,
        avg_performance_pct,
        avg_quality_pct,
        avg_mtbf_hours,
        avg_mttr_hours,
        total_failure_events,
        asset_count,
      },
    }
    """
    # ── Simple counts ─────────────────────────────────────────────────────
    total_assets = (await db.execute(select(func.count(Asset.id)))).scalar() or 0
    active_sensors = (
        await db.execute(select(func.count(Sensor.id)).where(Sensor.is_active == True))  # noqa: E712
    ).scalar() or 0
    open_alerts = (
        await db.execute(select(func.count(Alert.id)).where(Alert.status == "open"))
    ).scalar() or 0
    deployed_models = (
        await db.execute(select(func.count(MLModel.id)).where(MLModel.is_deployed == True))  # noqa: E712
    ).scalar() or 0

    # ── Telemetry volume — last 24 hours ──────────────────────────────────
    tele_result = await db.execute(
        text(
            "SELECT COUNT(*) FROM telemetry "
            "WHERE timestamp >= NOW() - INTERVAL '24 hours'"
        )
    )
    telemetry_24h = tele_result.scalar() or 0

    # ── Average health score across all assets ────────────────────────────
    avg_health_result = await db.execute(select(func.avg(Asset.health_score)))
    avg_health = float(avg_health_result.scalar() or 0.0)

    # ── Fleet KPIs (OEE, MTBF, MTTR, …) ─────────────────────────────────
    fleet_kpis = await compute_fleet_kpis(db)

    return ok(
        {
            "total_assets":    total_assets,
            "active_sensors":  active_sensors,
            "open_alerts":     open_alerts,
            "deployed_models": deployed_models,
            "telemetry_24h":   int(telemetry_24h),
            "avg_health":      round(avg_health, 2),
            "fleet_kpis":      fleet_kpis,
        }
    )
