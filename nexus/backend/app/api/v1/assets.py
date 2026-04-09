from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.sensor import Sensor
from app.schemas.asset import AssetDetail, AssetResponse
from app.schemas.common import err, ok
from app.schemas.sensor import SensorResponse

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
