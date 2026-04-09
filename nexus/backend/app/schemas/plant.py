from datetime import datetime
from pydantic import BaseModel, ConfigDict


class PlantCreate(BaseModel):
    name: str
    industry_type: str
    location: str | None = None
    timezone: str = "UTC"


class PlantResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    industry_type: str
    location: str | None
    timezone: str
    created_at: datetime
