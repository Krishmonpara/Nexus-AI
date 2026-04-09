from datetime import datetime

from pydantic import BaseModel


class TelemetryPoint(BaseModel):
    sensor_id: int
    timestamp: datetime
    value: float
    quality_flag: int = 1


class TelemetryBatch(BaseModel):
    points: list[TelemetryPoint]


class TelemetrySeriesPoint(BaseModel):
    t: datetime
    v: float


class TelemetryQueryResponse(BaseModel):
    sensor_id: int
    points: list[TelemetrySeriesPoint]
    aggregation: str
    count: int


class TelemetryStats(BaseModel):
    sensor_id: int
    mean: float
    std: float
    min: float
    max: float
    last_value: float
    sample_count: int
