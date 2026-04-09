from pydantic import BaseModel, ConfigDict


class SensorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    name: str
    signal_type: str
    unit: str
    sample_rate_hz: float
    min_val: float
    max_val: float
    is_active: bool
