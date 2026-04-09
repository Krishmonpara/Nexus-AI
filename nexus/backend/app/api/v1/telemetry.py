from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import ok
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
