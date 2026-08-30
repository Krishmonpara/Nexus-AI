"""Add agent_briefs table

Revision ID: 0003
Revises: 0002
Create Date: 2026-07-22 00:00:00

Changes
───────
- New table agent_briefs: output of the autonomous Fleet Intelligence agent
  (Celery beat task `nexus.generate_fleet_brief`). Stores the generated brief
  plus full observability — tool-call trace, token usage, estimated cost,
  latency, grounded/degraded flags, and a terminal status (including
  skipped_budget when the daily spend circuit-breaker trips).
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agent_briefs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("scope", sa.String(length=32), nullable=False, server_default="fleet"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="ok"),
        sa.Column("brief", sa.Text(), nullable=False, server_default=""),
        sa.Column("grounded", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("model", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("input_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("output_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cost_usd", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("latency_ms", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("tool_calls_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_agent_briefs_created_at", "agent_briefs", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_agent_briefs_created_at", table_name="agent_briefs")
    op.drop_table("agent_briefs")
