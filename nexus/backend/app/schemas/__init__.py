from app.schemas.common import ApiResponse, Meta, ErrorDetail
from app.schemas.auth import LoginRequest, SignupRequest, TokenResponse
from app.schemas.plant import PlantCreate, PlantResponse
from app.schemas.asset import AssetResponse, AssetDetail
from app.schemas.sensor import SensorResponse
from app.schemas.telemetry import (
    TelemetryPoint,
    TelemetryBatch,
    TelemetryQueryResponse,
    TelemetryStats,
)
from app.schemas.label import LabelCreate, LabelResponse, LabelUpdate
from app.schemas.feature import FeatureGenerateRequest, FeatureSetResponse
from app.schemas.ml import (
    ModelTrainRequest,
    ModelResponse,
    ModelPredictRequest,
    ExperimentResponse,
)
from app.schemas.alert import AlertResponse, AlertRuleCreate
from app.schemas.ai import AIQueryRequest, AIQueryResponse
