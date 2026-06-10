from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.plant import Plant
from app.models.sensor import Sensor
from app.schemas.asset import AssetResponse
from app.schemas.common import err, ok
from app.schemas.plant import PlantCreate, PlantResponse
from app.services.kpi_service import compute_asset_kpis

router = APIRouter()


@router.get("")
async def list_plants(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Plant).order_by(Plant.id))
    plants = result.scalars().all()
    return ok([PlantResponse.model_validate(p).model_dump(mode="json") for p in plants])


@router.post("")
async def create_plant(payload: PlantCreate, db: AsyncSession = Depends(get_db)):
    plant = Plant(**payload.model_dump())
    db.add(plant)
    await db.flush()
    return ok(PlantResponse.model_validate(plant).model_dump(mode="json"))


@router.get("/{plant_id}/assets")
async def plant_assets(plant_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Asset).where(Asset.plant_id == plant_id).order_by(Asset.id)
    )
    assets = result.scalars().all()
    return ok([AssetResponse.model_validate(a).model_dump(mode="json") for a in assets])


@router.get("/{plant_id}/summary")
async def plant_summary(plant_id: int, db: AsyncSession = Depends(get_db)):
    """Return a comprehensive summary of a plant for the comparison view.

    Aggregates asset health, sensor counts, alert history, and KPIs
    (OEE, availability, MTBF, MTTR) across all assets in the plant.
    """
    plant = (await db.execute(select(Plant).where(Plant.id == plant_id))).scalar_one_or_none()
    if not plant:
        return err("NOT_FOUND", "Plant not found")

    assets = (
        await db.execute(select(Asset).where(Asset.plant_id == plant_id))
    ).scalars().all()

    if not assets:
        return ok({
            "plant_id":   plant_id,
            "plant_name": plant.name,
            "industry_type": plant.industry_type,
            "asset_count": 0,
            "sensor_count": 0,
            "avg_health": 0.0,
            "status_counts": {},
            "open_alerts": 0,
            "alerts_7d": 0,
            "kpis": None,
        })

    asset_ids = [a.id for a in assets]

    # Sensor count
    sensor_count = (
        await db.execute(
            select(func.count(Sensor.id)).where(Sensor.asset_id.in_(asset_ids))
        )
    ).scalar() or 0

    # Alert counts
    now = datetime.now(timezone.utc)
    since_7d = now - timedelta(days=7)
    open_alerts = (
        await db.execute(
            select(func.count(Alert.id)).where(
                Alert.asset_id.in_(asset_ids),
                Alert.status == "open",
            )
        )
    ).scalar() or 0
    alerts_7d = (
        await db.execute(
            select(func.count(Alert.id)).where(
                Alert.asset_id.in_(asset_ids),
                Alert.created_at >= since_7d,
            )
        )
    ).scalar() or 0

    # Health stats
    avg_health = sum(a.health_score for a in assets) / len(assets)
    status_counts: dict[str, int] = {}
    for a in assets:
        status_counts[a.status] = status_counts.get(a.status, 0) + 1

    # Per-asset KPIs (aggregate)
    kpis_list = [await compute_asset_kpis(aid, db) for aid in asset_ids]
    mtbf_vals = [k["mtbf_hours"] for k in kpis_list if k["mtbf_hours"] is not None]
    mttr_vals = [k["mttr_hours"] for k in kpis_list if k["mttr_hours"] is not None]
    aggregated_kpis = {
        "avg_oee_pct":          round(sum(k["oee_pct"] for k in kpis_list) / len(kpis_list), 2),
        "avg_availability_pct": round(sum(k["availability_pct"] for k in kpis_list) / len(kpis_list), 2),
        "avg_performance_pct":  round(sum(k["performance_pct"] for k in kpis_list) / len(kpis_list), 2),
        "avg_quality_pct":      round(sum(k["quality_pct"] for k in kpis_list) / len(kpis_list), 2),
        "avg_mtbf_hours":       round(sum(mtbf_vals) / len(mtbf_vals), 2) if mtbf_vals else None,
        "avg_mttr_hours":       round(sum(mttr_vals) / len(mttr_vals), 2) if mttr_vals else None,
        "total_failure_events": sum(k["failure_count"] for k in kpis_list),
        "total_downtime_hours": round(sum(k["downtime_hours"] for k in kpis_list), 2),
    }

    return ok({
        "plant_id":      plant_id,
        "plant_name":    plant.name,
        "industry_type": plant.industry_type,
        "location":      plant.location,
        "asset_count":   len(assets),
        "sensor_count":  sensor_count,
        "avg_health":    round(avg_health, 2),
        "status_counts": status_counts,
        "open_alerts":   open_alerts,
        "alerts_7d":     alerts_7d,
        "kpis":          aggregated_kpis,
        "assets": [
            {
                "id":           a.id,
                "name":         a.name,
                "type":         a.asset_type,
                "health_score": round(a.health_score, 1),
                "status":       a.status,
            }
            for a in sorted(assets, key=lambda x: x.health_score)
        ],
    })
