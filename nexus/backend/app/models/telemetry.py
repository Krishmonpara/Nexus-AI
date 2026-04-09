from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, PrimaryKeyConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Telemetry(Base):
    """Time-series telemetry — backed by TimescaleDB hypertable."""

    __tablename__ = "telemetry"

    sensor_id: Mapped[int] = mapped_column(ForeignKey("sensors.id", ondelete="CASCADE"), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    quality_flag: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (
        PrimaryKeyConstraint("sensor_id", "timestamp", name="pk_telemetry"),
    )
