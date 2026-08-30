"""AgentBrief — output of the autonomous Fleet Intelligence agent.

Written by the `nexus.generate_fleet_brief` Celery beat task. Each row is one
unattended agent run: the generated markdown brief plus full observability
(tool-call trace, token usage, estimated cost, latency, grounded/degraded flags,
and a terminal status). The status column lets the fleet see when a run was
skipped by the budget circuit-breaker or served in a degraded/mock mode.
"""
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AgentBrief(Base):
    __tablename__ = "agent_briefs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    scope: Mapped[str] = mapped_column(String(32), default="fleet")

    # ok | ungrounded | incomplete | skipped_budget | disabled | degraded
    status: Mapped[str] = mapped_column(String(24), default="ok")

    brief: Mapped[str] = mapped_column(Text, default="")
    grounded: Mapped[bool] = mapped_column(Boolean, default=True)

    model: Mapped[str] = mapped_column(String(64), default="")
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    latency_ms: Mapped[float] = mapped_column(Float, default=0.0)

    # JSON-encoded list of {tool, input, result} — the agent's evidence trail.
    tool_calls_json: Mapped[str] = mapped_column(Text, default="[]")

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
