from datetime import datetime

from pydantic import BaseModel, ConfigDict


class LabelCreate(BaseModel):
    session_id: int
    t_start: datetime
    t_end: datetime
    event_type: str
    severity: str = "P3"
    confidence: float = 1.0
    notes: str | None = None


class LabelUpdate(BaseModel):
    event_type: str | None = None
    severity: str | None = None
    confidence: float | None = None
    notes: str | None = None


class LabelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    session_id: int
    t_start: datetime
    t_end: datetime
    event_type: str
    severity: str
    confidence: float
    notes: str | None
    version: int
