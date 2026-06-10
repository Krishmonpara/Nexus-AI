from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.sensor_quality import SensorQuality
from app.schemas.common import err, ok
from app.services.telemetry_service import TelemetryService

router = APIRouter()


@router.get("/{sensor_id}")
async def query_telemetry(
    sensor_id: int,
    t_from: datetime | None = Query(None, alias="from"),
    t_to: datetime | None = Query(None, alias="to"),
    agg: str = Query("1m"),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if not t_to:
        t_to = now
    if not t_from:
        t_from = now - timedelta(hours=1)

    points = await TelemetryService.query_series(db, sensor_id, t_from, t_to, agg)  # type: ignore
    return ok({
        "sensor_id": sensor_id,
        "points": points,
        "aggregation": agg,
        "count": len(points),
    })


@router.get("/{sensor_id}/stats")
async def stats(
    sensor_id: int,
    t_from: datetime | None = Query(None, alias="from"),
    t_to: datetime | None = Query(None, alias="to"),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if not t_to:
        t_to = now
    if not t_from:
        t_from = now - timedelta(hours=1)
    return ok(await TelemetryService.stats(db, sensor_id, t_from, t_to))


@router.get("/{sensor_id}/quality")
async def sensor_quality(sensor_id: int, db: AsyncSession = Depends(get_db)):
    """Return the latest data-quality snapshot for a sensor.

    Populated every 5 minutes by the nexus.compute_data_quality Celery beat task.
    Returns null fields if no snapshot has been computed yet.
    """
    sq = (
        await db.execute(select(SensorQuality).where(SensorQuality.sensor_id == sensor_id))
    ).scalar_one_or_none()

    if sq is None:
        return ok({
            "sensor_id": sensor_id,
            "completeness": None,
            "freshness_seconds": None,
            "noise_rate": None,
            "overall_score": None,
            "sample_count": None,
            "computed_at": None,
        })

    return ok({
        "sensor_id":         sq.sensor_id,
        "completeness":      round(sq.completeness, 4),
        "freshness_seconds": round(sq.freshness_seconds, 1),
        "noise_rate":        round(sq.noise_rate, 4),
        "overall_score":     round(sq.overall_score, 2),
        "sample_count":      sq.sample_count,
        "computed_at":       sq.computed_at.isoformat(),
    })
