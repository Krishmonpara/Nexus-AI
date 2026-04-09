from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ModelTrainRequest(BaseModel):
    name: str
    sensor_id: int
    label_session_id: int | None = None
    model_type: str  # lstm|xgboost|isolation_forest|random_forest|prophet
    hyperparams: dict = {}
    train_val_split: float = 0.8


class ExperimentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    model_type: str
    status: str
    started_at: datetime | None
    finished_at: datetime | None
    hyperparams_json: dict
    created_at: datetime


class ModelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    experiment_id: int
    version: str
    artifact_path: str | None
    metrics_json: dict
    is_deployed: bool
    deployed_at: datetime | None


class ModelPredictRequest(BaseModel):
    values: list[float]
