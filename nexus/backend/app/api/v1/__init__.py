from fastapi import APIRouter

from app.api.v1 import (
    ai,
    alerts,
    assets,
    auth,
    features,
    ingest,
    labels,
    ml_models,
    plants,
    stats,
    telemetry,
    ws,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(plants.router, prefix="/plants", tags=["plants"])
api_router.include_router(assets.router, prefix="/assets", tags=["assets"])
api_router.include_router(ingest.router, prefix="/ingest", tags=["ingest"])
api_router.include_router(telemetry.router, prefix="/telemetry", tags=["telemetry"])
api_router.include_router(labels.router, prefix="/labels", tags=["labels"])
api_router.include_router(features.router, prefix="/features", tags=["features"])
api_router.include_router(ml_models.router, prefix="/models", tags=["models"])
api_router.include_router(alerts.router, prefix="/alerts", tags=["alerts"])
api_router.include_router(ai.router, prefix="/ai", tags=["ai"])
api_router.include_router(stats.router, prefix="/stats", tags=["stats"])

ws_router = ws.router
