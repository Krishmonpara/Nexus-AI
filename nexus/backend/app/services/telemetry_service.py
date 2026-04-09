"""Telemetry ingestion and query business logic."""
from datetime import datetime, timezone
from typing import Literal

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.telemetry import Telemetry


class TelemetryService:
    @staticmethod
    async def insert_point(
        db: AsyncSession, sensor_id: int, ts: datetime, value: float, quality_flag: int = 1
    ) -> None:
        db.add(
            Telemetry(
                sensor_id=sensor_id,
                timestamp=ts,
                value=value,
                quality_flag=quality_flag,
            )
        )

    @staticmethod
    async def insert_batch(db: AsyncSession, points: list[dict]) -> int:
        for p in points:
            db.add(
                Telemetry(
                    sensor_id=p["sensor_id"],
                    timestamp=p["timestamp"],
                    value=p["value"],
                    quality_flag=p.get("quality_flag", 1),
                )
            )
        return len(points)

    @staticmethod
    async def query_series(
        db: AsyncSession,
        sensor_id: int,
        t_from: datetime,
        t_to: datetime,
        aggregation: Literal["raw", "1s", "1m", "5m", "1h"] = "1m",
    ) -> list[dict]:
        if aggregation == "raw":
            q = text(
                """
                SELECT timestamp, value
                FROM telemetry
                WHERE sensor_id = :sensor_id
                  AND timestamp BETWEEN :t_from AND :t_to
                ORDER BY timestamp ASC
                LIMIT 10000
                """
            )
        else:
            bucket_map = {"1s": "1 second", "1m": "1 minute", "5m": "5 minutes", "1h": "1 hour"}
            bucket = bucket_map.get(aggregation, "1 minute")
            q = text(
                f"""
                SELECT time_bucket('{bucket}', timestamp) AS timestamp,
                       AVG(value) AS value
                FROM telemetry
                WHERE sensor_id = :sensor_id
                  AND timestamp BETWEEN :t_from AND :t_to
                GROUP BY 1
                ORDER BY 1 ASC
                LIMIT 10000
                """
            )
        result = await db.execute(
            q, {"sensor_id": sensor_id, "t_from": t_from, "t_to": t_to}
        )
        return [{"t": row[0], "v": float(row[1])} for row in result.fetchall()]

    @staticmethod
    async def stats(
        db: AsyncSession, sensor_id: int, t_from: datetime, t_to: datetime
    ) -> dict:
        q = text(
            """
            SELECT AVG(value), STDDEV(value), MIN(value), MAX(value), COUNT(*),
                   (SELECT value FROM telemetry
                    WHERE sensor_id = :sensor_id AND timestamp <= :t_to
                    ORDER BY timestamp DESC LIMIT 1) AS last_value
            FROM telemetry
            WHERE sensor_id = :sensor_id
              AND timestamp BETWEEN :t_from AND :t_to
            """
        )
        result = await db.execute(
            q, {"sensor_id": sensor_id, "t_from": t_from, "t_to": t_to}
        )
        row = result.fetchone()
        if not row or row[4] == 0:
            return {
                "sensor_id": sensor_id,
                "mean": 0.0,
                "std": 0.0,
                "min": 0.0,
                "max": 0.0,
                "last_value": 0.0,
                "sample_count": 0,
            }
        return {
            "sensor_id": sensor_id,
            "mean": float(row[0] or 0),
            "std": float(row[1] or 0),
            "min": float(row[2] or 0),
            "max": float(row[3] or 0),
            "last_value": float(row[5] or 0),
            "sample_count": int(row[4] or 0),
        }
