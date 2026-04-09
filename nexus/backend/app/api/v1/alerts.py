from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.alert import Alert, AlertRule
from app.models.asset import Asset
from app.schemas.alert import AlertResponse, AlertRuleCreate
from app.schemas.common import err, ok

router = APIRouter()


@router.get("")
async def list_alerts(
    severity: str | None = None,
    status: str | None = None,
    plant_id: int | None = None,
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Alert).order_by(Alert.created_at.desc())
    if severity:
        stmt = stmt.where(Alert.severity == severity)
    if status:
        stmt = stmt.where(Alert.status == status)
    if plant_id:
        stmt = stmt.join(Asset, Asset.id == Alert.asset_id).where(Asset.plant_id == plant_id)
    result = await db.execute(stmt.limit(500))
    alerts = result.scalars().all()
    return ok([AlertResponse.model_validate(a).model_dump(mode="json") for a in alerts])


@router.post("/{alert_id}/resolve")
async def resolve_alert(alert_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(
        update(Alert)
        .where(Alert.id == alert_id)
        .values(status="resolved", resolved_at=datetime.now(timezone.utc))
    )
    return ok({"resolved": alert_id})


@router.post("/rules")
async def create_rule(payload: AlertRuleCreate, db: AsyncSession = Depends(get_db)):
    rule = AlertRule(**payload.model_dump())
    db.add(rule)
    await db.flush()
    return ok({
        "id": rule.id,
        "sensor_id": rule.sensor_id,
        "rule_type": rule.rule_type,
        "threshold_value": rule.threshold_value,
        "comparison_op": rule.comparison_op,
        "is_active": rule.is_active,
    })


@router.get("/rules")
async def list_rules(db: AsyncSession = Depends(get_db)):
    rules = (await db.execute(select(AlertRule))).scalars().all()
    return ok([
        {
            "id": r.id,
            "sensor_id": r.sensor_id,
            "rule_type": r.rule_type,
            "threshold_value": r.threshold_value,
            "comparison_op": r.comparison_op,
            "is_active": r.is_active,
        }
        for r in rules
    ])
