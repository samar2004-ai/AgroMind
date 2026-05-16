"""Evaluate saved safe models on a provided dataset."""
import argparse
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, f1_score, recall_score

from config import FEATURES, MODELS_DIR, REPORTS_DIR, TARGET


def main():
    parser = argparse.ArgumentParser(description="Evaluate safe models")
    parser.add_argument("--dataset", required=True, type=str)
    args = parser.parse_args()

    dataset_path = Path(args.dataset).resolve()
    if not dataset_path.exists():
        raise FileNotFoundError(f"Dataset not found: {dataset_path}")

    rf = joblib.load(MODELS_DIR / "health_rf_safe.pkl")
    iso = joblib.load(MODELS_DIR / "health_iso_safe.pkl")
    imputer = joblib.load(MODELS_DIR / "health_imputer_safe.pkl")

    df = pd.read_csv(dataset_path)
    x = imputer.transform(df[FEATURES])
    y = df[TARGET].astype(str)

    y_pred = rf.predict(x)
    result = {
        "dataset": str(dataset_path),
        "rows": int(len(df)),
        "rf": {
            "accuracy": float(accuracy_score(y, y_pred)),
            "f1_macro": float(f1_score(y, y_pred, average="macro")),
            "recall_macro": float(recall_score(y, y_pred, average="macro")),
            "classification_report": classification_report(y, y_pred, output_dict=True),
        },
        "isolation_forest": {
            "anomaly_rate": float((iso.predict(x) == -1).mean()),
        },
    }

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(REPORTS_DIR / "evaluation_safe.json", "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print("Evaluation complete")
    print(json.dumps({
        "accuracy": result["rf"]["accuracy"],
        "f1_macro": result["rf"]["f1_macro"],
        "recall_macro": result["rf"]["recall_macro"],
    }, indent=2))


if __name__ == "__main__":
    main()
