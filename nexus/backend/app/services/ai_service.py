"""AI query service: builds context, calls Claude, falls back to mock."""
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.plant import Plant
from app.models.sensor import Sensor

SYSTEM_PROMPT = """You are NEXUS Intelligence, an AI analyst embedded in an industrial telemetry
platform. You have access to structured context about plant assets, sensor health,
recent telemetry statistics, and alert history. Answer the user's question using
only the provided context. Be precise and quantitative. Format responses with
clear sections. If you reference a specific asset or sensor, always include its ID.
If the question requires data you don't have in context, say so explicitly.
Never invent sensor readings or alert data. Output structured JSON when the user
asks for tabular data."""


class AIService:
    @staticmethod
    async def build_context(db: AsyncSession) -> dict:
        plants = (await db.execute(select(Plant))).scalars().all()
        assets = (await db.execute(select(Asset))).scalars().all()

        # Recent alerts (last 7 days)
        since = datetime.now(timezone.utc) - timedelta(days=7)
        recent_alerts = (
            await db.execute(
                select(Alert).where(Alert.created_at >= since).order_by(Alert.created_at.desc()).limit(50)
            )
        ).scalars().all()

        # Asset health summary
        avg_health = (
            await db.execute(select(func.avg(Asset.health_score)))
        ).scalar() or 0.0

        sensor_count = (await db.execute(select(func.count(Sensor.id)))).scalar() or 0

        return {
            "plants": [
                {"id": p.id, "name": p.name, "industry_type": p.industry_type, "location": p.location}
                for p in plants
            ],
            "assets": [
                {
                    "id": a.id,
                    "name": a.name,
                    "type": a.asset_type,
                    "health_score": round(a.health_score, 1),
                    "status": a.status,
                    "plant_id": a.plant_id,
                }
                for a in assets
            ],
            "sensor_count": sensor_count,
            "avg_plant_health": round(float(avg_health), 1),
            "recent_alerts": [
                {
                    "id": al.id,
                    "asset_id": al.asset_id,
                    "severity": al.severity,
                    "title": al.title,
                    "status": al.status,
                    "created_at": al.created_at.isoformat() if al.created_at else None,
                }
                for al in recent_alerts
            ],
        }

    @staticmethod
    async def answer(db: AsyncSession, query: str) -> dict:
        context = await AIService.build_context(db)

        # If no API key, return deterministic mock
        if not settings.ANTHROPIC_API_KEY:
            return AIService._mock_answer(query, context)

        try:
            import anthropic

            client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
            user_msg = (
                f"CONTEXT (JSON):\n```json\n{json.dumps(context, default=str)}\n```\n\n"
                f"QUESTION: {query}"
            )
            resp = client.messages.create(
                model=settings.CLAUDE_MODEL,
                max_tokens=1024,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user_msg}],
            )
            text = "".join(block.text for block in resp.content if hasattr(block, "text"))
            return {
                "answer": text,
                "structured_data": None,
                "sources": ["nexus_db"],
                "mock": False,
                "timestamp": datetime.now(timezone.utc),
            }
        except Exception:
            return AIService._mock_answer(query, context)

    @staticmethod
    def _mock_answer(query: str, context: dict) -> dict:
        q_lower = query.lower()
        assets = context.get("assets", [])
        alerts = context.get("recent_alerts", [])

        if "health" in q_lower or "status" in q_lower:
            low_health = sorted(assets, key=lambda a: a["health_score"])[:5]
            lines = [
                "## Asset Health Summary",
                f"- Average plant health: **{context.get('avg_plant_health', 0)}%**",
                f"- Total assets monitored: **{len(assets)}**",
                "",
                "### Lowest 5 by health score:",
            ]
            for a in low_health:
                lines.append(f"- Asset #{a['id']} ({a['name']}): {a['health_score']}% — {a['status']}")
            return {
                "answer": "\n".join(lines),
                "structured_data": {"assets": low_health},
                "sources": ["nexus_db"],
                "mock": True,
                "timestamp": datetime.now(timezone.utc),
            }

        if "alert" in q_lower or "p1" in q_lower or "critical" in q_lower:
            p1 = [a for a in alerts if a["severity"] in ("P1", "P2")]
            lines = [
                f"## Critical Alerts (last 7 days): **{len(p1)}**",
                "",
            ]
            for a in p1[:10]:
                lines.append(f"- [{a['severity']}] Asset #{a['asset_id']}: {a['title']} — {a['status']}")
            if not p1:
                lines.append("No P1/P2 alerts in the last week. All systems nominal.")
            return {
                "answer": "\n".join(lines),
                "structured_data": {"alerts": p1},
                "sources": ["nexus_db"],
                "mock": True,
                "timestamp": datetime.now(timezone.utc),
            }

        # Generic fallback
        return {
            "answer": (
                f"I'm NEXUS Intelligence. Your query: '{query}'.\n\n"
                f"Current state: {len(assets)} assets, {context.get('sensor_count', 0)} sensors, "
                f"{len(alerts)} recent alerts. Average plant health: {context.get('avg_plant_health', 0)}%.\n\n"
                "_Note: Claude API key not configured — this is a deterministic mock response. "
                "Set ANTHROPIC_API_KEY in .env to enable full AI reasoning._"
            ),
            "structured_data": None,
            "sources": ["nexus_db"],
            "mock": True,
            "timestamp": datetime.now(timezone.utc),
        }
