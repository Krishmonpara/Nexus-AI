"""Initial schema — all tables from v0.1.0

Revision ID: 0001
Revises:
Create Date: 2026-04-15 00:00:00

This migration creates the complete NEXUS schema from scratch.
Running `alembic upgrade head` on a fresh DB is equivalent to
what `Base.metadata.create_all()` used to do — but now every
future change has a versioned, reversible migration.

Note: The telemetry hypertable conversion and the timescaledb
extension are intentionally left in startup.py because they
require superuser DDL that sits outside Alembic's scope.
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── users ─────────────────────────────────────────────────────────────
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=True),
        sa.Column("role", sa.String(50), nullable=False, server_default="engineer"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # ── plants ────────────────────────────────────────────────────────────
    op.create_table(
        "plants",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("industry_type", sa.String(100), nullable=True),
        sa.Column("location", sa.String(255), nullable=True),
        sa.Column("timezone", sa.String(100), nullable=True, server_default="UTC"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── assets ────────────────────────────────────────────────────────────
    op.create_table(
        "assets",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "plant_id",
            sa.Integer(),
            sa.ForeignKey("plants.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("asset_type", sa.String(100), nullable=True),
        sa.Column("model_number", sa.String(100), nullable=True),
        sa.Column("health_score", sa.Float(), nullable=False, server_default="100.0"),
        sa.Column("status", sa.String(50), nullable=False, server_default="operational"),
        sa.Column("location_x", sa.Float(), nullable=True),
        sa.Column("location_y", sa.Float(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_assets_plant_id", "assets", ["plant_id"])
    op.create_index("ix_assets_status", "assets", ["status"])

    # ── sensors ───────────────────────────────────────────────────────────
    op.create_table(
        "sensors",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "asset_id",
            sa.Integer(),
            sa.ForeignKey("assets.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("signal_type", sa.String(100), nullable=True),
        sa.Column("unit", sa.String(50), nullable=True),
        sa.Column("sample_rate_hz", sa.Float(), nullable=True, server_default="1.0"),
        sa.Column("min_val", sa.Float(), nullable=True),
        sa.Column("max_val", sa.Float(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_sensors_asset_id", "sensors", ["asset_id"])

    # ── telemetry (hypertable — see startup.py for create_hypertable call) ─
    op.create_table(
        "telemetry",
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("quality_flag", sa.Integer(), nullable=False, server_default="1"),
        sa.PrimaryKeyConstraint("sensor_id", "timestamp", name="pk_telemetry"),
    )
    op.create_index("ix_telemetry_sensor_id", "telemetry", ["sensor_id"])
    op.create_index("ix_telemetry_timestamp", "telemetry", ["timestamp"])

    # ── label_sessions ────────────────────────────────────────────────────
    op.create_table(
        "label_sessions",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column(
            "annotator_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── labels ────────────────────────────────────────────────────────────
    op.create_table(
        "labels",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "session_id",
            sa.Integer(),
            sa.ForeignKey("label_sessions.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("t_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("t_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("event_type", sa.String(100), nullable=True),
        sa.Column("severity", sa.String(10), nullable=True, server_default="P3"),
        sa.Column("confidence", sa.Float(), nullable=True, server_default="1.0"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── feature_sets ──────────────────────────────────────────────────────
    op.create_table(
        "feature_sets",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("config_json", sa.JSON(), nullable=True, server_default="{}"),
        sa.Column("feature_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── ml_experiments ────────────────────────────────────────────────────
    op.create_table(
        "ml_experiments",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("model_type", sa.String(100), nullable=False),
        sa.Column("dataset_ref", sa.String(255), nullable=True),
        sa.Column("hyperparams_json", sa.JSON(), nullable=True, server_default="{}"),
        sa.Column("status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # ── ml_models ─────────────────────────────────────────────────────────
    op.create_table(
        "ml_models",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "experiment_id",
            sa.Integer(),
            sa.ForeignKey("ml_experiments.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("version", sa.String(50), nullable=False, server_default="v1"),
        sa.Column("artifact_path", sa.String(500), nullable=True),
        sa.Column("metrics_json", sa.JSON(), nullable=True, server_default="{}"),
        sa.Column("is_deployed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("deployed_at", sa.DateTime(timezone=True), nullable=True),
    )

    # ── alerts ────────────────────────────────────────────────────────────
    op.create_table(
        "alerts",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "asset_id",
            sa.Integer(),
            sa.ForeignKey("assets.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
        sa.Column(
            "model_id",
            sa.Integer(),
            sa.ForeignKey("ml_models.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("severity", sa.String(10), nullable=False, server_default="P3", index=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("status", sa.String(50), nullable=False, server_default="open", index=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )

    # ── alert_rules ───────────────────────────────────────────────────────
    op.create_table(
        "alert_rules",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "sensor_id",
            sa.Integer(),
            sa.ForeignKey("sensors.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("rule_type", sa.String(100), nullable=False, server_default="threshold"),
        sa.Column("threshold_value", sa.Float(), nullable=False),
        sa.Column("comparison_op", sa.String(10), nullable=False, server_default=">"),
        sa.Column("severity", sa.String(10), nullable=False, server_default="P3"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
    )


def downgrade() -> None:
    # Drop in reverse dependency order
    op.drop_table("alert_rules")
    op.drop_table("alerts")
    op.drop_table("ml_models")
    op.drop_table("ml_experiments")
    op.drop_table("feature_sets")
    op.drop_table("labels")
    op.drop_table("label_sessions")
    op.drop_table("telemetry")
    op.drop_table("sensors")
    op.drop_table("assets")
    op.drop_table("plants")
    op.drop_table("users")
