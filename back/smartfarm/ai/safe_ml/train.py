"""Train safe RandomForest + IsolationForest profiles."""
import argparse
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, classification_report, f1_score, recall_score
from sklearn.model_selection import train_test_split

from config import (
    DEFAULT_DATASET,
    FEATURES,
    ISO_PARAMS,
    MODELS_DIR,
    RANDOM_STATE,
    REPORTS_DIR,
    RF_PARAMS,
    TARGET,
)


def _load_dataset(dataset_path: Path) -> pd.DataFrame:
    if not dataset_path.exists():
        raise FileNotFoundError(f"Dataset not found: {dataset_path}")
    df = pd.read_csv(dataset_path)
    needed = set(FEATURES + [TARGET])
    missing = needed.difference(df.columns)
    if missing:
        raise ValueError(f"Missing required columns: {sorted(missing)}")
    return df


def _make_split(df: pd.DataFrame):
    x = df[FEATURES].copy()
    y = df[TARGET].astype(str)

    x_train, x_tmp, y_train, y_tmp = train_test_split(
        x,
        y,
        test_size=0.30,
        random_state=RANDOM_STATE,
        stratify=y,
    )
    x_val, x_test, y_val, y_test = train_test_split(
        x_tmp,
        y_tmp,
        test_size=0.50,
        random_state=RANDOM_STATE,
        stratify=y_tmp,
    )
    return x_train, x_val, x_test, y_train, y_val, y_test


def main():
    parser = argparse.ArgumentParser(description="Train safe models for AgroMind")
    parser.add_argument("--dataset", type=str, default=str(DEFAULT_DATASET))
    parser.add_argument("--sample-frac", type=float, default=1.0, help="Use small subset first (ex: 0.1)")
    args = parser.parse_args()

    dataset_path = Path(args.dataset).resolve()
    df = _load_dataset(dataset_path)

    if 0 < args.sample_frac < 1:
        df = df.sample(frac=args.sample_frac, random_state=RANDOM_STATE).reset_index(drop=True)

    x_train, x_val, x_test, y_train, y_val, y_test = _make_split(df)

    imputer = SimpleImputer(strategy="median")
    x_train_i = imputer.fit_transform(x_train)
    x_val_i = imputer.transform(x_val)
    x_test_i = imputer.transform(x_test)

    rf = RandomForestClassifier(**RF_PARAMS)
    rf.fit(x_train_i, y_train)

    y_val_pred = rf.predict(x_val_i)
    y_test_pred = rf.predict(x_test_i)

    iso = IsolationForest(**ISO_PARAMS)
    iso.fit(x_train_i)

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    joblib.dump(rf, MODELS_DIR / "health_rf_safe.pkl")
    joblib.dump(iso, MODELS_DIR / "health_iso_safe.pkl")
    joblib.dump(imputer, MODELS_DIR / "health_imputer_safe.pkl")

    metrics = {
        "dataset": str(dataset_path),
        "rows_used": int(len(df)),
        "split": {
            "train": int(len(x_train)),
            "validation": int(len(x_val)),
            "test": int(len(x_test)),
        },
        "rf": {
            "val_accuracy": float(accuracy_score(y_val, y_val_pred)),
            "val_f1_macro": float(f1_score(y_val, y_val_pred, average="macro")),
            "val_recall_macro": float(recall_score(y_val, y_val_pred, average="macro")),
            "test_accuracy": float(accuracy_score(y_test, y_test_pred)),
            "test_f1_macro": float(f1_score(y_test, y_test_pred, average="macro")),
            "test_recall_macro": float(recall_score(y_test, y_test_pred, average="macro")),
            "classification_report_test": classification_report(y_test, y_test_pred, output_dict=True),
        },
        "isolation_forest": {
            "contamination": ISO_PARAMS["contamination"],
            "predicted_anomaly_rate_test": float((iso.predict(x_test_i) == -1).mean()),
        },
        "artifacts": {
            "rf": str(MODELS_DIR / "health_rf_safe.pkl"),
            "iso": str(MODELS_DIR / "health_iso_safe.pkl"),
            "imputer": str(MODELS_DIR / "health_imputer_safe.pkl"),
        },
    }

    with open(REPORTS_DIR / "metrics_safe.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2, ensure_ascii=False)

    print("Training complete")
    print(json.dumps({
        "val_f1_macro": metrics["rf"]["val_f1_macro"],
        "test_f1_macro": metrics["rf"]["test_f1_macro"],
        "test_recall_macro": metrics["rf"]["test_recall_macro"],
    }, indent=2))


if __name__ == "__main__":
    main()
