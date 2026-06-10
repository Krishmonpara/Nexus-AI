"""Model training with MLflow experiment tracking.

Supports: IsolationForest, RandomForest, XGBoost-lite (sklearn GBM).

API
───
  train(feature_csv, model_type, ...)   — original CLI-friendly entry point
  train_from_df(df, model_type, ...)    — used by Celery tasks (no disk I/O)
  _fit_and_score(X, y, model_type)      — shared core; returns (metrics, model)
"""
from __future__ import annotations

import argparse
import json
import os
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import (
    GradientBoostingClassifier,
    IsolationForest,
    RandomForestClassifier,
)
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

try:
    import mlflow
    MLFLOW_AVAILABLE = True
except ImportError:
    MLFLOW_AVAILABLE = False


# ─────────────────────────────────────────────────────────────────────────────
# Core fitting logic (shared between CSV and DataFrame entry points)
# ─────────────────────────────────────────────────────────────────────────────

def _fit_and_score(
    X_train: np.ndarray,
    X_test: np.ndarray,
    y_train: np.ndarray,
    y_test: np.ndarray,
    model_type: str,
) -> tuple[dict, Any]:
    """Fit one of the supported model types and return (metrics_dict, fitted_model)."""
    if model_type == "random_forest":
        clf = RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1)
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        proba = clf.predict_proba(X_test)[:, 1] if len(set(y_train)) > 1 else preds.astype(float)

    elif model_type in ("xgboost", "gradient_boosting"):
        clf = GradientBoostingClassifier(n_estimators=100, random_state=42)
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        proba = clf.predict_proba(X_test)[:, 1] if len(set(y_train)) > 1 else preds.astype(float)

    elif model_type == "isolation_forest":
        clf = IsolationForest(contamination=0.05, random_state=42)
        clf.fit(X_train)
        raw = clf.predict(X_test)          # -1 = anomaly, +1 = normal
        preds = (raw == -1).astype(int)
        proba = -clf.score_samples(X_test) # higher → more anomalous

    else:
        raise ValueError(
            f"Unsupported model_type '{model_type}'. "
            "Choose: random_forest | xgboost | isolation_forest"
        )

    metrics: dict = {
        "accuracy":         float(accuracy_score(y_test, preds)),
        "precision":        float(precision_score(y_test, preds, zero_division=0)),
        "recall":           float(recall_score(y_test, preds, zero_division=0)),
        "f1":               float(f1_score(y_test, preds, zero_division=0)),
        "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
        "n_train":          int(len(X_train)),
        "n_test":           int(len(X_test)),
    }
    try:
        metrics["roc_auc"] = float(roc_auc_score(y_test, proba))
    except ValueError:
        metrics["roc_auc"] = None

    # Feature importance (RandomForest / GBM only)
    if hasattr(clf, "feature_importances_"):
        metrics["feature_importances"] = clf.feature_importances_.tolist()

    return metrics, clf


def _log_to_mlflow(
    metrics: dict,
    model_type: str,
    n_features: int,
    val_split: float,
    experiment_name: str,
) -> None:
    if not MLFLOW_AVAILABLE:
        return
    uri = os.environ.get("MLFLOW_TRACKING_URI", "http://localhost:5001")
    mlflow.set_tracking_uri(uri)
    mlflow.set_experiment(experiment_name)
    with mlflow.start_run():
        mlflow.log_param("model_type", model_type)
        mlflow.log_param("val_split", val_split)
        mlflow.log_param("n_features", n_features)
        for k, v in metrics.items():
            if isinstance(v, (int, float)) and v is not None:
                mlflow.log_metric(k, v)
    print(f"[mlflow] logged run → {uri}/experiments/{experiment_name}")


# ─────────────────────────────────────────────────────────────────────────────
# Public entry points
# ─────────────────────────────────────────────────────────────────────────────

def train_from_df(
    df: pd.DataFrame,
    model_type: str = "random_forest",
    val_split: float = 0.2,
    experiment_name: str = "nexus-default",
) -> dict:
    """Train directly from a Pandas DataFrame — used by Celery tasks.

    The DataFrame must contain a 'label' column where values 'fault' and
    'degradation' are treated as positive (anomaly) class.
    """
    if "label" not in df.columns:
        raise ValueError("DataFrame must contain a 'label' column")

    y = (df["label"].isin(["fault", "degradation"])).astype(int).to_numpy()
    drop_cols = [c for c in ("label", "t_center") if c in df.columns]
    X = df.drop(columns=drop_cols).to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=val_split, random_state=42,
        stratify=y if len(set(y)) > 1 else None,
    )

    metrics, _ = _fit_and_score(X_train, X_test, y_train, y_test, model_type)
    _log_to_mlflow(metrics, model_type, X.shape[1], val_split, experiment_name)
    print(json.dumps({k: v for k, v in metrics.items() if k != "feature_importances"}, indent=2))
    return metrics


def train(
    feature_csv: str,
    model_type: str = "random_forest",
    val_split: float = 0.2,
    experiment_name: str = "nexus-default",
) -> dict:
    """Train from a CSV file on disk — original CLI entry point."""
    df = pd.read_csv(feature_csv)
    return train_from_df(df, model_type=model_type, val_split=val_split,
                         experiment_name=experiment_name)


# ─────────────────────────────────────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train an anomaly detection model")
    parser.add_argument("--features", type=str, required=True, help="Path to feature CSV")
    parser.add_argument("--model",    type=str, default="random_forest",
                        choices=["random_forest", "xgboost", "isolation_forest"])
    parser.add_argument("--val-split", type=float, default=0.2)
    parser.add_argument("--experiment", type=str, default="nexus-cli")
    args = parser.parse_args()
    train(args.features, args.model, args.val_split, args.experiment)
