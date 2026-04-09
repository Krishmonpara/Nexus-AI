"""Model training with MLflow experiment tracking.

Supports: IsolationForest, RandomForest, XGBoost-lite (sklearn GBM).
LSTM training is scaffolded but runs only if torch is installed.
"""
from __future__ import annotations

import argparse
import json
import os
from datetime import datetime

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
    import mlflow  # noqa: F401
    MLFLOW_AVAILABLE = True
except ImportError:
    MLFLOW_AVAILABLE = False


def train(
    feature_csv: str,
    model_type: str = "random_forest",
    val_split: float = 0.2,
    experiment_name: str = "nexus-default",
) -> dict:
    df = pd.read_csv(feature_csv)
    if "label" not in df.columns:
        raise ValueError("feature CSV must contain a 'label' column")

    # Convert labels to binary: anomaly vs normal
    y = (df["label"].isin(["fault", "degradation"])).astype(int).to_numpy()
    drop_cols = [c for c in ("label", "t_center") if c in df.columns]
    X = df.drop(columns=drop_cols).to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=val_split, random_state=42, stratify=y if len(set(y)) > 1 else None
    )

    if model_type == "random_forest":
        model = RandomForestClassifier(n_estimators=100, random_state=42)
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        proba = model.predict_proba(X_test)[:, 1] if len(set(y_train)) > 1 else preds
    elif model_type == "xgboost":
        model = GradientBoostingClassifier(n_estimators=100, random_state=42)
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        proba = model.predict_proba(X_test)[:, 1] if len(set(y_train)) > 1 else preds
    elif model_type == "isolation_forest":
        model = IsolationForest(contamination=0.05, random_state=42)
        model.fit(X_train)
        raw = model.predict(X_test)  # -1 anomaly, 1 normal
        preds = (raw == -1).astype(int)
        proba = -model.score_samples(X_test)
    else:
        raise ValueError(f"Unsupported model_type: {model_type}")

    metrics = {
        "accuracy": float(accuracy_score(y_test, preds)),
        "precision": float(precision_score(y_test, preds, zero_division=0)),
        "recall": float(recall_score(y_test, preds, zero_division=0)),
        "f1": float(f1_score(y_test, preds, zero_division=0)),
        "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
    }
    try:
        metrics["roc_auc"] = float(roc_auc_score(y_test, proba))
    except ValueError:
        metrics["roc_auc"] = None

    print(json.dumps(metrics, indent=2))

    if MLFLOW_AVAILABLE:
        uri = os.environ.get("MLFLOW_TRACKING_URI", "http://localhost:5001")
        import mlflow
        mlflow.set_tracking_uri(uri)
        mlflow.set_experiment(experiment_name)
        with mlflow.start_run():
            mlflow.log_param("model_type", model_type)
            mlflow.log_param("val_split", val_split)
            mlflow.log_param("n_features", X.shape[1])
            for k, v in metrics.items():
                if isinstance(v, (int, float)):
                    mlflow.log_metric(k, v)
        print(f"Logged to MLflow: {uri}")

    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--features", type=str, required=True)
    parser.add_argument("--model", type=str, default="random_forest")
    parser.add_argument("--val-split", type=float, default=0.2)
    args = parser.parse_args()
    train(args.features, args.model, args.val_split)
