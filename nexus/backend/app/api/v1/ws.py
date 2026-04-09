"""Live telemetry WebSocket feed."""
import asyncio
import random
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.sensor import Sensor
from app.services.telemetry_service import TelemetryService

router = APIRouter()


@router.websocket("/ws/telemetry/{sensor_id}")
async def telemetry_stream(websocket: WebSocket, sensor_id: int):
    await websocket.accept()
    try:
        async with AsyncSessionLocal() as db:
            sensor = (
                await db.execute(select(Sensor).where(Sensor.id == sensor_id))
            ).scalar_one_or_none()
            if not sensor:
                await websocket.send_json({"error": "sensor not found"})
                await websocket.close()
                return

            await websocket.send_json({
                "type": "hello",
                "sensor": {
                    "id": sensor.id,
                    "name": sensor.name,
                    "unit": sensor.unit,
                    "signal_type": sensor.signal_type,
                },
            })

        while True:
            async with AsyncSessionLocal() as db:
                sensor = (
                    await db.execute(select(Sensor).where(Sensor.id == sensor_id))
                ).scalar_one_or_none()
                if not sensor:
                    break
                mid = (sensor.min_val + sensor.max_val) / 2
                amp = (sensor.max_val - sensor.min_val) / 4
                value = mid + amp * random.gauss(0, 1)
                ts = datetime.now(timezone.utc)
                await TelemetryService.insert_point(db, sensor_id, ts, value)
                await db.commit()

            await websocket.send_json({
                "type": "point",
                "sensor_id": sensor_id,
                "t": ts.isoformat(),
                "v": round(value, 3),
            })
            await asyncio.sleep(1.0)
    except WebSocketDisconnect:
        return
    except Exception as e:  # noqa: BLE001
        try:
            await websocket.send_json({"error": str(e)})
            await websocket.close()
        except Exception:
            pass
