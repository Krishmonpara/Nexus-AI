from datetime import datetime

from pydantic import BaseModel, ConfigDict


class FeatureGenerateRequest(BaseModel):
    sensor_id: int
    name: str = "feature-set"
    window_size: int = 60
    step_size: int = 30
    features: list[str] = [
        "mean",
        "std",
        "rms",
        "peak_to_peak",
        "kurtosis",
        "skewness",
        "fft_top5",
        "zero_crossing_rate",
        "entropy",
    ]


class FeatureSetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sensor_id: int
    name: str
    config_json: dict
    feature_count: int
    created_at: datetime
