"""Celery tasks for async feature engineering and model training.

Imported lazily by celery_worker.py to avoid circular imports.
"""
from celery import shared_task


@shared_task(name="nexus.generate_features")
def generate_features_task(sensor_id: int, config: dict) -> dict:
    """Stub: in production this would run feature_engineering.py."""
    return {"status": "complete", "sensor_id": sensor_id, "config": config}


@shared_task(name="nexus.train_model")
def train_model_task(experiment_id: int, params: dict) -> dict:
    """Stub: in production this would run model_training.py and log to MLflow."""
    return {"status": "complete", "experiment_id": experiment_id, "params": params}
