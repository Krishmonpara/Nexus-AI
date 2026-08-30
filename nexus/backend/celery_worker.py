"""Celery worker + beat entrypoint for async and scheduled jobs."""
from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery_app = Celery(
    "nexus",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["app.ml.tasks"],
)

celery_app.conf.task_serializer = "json"
celery_app.conf.result_serializer = "json"
celery_app.conf.accept_content = ["json"]
celery_app.conf.task_track_started = True
celery_app.conf.worker_max_tasks_per_child = 100

# ─────────────────────────────────────────────────────────────────────────────
# Celery Beat — periodic tasks
# ─────────────────────────────────────────────────────────────────────────────

celery_app.conf.beat_schedule = {
    # Compute data quality snapshots for all active sensors every 5 minutes
    "compute-data-quality-every-5min": {
        "task":     "nexus.compute_data_quality",
        "schedule": crontab(minute="*/5"),
        "options":  {"expires": 240},  # drop if not consumed within 4 min
    },
    # Evaluate alert rules against latest telemetry every 5 minutes
    "evaluate-alert-rules-every-5min": {
        "task":     "nexus.evaluate_alert_rules",
        "schedule": crontab(minute="*/5"),
        "options":  {"expires": 240},
    },
    # Autonomous Fleet Intelligence Brief — top of every hour (kill-switch +
    # daily budget circuit-breaker enforced inside the task).
    "generate-fleet-brief-hourly": {
        "task":     "nexus.generate_fleet_brief",
        "schedule": crontab(minute=0),
        "options":  {"expires": 1800},  # skip if the worker is >30 min behind
    },
}

celery_app.conf.timezone = "UTC"
