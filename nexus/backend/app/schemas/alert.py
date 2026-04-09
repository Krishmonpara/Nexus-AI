from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    sensor_id: int | None
    model_id: int | None
    severity: str
    title: str
    message: str
    status: str
    created_at: datetime
    resolved_at: datetime | None


class AlertRuleCreate(BaseModel):
    sensor_id: int
    rule_type: str = "threshold"
    threshold_value: float
    comparison_op: str = ">"
    is_active: bool = True
