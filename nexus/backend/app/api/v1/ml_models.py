import random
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


def _mock_metrics(model_type: str) -> dict:
    base = {
        "accuracy": round(random.uniform(0.82, 0.96), 3),
        "precision": round(random.uniform(0.80, 0.95), 3),
        "recall": round(random.uniform(0.78, 0.94), 3),
        "f1": round(random.uniform(0.80, 0.95), 3),
        "roc_auc": round(random.uniform(0.85, 0.98), 3),
        "confusion_matrix": [[random.randint(80, 120), random.randint(1, 10)],
                              [random.randint(1, 10), random.randint(80, 120)]],
    }
    if model_type == "lstm":
        base["loss_curve"] = [round(1.0 * (0.9**i) + random.uniform(-0.02, 0.02), 4) for i in range(25)]
        base["val_loss_curve"] = [round(1.05 * (0.9**i) + random.uniform(-0.02, 0.03), 4) for i in range(25)]
    return base


@router.post("/train")
async def train_model(payload: ModelTrainRequest, db: AsyncSession = Depends(get_db)):
    exp = MLExperiment(
        name=payload.name,
        model_type=payload.model_type,
        dataset_ref=f"sensor_{payload.sensor_id}",
        hyperparams_json=payload.hyperparams,
        status="complete",
        started_at=datetime.now(timezone.utc),
        finished_at=datetime.now(timezone.utc),
    )
    db.add(exp)
    await db.flush()

    metrics = _mock_metrics(payload.model_type)
    model = MLModel(
        experiment_id=exp.id,
        version="v1",
        artifact_path=f"/artifacts/{payload.name}/v1/model.pkl",
        metrics_json=metrics,
        is_deployed=False,
    )
    db.add(model)
    await db.flush()

    return ok({
        "experiment": ExperimentResponse.model_validate(exp).model_dump(mode="json"),
        "model": ModelResponse.model_validate(model).model_dump(mode="json"),
    })


@router.get("")
async def list_models(db: AsyncSession = Depends(get_db)):
    stmt = select(MLModel, MLExperiment).join(
        MLExperiment, MLModel.experiment_id == MLExperiment.id
    ).order_by(MLModel.id.desc())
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
        await db.execute(select(MLExperiment).where(MLExperiment.id == model.experiment_id))
    ).scalar_one_or_none()
    return ok({
        **ModelResponse.model_validate(model).model_dump(mode="json"),
        "experiment": ExperimentResponse.model_validate(exp).model_dump(mode="json") if exp else None,
    })


@router.post("/{model_id}/deploy")
async def deploy_model(model_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(
        update(MLModel)
        .where(MLModel.id == model_id)
        .values(is_deployed=True, deployed_at=datetime.now(timezone.utc))
    )
    return ok({"deployed": model_id})


@router.post("/{model_id}/predict")
async def predict(model_id: int, payload: ModelPredictRequest, db: AsyncSession = Depends(get_db)):
    import numpy as np

    model = (
        await db.execute(select(MLModel).where(MLModel.id == model_id))
    ).scalar_one_or_none()
    if not model:
        return err("NOT_FOUND", "Model not found")

    # Simple anomaly scoring: z-score on the input values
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
