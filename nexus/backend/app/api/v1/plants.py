from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.asset import Asset
from app.models.plant import Plant
from app.schemas.asset import AssetResponse
from app.schemas.common import ok
from app.schemas.plant import PlantCreate, PlantResponse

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
