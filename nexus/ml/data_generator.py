"""Synthetic industrial sensor data generator.

Produces 30 days of realistic sensor data at 1s resolution for turbines,
compressors, motors, and power output. Writes directly into TimescaleDB.

Usage:
    python ml/data_generator.py --days 30 --rate 1

Environment:
    SYNC_DATABASE_URL   e.g. postgresql://nexus:pw@localhost:5432/nexus
"""
from __future__ import annotations

import argparse
import math
import os
import random
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import numpy as np
from sqlalchemy import create_engine, text


@dataclass
class SensorSpec:
    sensor_id: int
    kind: str  # vibration | pressure | temperature | power
    mean: float
    amp: float
    noise: float


def turbine_vibration(n: int, mean: float, amp: float, noise: float) -> np.ndarray:
    """10 Hz fundamental + 2× and 3× harmonics + random bearing-fault spikes."""
    t = np.arange(n) / 1.0
    base = amp * (np.sin(2 * math.pi * 10 * t)
                  + 0.5 * np.sin(2 * math.pi * 20 * t)
                  + 0.25 * np.sin(2 * math.pi * 30 * t))
    values = mean + base + np.random.normal(0, noise, n)
    # Inject bearing fault spikes ~ every 1% of samples
    fault_idx = np.random.choice(n, size=max(1, n // 100), replace=False)
    values[fault_idx] += np.random.uniform(amp * 2, amp * 4, fault_idx.size)
    return values


def compressor_pressure(n: int, mean: float, amp: float, noise: float) -> np.ndarray:
    """Slow sinusoid + occasional step changes + noise."""
    t = np.arange(n)
    base = amp * np.sin(2 * math.pi * t / (n / 20))  # 20 cycles across window
    steps = np.zeros(n)
    for _ in range(max(1, n // 3600)):
        idx = random.randint(0, n - 1)
        steps[idx:] += random.uniform(-amp * 0.3, amp * 0.3)
    return mean + base + steps + np.random.normal(0, noise, n)


def motor_temperature(n: int, mean: float, amp: float, noise: float) -> np.ndarray:
    """Gradual rise → plateau → cooling cycles (sawtooth warmup/cooldown)."""
    cycle_len = 3600  # 1 hour thermal cycle
    t = np.arange(n)
    phase = (t % cycle_len) / cycle_len
    # Warm up for 70% of cycle, plateau, cool down
    ramp = np.where(phase < 0.7, phase / 0.7,
                    np.where(phase < 0.85, 1.0, 1.0 - (phase - 0.85) / 0.15))
    values = mean + amp * ramp + np.random.normal(0, noise, n)
    return values


def power_output(n: int, mean: float, amp: float, noise: float) -> np.ndarray:
    """Daily demand curve + random outages."""
    t = np.arange(n)
    day_seconds = 86400
    daily = amp * (0.5 + 0.5 * np.sin(2 * math.pi * (t % day_seconds) / day_seconds - math.pi / 2))
    values = mean + daily + np.random.normal(0, noise, n)
    # 3 random outages
    for _ in range(3):
        start = random.randint(0, n - 100)
        dur = random.randint(60, 300)
        values[start:start + dur] *= 0.1
    return values


GENERATORS = {
    "vibration": turbine_vibration,
    "pressure": compressor_pressure,
    "temperature": motor_temperature,
    "power": power_output,
}


def generate_sensor_series(spec: SensorSpec, n: int) -> np.ndarray:
    fn = GENERATORS.get(spec.kind, turbine_vibration)
    return fn(n, spec.mean, spec.amp, spec.noise)


def run(days: int = 30, rate_hz: int = 1, chunk_size: int = 10000) -> None:
    url = os.environ.get("SYNC_DATABASE_URL",
                         "postgresql://nexus:nexus_dev_password@localhost:5432/nexus")
    engine = create_engine(url)

    with engine.connect() as conn:
        sensors = conn.execute(
            text("SELECT id, signal_type, min_val, max_val FROM sensors WHERE is_active=true")
        ).fetchall()

        if not sensors:
            print("No sensors found. Seed your DB first.")
            return

        specs: list[SensorSpec] = []
        for s in sensors:
            mean = (s[2] + s[3]) / 2
            amp = (s[3] - s[2]) / 4
            noise = amp * 0.1
            kind = "vibration" if "vibration" in s[1] else \
                   "pressure" if "pressure" in s[1] else \
                   "temperature" if "temp" in s[1] else \
                   "power" if "power" in s[1] else "vibration"
            specs.append(SensorSpec(sensor_id=s[0], kind=kind, mean=mean, amp=amp, noise=noise))

        n = days * 86400 * rate_hz
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=days)

        print(f"Generating {n} points × {len(specs)} sensors = {n * len(specs)} total")

        for spec in specs:
            print(f"  → sensor {spec.sensor_id} ({spec.kind})")
            series = generate_sensor_series(spec, n)
            batch: list[dict] = []
            for i, v in enumerate(series):
                batch.append({
                    "sensor_id": spec.sensor_id,
                    "timestamp": start + timedelta(seconds=i / rate_hz),
                    "value": float(v),
                    "quality_flag": 1,
                })
                if len(batch) >= chunk_size:
                    conn.execute(
                        text(
                            "INSERT INTO telemetry (sensor_id, timestamp, value, quality_flag) "
                            "VALUES (:sensor_id, :timestamp, :value, :quality_flag)"
                        ),
                        batch,
                    )
                    batch.clear()
            if batch:
                conn.execute(
                    text(
                        "INSERT INTO telemetry (sensor_id, timestamp, value, quality_flag) "
                        "VALUES (:sensor_id, :timestamp, :value, :quality_flag)"
                    ),
                    batch,
                )
        conn.commit()
        print("Done.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--rate", type=int, default=1, help="sample rate in Hz")
    args = parser.parse_args()
    run(days=args.days, rate_hz=args.rate)
