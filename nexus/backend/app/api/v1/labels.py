import csv
import io

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.label import Label, LabelSession
from app.schemas.common import err, ok
from app.schemas.label import LabelCreate, LabelResponse, LabelUpdate

router = APIRouter()


@router.post("/sessions/ensure")
async def ensure_session(sensor_id: int, db: AsyncSession = Depends(get_db)):
    """Get or create a default label session for a sensor.

    Returns the first existing session for the sensor, or creates one named
    "Default Session" if none exists. Idempotent — safe to call on every page load.
    """
    existing = (
        await db.execute(
            select(LabelSession)
            .where(LabelSession.sensor_id == sensor_id)
            .order_by(LabelSession.id)
            .limit(1)
        )
    ).scalar_one_or_none()
    if existing:
        return ok({"id": existing.id, "sensor_id": existing.sensor_id, "name": existing.name})

    session = LabelSession(sensor_id=sensor_id, name="Default Session")
    db.add(session)
    await db.flush()
    return ok({"id": session.id, "sensor_id": session.sensor_id, "name": session.name})


@router.post("")
async def create_label(payload: LabelCreate, db: AsyncSession = Depends(get_db)):
    # Ensure session exists (auto-create if sent with negative id)
    session = (
        await db.execute(select(LabelSession).where(LabelSession.id == payload.session_id))
    ).scalar_one_or_none()
    if not session:
        return err("NOT_FOUND", "Label session not found")

    lbl = Label(
        session_id=payload.session_id,
        t_start=payload.t_start,
        t_end=payload.t_end,
        event_type=payload.event_type,
        severity=payload.severity,
        confidence=payload.confidence,
        notes=payload.notes,
    )
    db.add(lbl)
    await db.flush()
    return ok(LabelResponse.model_validate(lbl).model_dump(mode="json"))


@router.get("/{sensor_id}")
async def list_labels_for_sensor(sensor_id: int, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(Label)
        .join(LabelSession, Label.session_id == LabelSession.id)
        .where(LabelSession.sensor_id == sensor_id)
        .order_by(Label.t_start)
    )
    labels = (await db.execute(stmt)).scalars().all()
    return ok([LabelResponse.model_validate(l).model_dump(mode="json") for l in labels])


@router.put("/{label_id}")
async def update_label(label_id: int, payload: LabelUpdate, db: AsyncSession = Depends(get_db)):
    lbl = (await db.execute(select(Label).where(Label.id == label_id))).scalar_one_or_none()
    if not lbl:
        return err("NOT_FOUND", "Label not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(lbl, field, value)
    lbl.version += 1
    await db.flush()
    return ok(LabelResponse.model_validate(lbl).model_dump(mode="json"))


@router.delete("/{label_id}")
async def delete_label(label_id: int, db: AsyncSession = Depends(get_db)):
    lbl = (await db.execute(select(Label).where(Label.id == label_id))).scalar_one_or_none()
    if not lbl:
        return err("NOT_FOUND", "Label not found")
    await db.delete(lbl)
    return ok({"deleted": label_id})


@router.get("/export/{sensor_id}")
async def export_labels(sensor_id: int, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(Label)
        .join(LabelSession, Label.session_id == LabelSession.id)
        .where(LabelSession.sensor_id == sensor_id)
    )
    labels = (await db.execute(stmt)).scalars().all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "t_start", "t_end", "event_type", "severity", "confidence", "notes"])
    for l in labels:
        writer.writerow(
            [
                l.id,
                l.t_start.isoformat(),
                l.t_end.isoformat(),
                l.event_type,
                l.severity,
                l.confidence,
                l.notes or "",
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=labels_sensor_{sensor_id}.csv"},
    )
