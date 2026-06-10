"""ML model management — training dispatch, registry, deployment, inference."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.ml_experiment import MLExperiment, MLModel
from app.schemas.common import err, ok
from app.schemas.ml import (
    ExperimentResponse,
    ModelPredictRequest,
    ModelResponse,
    ModelTrainRequest,
)

router = APIRouter()


# ─────────────────────────────────────────────────────────────────────────────
# Training — dispatches a real Celery task; returns immediately with job ID
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/train")
async def train_model(payload: ModelTrainRequest, db: AsyncSession = Depends(get_db)):
    """Queue a training job.

    Creates an MLExperiment + MLModel record in 'running' state, dispatches
    the real Celery training task (feature extraction → sklearn fit → MLflow
    logging → metric persistence), and returns immediately with the job ID so
    the caller can poll GET /models/{model_id}/job for completion.
    """
    from app.ml.tasks import train_model_task  # imported here to avoid circular import

    exp = MLExperiment(
        name=payload.name,
        model_type=payload.model_type,
        dataset_ref=f"sensor_{payload.sensor_id}",
        hyperparams_json=payload.hyperparams,
        status="running",
        started_at=datetime.now(timezone.utc),
    )
    db.add(exp)
    await db.flush()

    model = MLModel(
        experiment_id=exp.id,
        version="v1",
        artifact_path=None,
        metrics_json={},
        is_deployed=False,
    )
    db.add(model)
    await db.flush()
    await db.commit()

    # Dispatch real training task — runs in celery_worker container
    task = train_model_task.delay(
        experiment_id=exp.id,
        model_id=model.id,
        sensor_id=payload.sensor_id,
        model_type=payload.model_type,
        hyperparams={
            **payload.hyperparams,
            "val_split": 1.0 - payload.train_val_split,
        },
    )

    return ok({
        "job_id": task.id,
        "experiment_id": exp.id,
        "model_id": model.id,
        "status": "running",
        "message": (
            f"Training {payload.model_type} on sensor #{payload.sensor_id}. "
            f"Poll GET /models/{model.id}/job for live status."
        ),
    })


# ─────────────────────────────────────────────────────────────────────────────
# Job status polling
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/{model_id}/job")
async def job_status(model_id: int, db: AsyncSession = Depends(get_db)):
    """Poll training job status for a model.

    Returns the current experiment status, real metrics once training
    completes, and a feature_importances array if the model supports it.
    """
    model = (
        await db.execute(select(MLModel).where(MLModel.id == model_id))
    ).scalar_one_or_none()
    if not model:
        return err("NOT_FOUND", "Model not found")

    exp = (
        await db.execute(
            select(MLExperiment).where(MLExperiment.id == model.experiment_id)
        )
    ).scalar_one_or_none()

    metrics = model.metrics_json or {}
    # Separate feature importances so callers can render them independently
    feature_importances = metrics.pop("feature_importances", None)

    return ok({
        "model_id": model_id,
        "experiment_id": model.experiment_id,
        "status": exp.status if exp else "unknown",
        "started_at": exp.started_at.isoformat() if exp and exp.started_at else None,
        "finished_at": exp.finished_at.isoformat() if exp and exp.finished_at else None,
        "metrics": metrics,
        "feature_importances": feature_importances,
        "artifact_path": model.artifact_path,
        "is_complete": exp.status == "complete" if exp else False,
    })


# ─────────────────────────────────────────────────────────────────────────────
# Registry
# ─────────────────────────────────────────────────────────────────────────────

@router.get("")
async def list_models(db: AsyncSession = Depends(get_db)):
    stmt = (
        select(MLModel, MLExperiment)
        .join(MLExperiment, MLModel.experiment_id == MLExperiment.id)
        .order_by(MLModel.id.desc())
    )
    result = await db.execute(stmt)
    rows = result.all()
    return ok([
        {
            **ModelResponse.model_validate(m).model_dump(mode="json"),
            "experiment": ExperimentResponse.model_validate(e).model_dump(mode="json"),
        }
        for m, e in rows
    ])


@router.get("/{model_id}")
async def model_detail(model_id: int, db: AsyncSession = Depends(get_db)):
    model = (
        await db.execute(select(MLModel).where(MLModel.id == model_id))
    ).scalar_one_or_none()
    if not model:
        return err("NOT_FOUND", "Model not found")
    exp = (
        await db.execute(
            select(MLExperiment).where(MLExperiment.id == model.experiment_id)
        )
    ).scalar_one_or_none()
    return ok({
        **ModelResponse.model_validate(model).model_dump(mode="json"),
        "experiment": ExperimentResponse.model_validate(exp).model_dump(mode="json") if exp else None,
    })


# ─────────────────────────────────────────────────────────────────────────────
# Deployment
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/{model_id}/deploy")
async def deploy_model(model_id: int, db: AsyncSession = Depends(get_db)):
    model = (
        await db.execute(select(MLModel).where(MLModel.id == model_id))
    ).scalar_one_or_none()
    if not model:
        return err("NOT_FOUND", "Model not found")
    exp = (
        await db.execute(
            select(MLExperiment).where(MLExperiment.id == model.experiment_id)
        )
    ).scalar_one_or_none()
    if exp and exp.status != "complete":
        return err("NOT_READY", f"Model training is still '{exp.status}' — cannot deploy")

    await db.execute(
        update(MLModel)
        .where(MLModel.id == model_id)
        .values(is_deployed=True, deployed_at=datetime.now(timezone.utc))
    )
    return ok({"deployed": model_id})


# ─────────────────────────────────────────────────────────────────────────────
# Inference — z-score baseline; real model loading is Phase 2 work
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/{model_id}/predict")
async def predict(model_id: int, payload: ModelPredictRequest, db: AsyncSession = Depends(get_db)):
    """Anomaly scoring endpoint.

    Currently uses a z-score heuristic. Phase 2 will load the serialised
    sklearn model from artifact_path and run real inference.
    """
    import numpy as np

    model = (
        await db.execute(select(MLModel).where(MLModel.id == model_id))
    ).scalar_one_or_none()
    if not model:
        return err("NOT_FOUND", "Model not found")

    arr = np.array(payload.values, dtype=float)
    if arr.size == 0:
        return err("BAD_REQUEST", "Empty values array")

    z = np.abs((arr - arr.mean()) / (arr.std() + 1e-9))
    scores = z.tolist()
    predictions = [int(s > 2.5) for s in scores]

    return ok({
        "model_id": model_id,
        "predictions": predictions,
        "anomaly_scores": [round(s, 4) for s in scores],
        "count": len(predictions),
    })
