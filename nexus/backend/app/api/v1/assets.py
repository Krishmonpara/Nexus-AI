from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.sensor import Sensor
from app.schemas.asset import AssetDetail, AssetResponse
from app.schemas.common import err, ok
from app.schemas.sensor import SensorResponse
from app.services.forecast_service import forecast_sensor
from app.services.kpi_service import compute_asset_kpis

router = APIRouter()


@router.get("")
async def list_assets(
    plant_id: int | None = None,
    status: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Asset)
    if plant_id:
        stmt = stmt.where(Asset.plant_id == plant_id)
    if status:
        stmt = stmt.where(Asset.status == status)
    stmt = stmt.order_by(Asset.id)
    result = await db.execute(stmt)
    assets = result.scalars().all()
    return ok([AssetResponse.model_validate(a).model_dump(mode="json") for a in assets])


@router.get("/{asset_id}")
async def asset_detail(asset_id: int, db: AsyncSession = Depends(get_db)):
    asset = (await db.execute(select(Asset).where(Asset.id == asset_id))).scalar_one_or_none()
    if not asset:
        return err("NOT_FOUND", "Asset not found")

    sensor_count = (
        await db.execute(select(func.count(Sensor.id)).where(Sensor.asset_id == asset_id))
    ).scalar() or 0

    active_alerts = (
        await db.execute(
            select(func.count(Alert.id)).where(
                Alert.asset_id == asset_id, Alert.status == "open"
            )
        )
    ).scalar() or 0

    detail = AssetDetail.model_validate(asset).model_dump(mode="json")
    detail["sensor_count"] = sensor_count
    detail["active_alerts"] = active_alerts
    return ok(detail)


@router.get("/{asset_id}/sensors")
async def asset_sensors(asset_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Sensor).where(Sensor.asset_id == asset_id).order_by(Sensor.id)
    )
    sensors = result.scalars().all()
    return ok([SensorResponse.model_validate(s).model_dump(mode="json") for s in sensors])


@router.get("/{asset_id}/forecast")
async def asset_forecast(
    asset_id: int,
    sensor_id: int = Query(..., description="Sensor to forecast"),
    horizon_hours: int = Query(12, ge=1, le=48, description="Forecast horizon 1–48 h"),
    alpha: float = Query(0.3, ge=0.01, le=0.99),
    beta: float = Query(0.1, ge=0.01, le=0.99),
    db: AsyncSession = Depends(get_db),
):
    """Forecast a sensor's signal up to 48 h ahead using Holt's double
    exponential smoothing trained on the last 24 h of telemetry.

    Returns history (15-min buckets), point forecast, and 95 % confidence band.
    """
    asset = (await db.execute(select(Asset).where(Asset.id == asset_id))).scalar_one_or_none()
    if not asset:
        return err("NOT_FOUND", "Asset not found")

    result = await forecast_sensor(
        sensor_id=sensor_id,
        db=db,
        horizon_hours=horizon_hours,
        alpha=alpha,
        beta=beta,
    )
    if result is None:
        return err("INSUFFICIENT_DATA", "Not enough telemetry data to forecast (need ≥ 4 buckets)")

    return ok(result)


@router.get("/{asset_id}/kpis")
async def asset_kpis(asset_id: int, db: AsyncSession = Depends(get_db)):
    """Return OEE, MTBF, MTTR, Availability, Performance, Quality for a single asset.

    All values are derived from real alert history and sensor quality data over
    the last 90 days.
    """
    asset = (await db.execute(select(Asset).where(Asset.id == asset_id))).scalar_one_or_none()
    if not asset:
        return err("NOT_FOUND", "Asset not found")
    kpis = await compute_asset_kpis(asset_id, db)
    return ok(kpis)
