"""AI query service: Claude tool-use (function calling) agentic loop.

Architecture
────────────
When an API key is present the service runs a full tool-use loop:

  1. Send user query + tool definitions to Claude.
  2. Claude returns a tool_use block naming which DB function to call.
  3. Execute the DB function locally and feed results back as tool_result.
  4. Repeat until Claude returns a text block (final answer).
  5. Return answer + tool_call trace for frontend display.

Available tools
───────────────
  get_asset_list        — all assets with health + status
  get_fleet_kpis        — fleet OEE, MTBF, MTTR, availability
  get_asset_kpis        — single-asset OEE/MTBF/MTTR (calls kpi_service)
  get_recent_alerts     — P1/P2 alerts in the last N days
  get_sensor_stats      — mean/std/min/max for a specific sensor
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.plant import Plant
from app.models.sensor import Sensor
from app.services.kpi_service import compute_asset_kpis, compute_fleet_kpis

SYSTEM_PROMPT = """You are NEXUS Intelligence, an AI analyst embedded in an industrial telemetry
platform. You have access to structured tools that query real-time plant data.

Guidelines:
- Always call at least one tool before answering data questions.
- Be precise and quantitative. Always include asset IDs when referencing specific assets.
- Format your final answer with clear markdown sections.
- Never fabricate sensor readings or alert data.
- When the user asks for tabular data, include a markdown table.
- For health/status queries: use get_asset_list + get_fleet_kpis.
- For reliability queries: use get_asset_kpis or get_fleet_kpis.
- For alert queries: use get_recent_alerts."""

# ─────────────────────────────────────────────────────────────────────────────
# Tool definitions (Anthropic tool_use schema)
# ─────────────────────────────────────────────────────────────────────────────

TOOLS: list[dict] = [
    {
        "name": "get_asset_list",
        "description": (
            "Retrieve all assets with their health score, status, and plant assignment. "
            "Use this to answer questions about asset health, status, or counts."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "status_filter": {
                    "type": "string",
                    "description": "Optional: filter by status (operational|degraded|fault). Omit for all.",
                    "enum": ["operational", "degraded", "fault"],
                },
                "plant_id": {
                    "type": "integer",
                    "description": "Optional: filter by plant ID.",
                },
            },
            "required": [],
        },
    },
    {
        "name": "get_fleet_kpis",
        "description": (
            "Compute fleet-level OEE, availability, MTBF, MTTR, and failure event counts "
            "averaged across all assets over the last 90 days. Use for reliability and "
            "efficiency questions."
        ),
        "input_schema": {"type": "object", "properties": {}, "required": []},
    },
    {
        "name": "get_asset_kpis",
        "description": (
            "Compute OEE, availability, MTBF, MTTR, uptime/downtime, and quality for a "
            "single asset over the last 90 days."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "asset_id": {
                    "type": "integer",
                    "description": "ID of the asset to analyse.",
                },
            },
            "required": ["asset_id"],
        },
    },
    {
        "name": "get_recent_alerts",
        "description": (
            "Fetch recent failure alerts (P1/P2 by default) from the last N days. "
            "Returns title, severity, asset_id, status, and creation timestamp."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "days": {
                    "type": "integer",
                    "description": "Look-back window in days (default 7).",
                    "default": 7,
                },
                "severity": {
                    "type": "string",
                    "description": "Comma-separated severities e.g. 'P1,P2'. Default: P1,P2.",
                    "default": "P1,P2",
                },
                "status": {
                    "type": "string",
                    "description": "Alert status filter: open|resolved|all (default all).",
                    "default": "all",
                },
            },
            "required": [],
        },
    },
    {
        "name": "get_sensor_stats",
        "description": (
            "Return statistical summary (mean, std, min, max, last value, sample count) "
            "for a specific sensor over the last N hours."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "sensor_id": {
                    "type": "integer",
                    "description": "ID of the sensor.",
                },
                "hours": {
                    "type": "integer",
                    "description": "Lookback window in hours (default 1).",
                    "default": 1,
                },
            },
            "required": ["sensor_id"],
        },
    },
]


# ─────────────────────────────────────────────────────────────────────────────
# Tool executor
# ─────────────────────────────────────────────────────────────────────────────

async def _execute_tool(name: str, tool_input: dict, db: AsyncSession) -> Any:
    """Dispatch a tool call to its DB handler and return a JSON-serialisable result."""

    if name == "get_asset_list":
        stmt = select(Asset)
        if sf := tool_input.get("status_filter"):
            stmt = stmt.where(Asset.status == sf)
        if pid := tool_input.get("plant_id"):
            stmt = stmt.where(Asset.plant_id == int(pid))
        assets = (await db.execute(stmt)).scalars().all()
        return [
            {
                "id": a.id,
                "name": a.name,
                "type": a.asset_type,
                "health_score": round(a.health_score, 1),
                "status": a.status,
                "plant_id": a.plant_id,
            }
            for a in assets
        ]

    if name == "get_fleet_kpis":
        return await compute_fleet_kpis(db)

    if name == "get_asset_kpis":
        asset_id = int(tool_input["asset_id"])
        return dict(await compute_asset_kpis(asset_id, db))

    if name == "get_recent_alerts":
        days = int(tool_input.get("days", 7))
        severity_str = tool_input.get("severity", "P1,P2")
        severities = [s.strip() for s in severity_str.split(",")]
        status_filter = tool_input.get("status", "all")
        since = datetime.now(timezone.utc) - timedelta(days=days)

        stmt = (
            select(Alert)
            .where(Alert.severity.in_(severities), Alert.created_at >= since)
            .order_by(Alert.created_at.desc())
            .limit(50)
        )
        if status_filter != "all":
            stmt = stmt.where(Alert.status == status_filter)

        alerts = (await db.execute(stmt)).scalars().all()
        return [
            {
                "id": a.id,
                "asset_id": a.asset_id,
                "severity": a.severity,
                "title": a.title,
                "status": a.status,
                "created_at": a.created_at.isoformat() if a.created_at else None,
                "resolved_at": a.resolved_at.isoformat() if a.resolved_at else None,
            }
            for a in alerts
        ]

    if name == "get_sensor_stats":
        sensor_id = int(tool_input["sensor_id"])
        hours = int(tool_input.get("hours", 1))
        since = datetime.now(timezone.utc) - timedelta(hours=hours)
        row = (
            await db.execute(
                text(
                    "SELECT AVG(value), STDDEV(value), MIN(value), MAX(value), "
                    "       COUNT(*), MAX(timestamp) "
                    "FROM telemetry "
                    "WHERE sensor_id = :sid AND timestamp >= :since"
                ),
                {"sid": sensor_id, "since": since},
            )
        ).fetchone()
        if not row or row[4] == 0:
            return {"sensor_id": sensor_id, "error": "no data in window"}

        # Get last value separately
        last_row = (
            await db.execute(
                text(
                    "SELECT value FROM telemetry "
                    "WHERE sensor_id = :sid ORDER BY timestamp DESC LIMIT 1"
                ),
                {"sid": sensor_id},
            )
        ).fetchone()

        return {
            "sensor_id": sensor_id,
            "mean":        round(float(row[0]), 4),
            "std":         round(float(row[1] or 0), 4),
            "min":         round(float(row[2]), 4),
            "max":         round(float(row[3]), 4),
            "sample_count": int(row[4]),
            "last_value":  round(float(last_row[0]), 4) if last_row else None,
        }

    return {"error": f"unknown tool: {name}"}


# ─────────────────────────────────────────────────────────────────────────────
# Agentic loop
# ─────────────────────────────────────────────────────────────────────────────

async def _run_tool_use_loop(db: AsyncSession, query: str) -> dict:
    """Run the Claude tool-use agentic loop and return the final answer."""
    import anthropic

    client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
    messages: list[dict] = [{"role": "user", "content": query}]
    tool_calls_trace: list[dict] = []
    max_rounds = 5

    for _ in range(max_rounds):
        response = client.messages.create(
            model=settings.CLAUDE_MODEL,
            max_tokens=2048,
            system=SYSTEM_PROMPT,
            tools=TOOLS,
            messages=messages,
        )

        # Check stop reason
        if response.stop_reason == "end_turn":
            text = "".join(
                block.text for block in response.content if hasattr(block, "text")
            )
            return {
                "answer":         text,
                "structured_data": None,
                "sources":        [t["tool"] for t in tool_calls_trace],
                "tool_calls":     tool_calls_trace,
                "mock":           False,
                "timestamp":      datetime.now(timezone.utc).isoformat(),
            }

        if response.stop_reason != "tool_use":
            # Unexpected stop; extract text if any
            text = "".join(
                block.text for block in response.content if hasattr(block, "text")
            )
            return {
                "answer":         text or "I was unable to complete the analysis.",
                "structured_data": None,
                "sources":        [],
                "tool_calls":     tool_calls_trace,
                "mock":           False,
                "timestamp":      datetime.now(timezone.utc).isoformat(),
            }

        # Execute all tool calls in this turn
        tool_results: list[dict] = []
        for block in response.content:
            if block.type != "tool_use":
                continue
            tool_result = await _execute_tool(block.name, block.input, db)
            tool_calls_trace.append({"tool": block.name, "input": block.input, "result": tool_result})
            tool_results.append(
                {
                    "type":        "tool_result",
                    "tool_use_id": block.id,
                    "content":     json.dumps(tool_result, default=str),
                }
            )

        # Append assistant turn + tool results to message history
        messages.append({"role": "assistant", "content": response.content})
        messages.append({"role": "user", "content": tool_results})

    return {
        "answer":         "Reached maximum tool-use rounds without a final answer.",
        "structured_data": None,
        "sources":        [],
        "tool_calls":     tool_calls_trace,
        "mock":           False,
        "timestamp":      datetime.now(timezone.utc).isoformat(),
    }


# ─────────────────────────────────────────────────────────────────────────────
# Public API
# ─────────────────────────────────────────────────────────────────────────────

class AIService:
    @staticmethod
    async def answer(db: AsyncSession, query: str) -> dict:
        if not settings.ANTHROPIC_API_KEY:
            ctx = await AIService._build_mock_context(db)
            return AIService._mock_answer(query, ctx)
        try:
            return await _run_tool_use_loop(db, query)
        except Exception:
            ctx = await AIService._build_mock_context(db)
            return AIService._mock_answer(query, ctx)

    @staticmethod
    async def _build_mock_context(db: AsyncSession) -> dict:
        plants  = (await db.execute(select(Plant))).scalars().all()
        assets  = (await db.execute(select(Asset))).scalars().all()
        since   = datetime.now(timezone.utc) - timedelta(days=7)
        alerts  = (
            await db.execute(
                select(Alert)
                .where(Alert.created_at >= since)
                .order_by(Alert.created_at.desc())
                .limit(50)
            )
        ).scalars().all()
        avg_h   = (await db.execute(select(func.avg(Asset.health_score)))).scalar() or 0.0
        s_count = (await db.execute(select(func.count(Sensor.id)))).scalar() or 0
        return {
            "plants":          [{"id": p.id, "name": p.name} for p in plants],
            "assets":          [{"id": a.id, "name": a.name, "health_score": round(a.health_score, 1), "status": a.status} for a in assets],
            "sensor_count":    s_count,
            "avg_plant_health": round(float(avg_h), 1),
            "recent_alerts":   [{"id": al.id, "asset_id": al.asset_id, "severity": al.severity, "title": al.title, "status": al.status} for al in alerts],
        }

    @staticmethod
    def _mock_answer(query: str, context: dict) -> dict:
        q = query.lower()
        assets = context.get("assets", [])
        alerts = context.get("recent_alerts", [])

        if any(k in q for k in ("health", "status", "worst", "lowest")):
            low = sorted(assets, key=lambda a: a["health_score"])[:5]
            lines = [
                "## Asset Health Summary",
                f"- Average plant health: **{context.get('avg_plant_health', 0)}%**",
                f"- Total assets: **{len(assets)}**",
                "",
                "### Lowest 5 by health score:",
            ]
            for a in low:
                lines.append(f"- Asset #{a['id']} ({a['name']}): {a['health_score']}% — {a['status']}")
            return {"answer": "\n".join(lines), "structured_data": {"assets": low}, "sources": ["nexus_db"], "tool_calls": [], "mock": True, "timestamp": datetime.now(timezone.utc).isoformat()}

        if any(k in q for k in ("alert", "p1", "critical", "failure")):
            p1 = [a for a in alerts if a["severity"] in ("P1", "P2")]
            lines = [f"## Critical Alerts (last 7 days): **{len(p1)}**", ""]
            for a in p1[:10]:
                lines.append(f"- [{a['severity']}] Asset #{a['asset_id']}: {a['title']} — {a['status']}")
            if not p1:
                lines.append("No P1/P2 alerts in the last week. All systems nominal.")
            return {"answer": "\n".join(lines), "structured_data": {"alerts": p1}, "sources": ["nexus_db"], "tool_calls": [], "mock": True, "timestamp": datetime.now(timezone.utc).isoformat()}

        return {
            "answer": (
                f"I'm NEXUS Intelligence. Your query: '{query}'.\n\n"
                f"Fleet: {len(assets)} assets · {context.get('sensor_count', 0)} sensors · "
                f"{len(alerts)} recent alerts · avg health {context.get('avg_plant_health', 0)}%.\n\n"
                "_Note: Claude API key not configured — deterministic mock. "
                "Set ANTHROPIC_API_KEY to enable full tool-use reasoning._"
            ),
            "structured_data": None,
            "sources": ["nexus_db"],
            "tool_calls": [],
            "mock": True,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
