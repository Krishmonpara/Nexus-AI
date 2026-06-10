"""Runs once on container start: create tables, enable TimescaleDB, seed data."""
import sys
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, text

from app.core.config import settings
from app.core.database import Base, SyncSessionLocal, sync_engine
from app.core.security import hash_password
from app.models.alert import Alert
from app.models.asset import Asset
from app.models.label import Label, LabelSession
from app.models.ml_experiment import MLExperiment, MLModel
from app.models.plant import Plant
from app.models.sensor import Sensor
from app.models.user import User


def wait_for_db(max_retries: int = 30) -> None:
    for attempt in range(max_retries):
        try:
            with sync_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            print(f"[startup] Database ready (attempt {attempt + 1})")
            return
        except Exception as e:  # noqa: BLE001
            print(f"[startup] Waiting for DB... ({attempt + 1}/{max_retries}) — {e}")
            time.sleep(2)
    raise RuntimeError("Database did not become ready in time")


def create_extensions_and_tables() -> None:
    # TimescaleDB extension — must exist before Alembic creates the telemetry
    # table, and before create_hypertable runs. Raw SQL because it's a
    # superuser DDL that lives outside Alembic's scope.
    with sync_engine.begin() as conn:
        try:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb"))
            print("[startup] TimescaleDB extension ensured")
        except Exception as e:  # noqa: BLE001
            print(f"[startup] TimescaleDB extension skipped: {e}")

    # Run all pending Alembic migrations (replaces bare create_all).
    # On a fresh DB this applies the initial schema; on an existing DB it
    # applies only migrations newer than the current alembic_version stamp.
    try:
        from alembic import command as alembic_command
        from alembic.config import Config as AlembicConfig

        alembic_cfg = AlembicConfig("/app/alembic.ini")
        alembic_command.upgrade(alembic_cfg, "head")
        print("[startup] Alembic migrations applied")
    except Exception as e:  # noqa: BLE001
        # Fall back to create_all so a missing alembic.ini never blocks startup.
        print(f"[startup] Alembic upgrade failed ({e}), falling back to create_all")
        Base.metadata.create_all(bind=sync_engine)
        print("[startup] Tables created via create_all fallback")

    # Convert telemetry to hypertable (idempotent — safe to call on every start).
    # Must happen AFTER the table exists (i.e. after migrations run).
    with sync_engine.begin() as conn:
        try:
            conn.execute(
                text(
                    "SELECT create_hypertable('telemetry', 'timestamp', "
                    "if_not_exists => TRUE, migrate_data => TRUE)"
                )
            )
            print("[startup] telemetry hypertable ready")
        except Exception as e:  # noqa: BLE001
            print(f"[startup] hypertable skipped: {e}")


