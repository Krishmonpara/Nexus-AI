import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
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
