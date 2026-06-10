import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.models.alert import Alert, AlertRule
from app.models.asset import Asset
from app.models.sensor import Sensor
from app.schemas.alert import AlertResponse, AlertRuleCreate
from app.schemas.common import err, ok

# In-memory narrative cache  {alert_id: narrative_dict}
_narrative_cache: dict[int, dict] = {}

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


@router.post("/{alert_id}/resolve")
async def resolve_alert(alert_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(
        update(Alert)
        .where(Alert.id == alert_id)
        .values(status="resolved", resolved_at=datetime.now(timezone.utc))
    )
    return ok({"resolved": alert_id})


@router.post("/{alert_id}/narrative")
async def generate_narrative(alert_id: int, db: AsyncSession = Depends(get_db)):
    """Generate a Claude-powered anomaly narrative for a P1 or P2 alert.

    Returns
    ───────
    {
      alert_id,
      root_cause:       string — likely cause hypothesis,
      impact:           string — affected systems / downstream risk,
      recommended_actions: list[str],
      urgency:          "immediate" | "high" | "medium",
      generated_at:     ISO-8601 string,
      mock:             bool,
    }

    Results are cached in-process (restart clears cache).
    """
    # Return cached result if available
    if alert_id in _narrative_cache:
        return ok(_narrative_cache[alert_id])

    alert = (await db.execute(select(Alert).where(Alert.id == alert_id))).scalar_one_or_none()
    if not alert:
        return err("NOT_FOUND", "Alert not found")

    # Gather context: asset info + sensor stats for the alert window
    asset = (await db.execute(select(Asset).where(Asset.id == alert.asset_id))).scalar_one_or_none()
    asset_ctx = (
        {"id": asset.id, "name": asset.name, "type": asset.asset_type, "health_score": asset.health_score, "status": asset.status}
        if asset else {"id": alert.asset_id}
    )

    sensor_ctx: dict | None = None
    if alert.sensor_id:
        sensor = (await db.execute(select(Sensor).where(Sensor.id == alert.sensor_id))).scalar_one_or_none()
        since = alert.created_at - timedelta(minutes=30) if alert.created_at else datetime.now(timezone.utc) - timedelta(hours=1)
        stats_row = (
            await db.execute(
                text(
                    "SELECT AVG(value), STDDEV(value), MIN(value), MAX(value), COUNT(*) "
                    "FROM telemetry WHERE sensor_id = :sid AND timestamp >= :since"
                ),
                {"sid": alert.sensor_id, "since": since},
            )
        ).fetchone()
        sensor_ctx = {
            "id":          alert.sensor_id,
            "name":        sensor.name if sensor else f"sensor_{alert.sensor_id}",
            "signal_type": sensor.signal_type if sensor else "unknown",
            "unit":        sensor.unit if sensor else "",
            "stats": {
                "mean": round(float(stats_row[0]), 4) if stats_row and stats_row[0] else None,
                "std":  round(float(stats_row[1] or 0), 4) if stats_row else None,
                "min":  round(float(stats_row[2]), 4) if stats_row and stats_row[2] else None,
                "max":  round(float(stats_row[3]), 4) if stats_row and stats_row[3] else None,
                "n":    int(stats_row[4]) if stats_row else 0,
            } if stats_row else None,
        }

    now = datetime.now(timezone.utc)

    # ── Attempt Claude generation ──────────────────────────────────────────
    if settings.ANTHROPIC_API_KEY:
        try:
            import anthropic
            client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)

            prompt = f"""You are an industrial reliability engineer AI.
Analyse the following alert and produce a concise JSON anomaly report.

ALERT:
  id:        {alert.id}
  severity:  {alert.severity}
  title:     {alert.title}
  message:   {alert.message}
  status:    {alert.status}
  created_at:{alert.created_at}

ASSET:
{json.dumps(asset_ctx, indent=2)}

SENSOR (if available):
{json.dumps(sensor_ctx, indent=2) if sensor_ctx else "N/A"}

Respond ONLY with valid JSON matching exactly this schema:
{{
  "root_cause": "<1-2 sentence hypothesis>",
  "impact": "<affected systems or downstream risk>",
  "recommended_actions": ["<action 1>", "<action 2>", "<action 3>"],
  "urgency": "<immediate|high|medium>"
}}"""

            resp = client.messages.create(
                model=settings.CLAUDE_MODEL,
                max_tokens=512,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = "".join(b.text for b in resp.content if hasattr(b, "text")).strip()
            # Strip markdown code fences if present
            if raw.startswith("```"):
                raw = "\n".join(raw.split("\n")[1:])
            if raw.endswith("```"):
                raw = "\n".join(raw.split("\n")[:-1])
            parsed = json.loads(raw)
            narrative = {
                "alert_id":            alert_id,
                "root_cause":          parsed.get("root_cause", ""),
                "impact":              parsed.get("impact", ""),
                "recommended_actions": parsed.get("recommended_actions", []),
                "urgency":             parsed.get("urgency", "medium"),
                "generated_at":        now.isoformat(),
                "mock":                False,
            }
            _narrative_cache[alert_id] = narrative
            return ok(narrative)
        except Exception:
            pass  # fall through to mock

    # ── Deterministic mock (no API key or Claude error) ────────────────────
    sev = alert.severity
    urgency = "immediate" if sev == "P1" else "high" if sev == "P2" else "medium"
    narrative = {
        "alert_id":   alert_id,
        "root_cause": (
            f"Sensor reading on asset '{asset_ctx.get('name', alert.asset_id)}' exceeded "
            f"configured threshold, indicating potential mechanical stress or sensor drift. "
            f"The alert ({sev}) was triggered by the automated rule engine."
        ),
        "impact": (
            f"Asset #{alert.asset_id} health may continue to degrade if unaddressed. "
            "Adjacent systems in the same production line could be affected."
        ),
        "recommended_actions": [
            f"Dispatch maintenance team to inspect asset #{alert.asset_id} immediately." if sev == "P1" else f"Schedule inspection of asset #{alert.asset_id} within 4 hours.",
            "Review sensor calibration logs for the last 24 h.",
            "Check for correlated anomalies on neighbouring sensors of the same asset.",
        ],
        "urgency":      urgency,
        "generated_at": now.isoformat(),
        "mock":         True,
    }
    _narrative_cache[alert_id] = narrative
    return ok(narrative)