def seed_data() -> None:
    if not settings.SEED_ON_STARTUP:
        print("[startup] SEED_ON_STARTUP disabled")
        return

    with SyncSessionLocal() as db:
        existing = db.execute(select(Plant)).scalars().first()
        if existing:
            print("[startup] seed: plants already exist, skipping")
            return

        print("[startup] seeding demo data...")

        # Users
        db.add_all([
            User(
                email="admin@nexus.io",
                hashed_password=hash_password("nexus123"),
                full_name="NEXUS Admin",
                role="admin",
            ),
            User(
                email="engineer@nexus.io",
                hashed_password=hash_password("nexus123"),
                full_name="Site Engineer",
                role="engineer",
            ),
        ])

        # Plants
        p1 = Plant(name="Lakeview Manufacturing Plant", industry_type="manufacturing",
                   location="Cleveland, OH", timezone="America/New_York")
        p2 = Plant(name="Coastal Wind Farm", industry_type="energy",
                   location="San Luis Obispo, CA", timezone="America/Los_Angeles")
        db.add_all([p1, p2])
        db.flush()

        asset_specs_p1 = [
            ("Turbine A1", "turbine", "GE-T500", 94.2, "operational", 80, 120),
            ("Turbine A2", "turbine", "GE-T500", 87.5, "operational", 160, 120),
            ("Compressor B1", "compressor", "Siemens-C200", 72.1, "degraded", 240, 120),
            ("Compressor B2", "compressor", "Siemens-C200", 96.4, "operational", 320, 120),
            ("Motor M1", "motor", "ABB-M800", 88.9, "operational", 80, 240),
            ("Motor M2", "motor", "ABB-M800", 34.2, "fault", 160, 240),
            ("Pump P1", "pump", "Grundfos-X9", 92.3, "operational", 240, 240),
            ("Pump P2", "pump", "Grundfos-X9", 78.4, "operational", 320, 240),
        ]
        asset_specs_p2 = [
            ("Wind Turbine W1", "turbine", "Vestas-V150", 91.7, "operational", 80, 120),
            ("Wind Turbine W2", "turbine", "Vestas-V150", 85.0, "operational", 160, 120),
            ("Wind Turbine W3", "turbine", "Vestas-V150", 69.3, "degraded", 240, 120),
            ("Wind Turbine W4", "turbine", "Vestas-V150", 97.1, "operational", 320, 120),
            ("Generator G1", "generator", "ABB-G2000", 93.5, "operational", 80, 240),
            ("Generator G2", "generator", "ABB-G2000", 45.8, "fault", 160, 240),
            ("Substation S1", "substation", "Siemens-SS1", 89.2, "operational", 240, 240),
            ("Substation S2", "substation", "Siemens-SS1", 95.6, "operational", 320, 240),
        ]

        all_assets: list[Asset] = []
        for name, typ, model, hs, stat, x, y in asset_specs_p1:
            all_assets.append(Asset(plant_id=p1.id, name=name, asset_type=typ,
                                    model_number=model, health_score=hs, status=stat,
                                    location_x=x, location_y=y))
        for name, typ, model, hs, stat, x, y in asset_specs_p2:
            all_assets.append(Asset(plant_id=p2.id, name=name, asset_type=typ,
                                    model_number=model, health_score=hs, status=stat,
                                    location_x=x, location_y=y))
        db.add_all(all_assets)
        db.flush()

        # Sensors per asset
        sensor_templates = {
            "turbine": [
                ("Vibration X", "vibration", "mm/s", 10.0, 0, 20),
                ("Vibration Y", "vibration", "mm/s", 10.0, 0, 20),
                ("Bearing Temp", "temperature", "degC", 1.0, 20, 120),
                ("Rotor Speed", "rpm", "rpm", 1.0, 0, 3600),
            ],
            "compressor": [
                ("Suction Pressure", "pressure", "bar", 1.0, 0, 15),
                ("Discharge Pressure", "pressure", "bar", 1.0, 0, 30),
                ("Motor Temp", "temperature", "degC", 1.0, 20, 150),
            ],
            "motor": [
                ("Current", "current", "A", 1.0, 0, 200),
                ("Voltage", "voltage", "V", 1.0, 380, 440),
                ("Winding Temp", "temperature", "degC", 1.0, 20, 150),
            ],
            "pump": [
                ("Flow Rate", "flow", "L/min", 1.0, 0, 500),
                ("Discharge Pressure", "pressure", "bar", 1.0, 0, 20),
                ("Vibration", "vibration", "mm/s", 10.0, 0, 15),
            ],
            "generator": [
                ("Power Output", "power", "MW", 1.0, 0, 10),
                ("Stator Temp", "temperature", "degC", 1.0, 20, 150),
                ("Frequency", "frequency", "Hz", 1.0, 59, 61),
            ],
            "substation": [
                ("Bus Voltage", "voltage", "kV", 1.0, 220, 250),
                ("Line Current", "current", "A", 1.0, 0, 2000),
            ],
        }

        all_sensors: list[Sensor] = []
        for asset in all_assets:
            templates = sensor_templates.get(asset.asset_type, sensor_templates["motor"])
            for name, signal_type, unit, rate, mn, mx in templates:
                all_sensors.append(
                    Sensor(
                        asset_id=asset.id,
                        name=name,
                        signal_type=signal_type,
                        unit=unit,
                        sample_rate_hz=rate,
                        min_val=mn,
                        max_val=mx,
                        is_active=True,
                    )
                )
        db.add_all(all_sensors)
        db.flush()

        # Seed telemetry (compact: 6 hours at 10s resolution per sensor, not 30 days)
        # This keeps startup fast while still producing visible charts.
        print(f"[startup] seeding telemetry for {len(all_sensors)} sensors...")
        import math
        import random

        now = datetime.now(timezone.utc)
        points: list[dict] = []
        for sensor in all_sensors:
            mid = (sensor.min_val + sensor.max_val) / 2
            amp = (sensor.max_val - sensor.min_val) / 6
            for i in range(6 * 60 * 6):  # 6h * 60min * 6 samples/min = 2160 pts
                t = now - timedelta(seconds=(6 * 60 * 6 - i) * 10)
                # Base sinusoid + noise + occasional spikes
                base = mid + amp * math.sin(i / 30.0)
                noise = random.gauss(0, amp * 0.15)
                spike = amp * 1.5 if (random.random() < 0.003) else 0
                v = base + noise + spike
                points.append({
                    "sensor_id": sensor.id,
                    "timestamp": t,
                    "value": max(sensor.min_val, min(sensor.max_val, v)),
                    "quality_flag": 1,
                })

        # Bulk insert via raw SQL for speed
        if points:
            chunk = 5000
            for i in range(0, len(points), chunk):
                batch = points[i:i + chunk]
                db.execute(
                    text(
                        "INSERT INTO telemetry (sensor_id, timestamp, value, quality_flag) "
                        "VALUES (:sensor_id, :timestamp, :value, :quality_flag)"
                    ),
                    batch,
                )
            print(f"[startup] inserted {len(points)} telemetry points")

        # Label sessions + labels
        for sensor in all_sensors[:10]:
            session = LabelSession(
                sensor_id=sensor.id, name=f"Session for {sensor.name}", annotator_id=1
            )
            db.add(session)
            db.flush()
            # 5 labels per session
            for j in range(5):
                t_start = now - timedelta(hours=5 - j, minutes=random.randint(0, 30))
                t_end = t_start + timedelta(minutes=random.randint(2, 10))
                db.add(
                    Label(
                        session_id=session.id,
                        t_start=t_start,
                        t_end=t_end,
                        event_type=random.choice(["fault", "degradation", "normal", "maintenance"]),
                        severity=random.choice(["P1", "P2", "P3", "P4"]),
                        confidence=round(random.uniform(0.7, 0.99), 2),
                        notes="Auto-seeded demo label",
                    )
                )

        # Pre-trained anomaly detection models (one per plant)
        for pi, plant in enumerate([p1, p2]):
            exp = MLExperiment(
                name=f"{plant.name} — Anomaly Detector",
                model_type="isolation_forest",
                dataset_ref=f"plant_{plant.id}",
                hyperparams_json={"contamination": 0.05, "n_estimators": 100},
                status="complete",
                started_at=now - timedelta(days=2),
                finished_at=now - timedelta(days=2, hours=-1),
            )
            db.add(exp)
            db.flush()
            db.add(
                MLModel(
                    experiment_id=exp.id,
                    version="v1",
                    artifact_path=f"/artifacts/plant_{plant.id}/anomaly/v1.pkl",
                    metrics_json={
                        "accuracy": 0.942,
                        "precision": 0.917,
                        "recall": 0.889,
                        "f1": 0.903,
                        "roc_auc": 0.961,
                        "confusion_matrix": [[1832, 68], [42, 178]],
                    },
                    is_deployed=True,
                    deployed_at=now - timedelta(days=1),
                )
            )

        # Historical alerts
        alert_titles = [
            ("P1", "Critical vibration anomaly detected", "Vibration exceeded 18 mm/s for 45s"),
            ("P2", "Bearing temperature rising", "Temperature trending up over 30 min"),
            ("P3", "Power output dip observed", "Output dropped 8% below baseline"),
            ("P2", "Pressure oscillation detected", "Discharge pressure unstable"),
            ("P4", "Routine inspection recommended", "Maintenance window due"),
        ]
        for i, asset in enumerate(all_assets):
            if i >= 20:
                break
            title_spec = alert_titles[i % len(alert_titles)]
            db.add(
                Alert(
                    asset_id=asset.id,
                    sensor_id=all_sensors[i % len(all_sensors)].id,
                    severity=title_spec[0],
                    title=title_spec[1],
                    message=title_spec[2],
                    status="open" if i % 3 != 0 else "resolved",
                    created_at=now - timedelta(hours=random.randint(1, 72)),
                    resolved_at=(now - timedelta(hours=random.randint(0, 20))) if i % 3 == 0 else None,
                )
            )

        db.commit()
        print("[startup] seed complete")


def main() -> None:
    wait_for_db()
    create_extensions_and_tables()
    try:
        seed_data()
    except Exception as e:  # noqa: BLE001
        print(f"[startup] seed failed (continuing): {e}", file=sys.stderr)


if __name__ == "__main__":
    main()
