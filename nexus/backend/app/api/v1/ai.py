import json
import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.models.agent_brief import AgentBrief
from app.schemas.ai import AIQueryRequest
from app.schemas.common import ok
from app.services.ai_service import AIService

router = APIRouter()

# In-memory rate limiter: per client_ip → deque of timestamps
_rate_buckets: dict[str, deque] = defaultdict(deque)
_query_history: list[dict] = []


def _check_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    bucket = _rate_buckets[client_ip]
    # Evict entries older than 60s
    while bucket and now - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= settings.RATE_LIMIT_AI_QUERIES_PER_MINUTE:
        raise HTTPException(status_code=429, detail="Rate limit exceeded (10 req/min)")
    bucket.append(now)


@router.post("/query")
async def ai_query(
    payload: AIQueryRequest, request: Request, db: AsyncSession = Depends(get_db)
):
    _check_rate_limit(request)
    result = await AIService.answer(db, payload.query)

    entry = {
        "query": payload.query,
        "answer": result["answer"][:500],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "mock": result.get("mock", False),
    }
    _query_history.append(entry)
    if len(_query_history) > 200:
        _query_history.pop(0)

    return ok(result)


@router.get("/history")
async def ai_history():
    return ok(list(reversed(_query_history[-50:])))


def _serialize_brief(b: AgentBrief) -> dict:
    return {
        "id": b.id,
        "scope": b.scope,
        "status": b.status,
        "brief": b.brief,
        "grounded": b.grounded,
        "model": b.model,
        "input_tokens": b.input_tokens,
        "output_tokens": b.output_tokens,
        "cost_usd": b.cost_usd,
        "latency_ms": b.latency_ms,
        "tool_calls": json.loads(b.tool_calls_json or "[]"),
        "created_at": b.created_at.isoformat() if b.created_at else None,
    }


@router.get("/brief")
async def ai_latest_brief(db: AsyncSession = Depends(get_db)):
    """Most recent autonomous Fleet Intelligence Brief (or null if none yet)."""
    row = (
        await db.execute(select(AgentBrief).order_by(AgentBrief.created_at.desc()).limit(1))
    ).scalar_one_or_none()
    return ok(_serialize_brief(row) if row else None)


@router.get("/briefs")
async def ai_briefs(db: AsyncSession = Depends(get_db), limit: int = 20):
    """Recent autonomous briefs, newest first — includes budget-skipped runs."""
    rows = (
        await db.execute(
            select(AgentBrief).order_by(AgentBrief.created_at.desc()).limit(min(limit, 100))
        )
    ).scalars().all()
    return ok([_serialize_brief(r) for r in rows])
