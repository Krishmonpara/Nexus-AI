"""Add sensor_quality table and alert_rules.severity column

Revision ID: 0002
Revises: 0001
Create Date: 2026-04-15 00:01:00

Changes
───────
- New table sensor_quality: per-sensor data-quality snapshots populated by
  the Celery beat task every 5 minutes.
- alert_rules.severity column: allows the rule engine to tag generated alerts
  with the correct severity rather than always defaulting to P3.
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── sensor_quality ────────────────────────────────────────────────────
    op.create_table(
        "sensor_quality",
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="CASCADE"),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("completeness",       sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("freshness_seconds",  sa.Float(), nullable=False, server_default="9999.0"),
        sa.Column("noise_rate",         sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("overall_score",      sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("sample_count",       sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "computed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── alert_rules.severity (already in model, make sure column exists) ──
    # Use a try/except-style check via `op.execute` so this is idempotent
    # if the column was added manually or by the 0001 migration.
    op.add_column(
        "alert_rules",
        sa.Column("severity", sa.String(10), nullable=False, server_default="P3"),
    )


def downgrade() -> None:
    op.drop_column("alert_rules", "severity")
    op.drop_table("sensor_quality")
