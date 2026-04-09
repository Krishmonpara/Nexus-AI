from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import ok
from app.schemas.telemetry import TelemetryBatch, TelemetryPoint
from app.services.telemetry_service import TelemetryService

router = APIRouter()


@router.post("/stream")
async def ingest_stream(point: TelemetryPoint, db: AsyncSession = Depends(get_db)):
    await TelemetryService.insert_point(
        db, point.sensor_id, point.timestamp, point.value, point.quality_flag
    )
    return ok({"inserted": 1})


@router.post("/batch")
async def ingest_batch(batch: TelemetryBatch, db: AsyncSession = Depends(get_db)):
    count = await TelemetryService.insert_batch(
        db,
        [
            {
                "sensor_id": p.sensor_id,
                "timestamp": p.timestamp,
                "value": p.value,
                "quality_flag": p.quality_flag,
            }
            for p in batch.points
        ],
    )
    return ok({"inserted": count})
