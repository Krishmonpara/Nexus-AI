from pydantic import BaseModel, ConfigDict


class AssetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    plant_id: int
    name: str
    asset_type: str
    model_number: str | None
    health_score: float
    status: str
    location_x: float
    location_y: float


class AssetDetail(AssetResponse):
    sensor_count: int = 0
    active_alerts: int = 0
