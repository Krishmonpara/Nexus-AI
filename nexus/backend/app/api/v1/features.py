from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.feature_set import FeatureSet
from app.schemas.common import err, ok
from app.schemas.feature import FeatureGenerateRequest, FeatureSetResponse
from app.services.telemetry_service import TelemetryService

router = APIRouter()


@router.post("/generate")
async def generate_features(
    payload: FeatureGenerateRequest, db: AsyncSession = Depends(get_db)
):
    # Synchronous inline implementation (Celery task stubbed for deployment)
    import numpy as np

    now = datetime.now(timezone.utc)
    points = await TelemetryService.query_series(
        db, payload.sensor_id, now - timedelta(days=7), now, "raw"
    )
    values = np.array([p["v"] for p in points], dtype=float) if points else np.array([])

    feature_count = 0
    if values.size >= payload.window_size:
        windows = np.lib.stride_tricks.sliding_window_view(values, payload.window_size)[
            :: payload.step_size
        ]
        feature_count = windows.shape[0] * len(payload.features)

    fs = FeatureSet(
        sensor_id=payload.sensor_id,
        name=payload.name,
        config_json={
            "window_size": payload.window_size,
            "step_size": payload.step_size,
            "features": payload.features,
        },
        feature_count=feature_count,
    )
    db.add(fs)
    await db.flush()
    return ok(FeatureSetResponse.model_validate(fs).model_dump(mode="json"))


@router.get("/{sensor_id}")
async def list_feature_sets(sensor_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(FeatureSet).where(FeatureSet.sensor_id == sensor_id).order_by(FeatureSet.id.desc())
    )
    feature_sets = result.scalars().all()
    return ok([FeatureSetResponse.model_validate(f).model_dump(mode="json") for f in feature_sets])


@router.get("/preview/{feature_set_id}")
async def preview_features(feature_set_id: int, db: AsyncSession = Depends(get_db)):
    import numpy as np

    fs = (
        await db.execute(select(FeatureSet).where(FeatureSet.id == feature_set_id))
    ).scalar_one_or_none()
    if not fs:
        return err("NOT_FOUND", "Feature set not found")

    now = datetime.now(timezone.utc)
    points = await TelemetryService.query_series(
        db, fs.sensor_id, now - timedelta(hours=6), now, "raw"
    )
    values = np.array([p["v"] for p in points], dtype=float) if points else np.array([])
    config = fs.config_json or {}
    win = config.get("window_size", 60)
    step = config.get("step_size", 30)
    feats = config.get("features", [])

    preview_rows: list[dict] = []
    if values.size >= win:
        windows = np.lib.stride_tricks.sliding_window_view(values, win)[::step]
        for i, w in enumerate(windows[:20]):
            row = {"window_idx": i}
            if "mean" in feats:
                row["mean"] = float(np.mean(w))
            if "std" in feats:
                row["std"] = float(np.std(w))
            if "rms" in feats:
                row["rms"] = float(np.sqrt(np.mean(w**2)))
            if "peak_to_peak" in feats:
                row["peak_to_peak"] = float(np.max(w) - np.min(w))
            if "kurtosis" in feats:
                mean = float(np.mean(w))
                std = float(np.std(w))
                row["kurtosis"] = float(np.mean(((w - mean) / (std + 1e-9)) ** 4))
            if "skewness" in feats:
                mean = float(np.mean(w))
                std = float(np.std(w))
                row["skewness"] = float(np.mean(((w - mean) / (std + 1e-9)) ** 3))
            if "zero_crossing_rate" in feats:
                row["zcr"] = float(((w[:-1] * w[1:]) < 0).sum() / len(w))
            if "fft_top5" in feats:
                spec = np.abs(np.fft.rfft(w))
                top5 = np.sort(spec)[-5:] if spec.size >= 5 else spec
                row["fft_top5_mean"] = float(np.mean(top5))
            if "entropy" in feats:
                hist, _ = np.histogram(w, bins=10, density=True)
                hist = hist[hist > 0]
                row["entropy"] = float(-np.sum(hist * np.log(hist + 1e-12)))
            preview_rows.append(row)

    return ok({
        "feature_set": FeatureSetResponse.model_validate(fs).model_dump(mode="json"),
        "rows": preview_rows,
    })
