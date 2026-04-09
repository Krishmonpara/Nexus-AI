"""Feature engineering — sliding-window statistical + spectral features.

Loads raw telemetry and labeled windows from TimescaleDB and produces a
Pandas feature matrix ready for scikit-learn / PyTorch.
"""
from __future__ import annotations

import argparse
import os
from typing import Iterable

import numpy as np
import pandas as pd
from scipy import stats
from sqlalchemy import create_engine, text


def compute_features(window: np.ndarray) -> dict[str, float]:
    """Compute all features for a single sliding window."""
    spec = np.abs(np.fft.rfft(window))
    top5 = np.sort(spec)[-5:] if spec.size >= 5 else np.zeros(5)
    hist, _ = np.histogram(window, bins=10, density=True)
    hist = hist[hist > 0]
    entropy = float(-np.sum(hist * np.log(hist + 1e-12)))

    return {
        "mean": float(np.mean(window)),
        "std": float(np.std(window)),
        "rms": float(np.sqrt(np.mean(window ** 2))),
        "peak_to_peak": float(np.max(window) - np.min(window)),
        "kurtosis": float(stats.kurtosis(window)),
        "skewness": float(stats.skew(window)),
        "zero_crossing_rate": float(((window[:-1] * window[1:]) < 0).sum() / len(window)),
        "entropy": entropy,
        "fft_peak1": float(top5[-1]),
        "fft_peak2": float(top5[-2]) if top5.size >= 2 else 0.0,
        "fft_peak3": float(top5[-3]) if top5.size >= 3 else 0.0,
        "fft_peak4": float(top5[-4]) if top5.size >= 4 else 0.0,
        "fft_peak5": float(top5[-5]) if top5.size >= 5 else 0.0,
    }


def load_telemetry(engine, sensor_id: int, t_from: str | None = None) -> pd.DataFrame:
    q = "SELECT timestamp, value FROM telemetry WHERE sensor_id = :sid"
    params: dict = {"sid": sensor_id}
    if t_from:
        q += " AND timestamp >= :tf"
        params["tf"] = t_from
    q += " ORDER BY timestamp ASC"
    with engine.connect() as conn:
        rows = conn.execute(text(q), params).fetchall()
    return pd.DataFrame(rows, columns=["timestamp", "value"])


def load_labels(engine, sensor_id: int) -> pd.DataFrame:
    q = """
        SELECT l.t_start, l.t_end, l.event_type, l.severity
        FROM labels l
        JOIN label_sessions s ON l.session_id = s.id
        WHERE s.sensor_id = :sid
        ORDER BY l.t_start
    """
    with engine.connect() as conn:
        rows = conn.execute(text(q), {"sid": sensor_id}).fetchall()
    return pd.DataFrame(rows, columns=["t_start", "t_end", "event_type", "severity"])


def label_for_window(t_center, labels: pd.DataFrame) -> str:
    if labels.empty:
        return "unlabeled"
    hits = labels[(labels["t_start"] <= t_center) & (labels["t_end"] >= t_center)]
    if hits.empty:
        return "normal"
    return str(hits.iloc[0]["event_type"])


def extract(
    sensor_id: int,
    window_size: int = 60,
    step_size: int = 30,
    t_from: str | None = None,
) -> pd.DataFrame:
    url = os.environ.get("SYNC_DATABASE_URL",
                         "postgresql://nexus:nexus_dev_password@localhost:5432/nexus")
    engine = create_engine(url)

    df = load_telemetry(engine, sensor_id, t_from)
    if df.empty or len(df) < window_size:
        return pd.DataFrame()

    labels = load_labels(engine, sensor_id)

    values = df["value"].to_numpy()
    timestamps = df["timestamp"].to_numpy()

    rows: list[dict] = []
    for start in range(0, len(values) - window_size + 1, step_size):
        window = values[start:start + window_size]
        t_center = timestamps[start + window_size // 2]
        features = compute_features(window)
        features["t_center"] = t_center
        features["label"] = label_for_window(pd.Timestamp(t_center), labels)
        rows.append(features)

    return pd.DataFrame(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sensor-id", type=int, required=True)
    parser.add_argument("--window", type=int, default=60)
    parser.add_argument("--step", type=int, default=30)
    parser.add_argument("--out", type=str, default="features.csv")
    args = parser.parse_args()

    feat = extract(args.sensor_id, args.window, args.step)
    print(f"Extracted {len(feat)} windows × {feat.shape[1]} features")
    feat.to_csv(args.out, index=False)
    print(f"Saved → {args.out}")
