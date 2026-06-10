"""SensorQuality — computed data-quality snapshot per sensor.

Populated by the `nexus.compute_data_quality` Celery beat task every 5 min.
Each row is an upsert keyed on sensor_id so there is always exactly one
current quality record per sensor.
"""
from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SensorQuality(Base):
    __tablename__ = "sensor_quality"

    sensor_id: Mapped[int] = mapped_column(
        ForeignKey("sensors.id", ondelete="CASCADE"),
        primary_key=True,
    )

    # Fraction of expected telemetry points that actually arrived (0–1)
    completeness: Mapped[float] = mapped_column(Float, default=0.0)

    # Seconds since the most recent telemetry point
    freshness_seconds: Mapped[float] = mapped_column(Float, default=9999.0)

    # Fraction of recent points flagged as outliers by z-score (0–1)
    noise_rate: Mapped[float] = mapped_column(Float, default=0.0)

    # Composite score: weighted combination of the three metrics above (0–100)
    overall_score: Mapped[float] = mapped_column(Float, default=0.0)

    # Number of telemetry points used to compute this snapshot
    sample_count: Mapped[int] = mapped_column(Integer, default=0)

    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
