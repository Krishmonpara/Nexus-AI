"""Autonomous background agents that run unattended on a schedule.

Fleet Intelligence Brief
────────────────────────
An agent that, with no human prompt, uses the hardened NEXUS tool-use loop
(`ai_service._run_tool_use_loop`) to survey the fleet and write a periodic brief:
what's in fault/degraded, fleet OEE, open critical alerts, and prioritized actions.

Because it spends money unattended, it ships with two governance controls that any
production autonomous agent needs:

  * Kill-switch  — settings.AGENT_BRIEF_ENABLED gates the whole thing off.
  * Budget circuit-breaker — before each run it sums today's brief costs; once they
    reach settings.AGENT_BRIEF_DAILY_USD_BUDGET it refuses to start and records a
    `skipped_budget` row instead of calling the model.

Loop-safety: Celery workers are synchronous and reuse a process across tasks, so a
module-level async engine bound to a prior event loop would raise "attached to a
different loop". This builds a throwaway async engine per run and disposes it.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.agent_brief import AgentBrief
from app.services.ai_service import AIService

logger = logging.getLogger("nexus.agent_jobs")

FLEET_BRIEF_PROMPT = (
    "Produce a concise fleet intelligence brief for the plant operations team. "
    "Use your tools to determine: (1) which assets are in a fault or degraded state, "
    "(2) the current fleet-wide OEE and availability, and (3) any open P1/P2 alerts. "
    "Then write markdown under 250 words with an '## Immediate attention' section that "
    "lists the specific asset IDs needing action and 2-3 prioritized recommendations. "
    "Only reference assets, KPIs, and alerts returned by your tools."
)


def _utc_day_start() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


async def _spent_today(db: AsyncSession) -> float:
    total = (
        await db.execute(
            select(func.coalesce(func.sum(AgentBrief.cost_usd), 0.0)).where(
                AgentBrief.created_at >= _utc_day_start()
            )
        )
    ).scalar()
    return float(total or 0.0)


async def _persist(db: AsyncSession, **fields) -> AgentBrief:
    row = AgentBrief(**fields)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def run_fleet_brief() -> dict:
    """Run one autonomous brief. Returns a small summary dict for logging/return."""
    if not settings.AGENT_BRIEF_ENABLED:
        logger.info("[fleet_brief] disabled via AGENT_BRIEF_ENABLED — skipping")
        return {"status": "disabled"}

    # Throwaway engine so the async work is safe inside the sync Celery worker.
    engine = create_async_engine(settings.DATABASE_URL, pool_pre_ping=True)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    try:
        async with session_factory() as db:
            spent = await _spent_today(db)
            budget = settings.AGENT_BRIEF_DAILY_USD_BUDGET
            if spent >= budget:
                logger.warning(
                    "[fleet_brief] daily budget tripped: $%.4f >= $%.2f — skipping run",
                    spent, budget,
                )
                row = await _persist(
                    db,
                    status="skipped_budget",
                    brief=(f"_Run skipped: today's agent spend ${spent:.4f} has reached the "
                           f"${budget:.2f} daily budget. Increase AGENT_BRIEF_DAILY_USD_BUDGET "
                           f"to resume._"),
                    grounded=True,
                )
                return {"status": "skipped_budget", "id": row.id, "spent_today": spent}

            result = await AIService.answer(db, FLEET_BRIEF_PROMPT)
            usage = result.get("usage", {})
            status = result.get("status", "ok")
            if result.get("degraded"):
                status = "degraded"

            row = await _persist(
                db,
                scope="fleet",
                status=status,
                brief=result.get("answer", ""),
                grounded=bool(result.get("grounded", True)),
                model=usage.get("model", "" if result.get("mock") else settings.CLAUDE_MODEL),
                input_tokens=int(usage.get("input_tokens", 0)),
                output_tokens=int(usage.get("output_tokens", 0)),
                cost_usd=float(usage.get("cost_usd", 0.0)),
                latency_ms=float(usage.get("latency_ms", 0.0)),
                tool_calls_json=json.dumps(result.get("tool_calls", []), default=str),
            )
            logger.info(
                "[fleet_brief] wrote brief #%d status=%s cost=$%.4f grounded=%s",
                row.id, status, row.cost_usd, row.grounded,
            )
            return {
                "status": status,
                "id": row.id,
                "cost_usd": row.cost_usd,
                "spent_today": spent + row.cost_usd,
            }
    finally:
        await engine.dispose()
