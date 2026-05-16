from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split


FEATURES = [
    "temperature",
    "humidity",
    "soilHumidity",
    "soilTemperature",
    "soilEC",
    "light",
    "ppm",
]
TARGET = "target"
LABELS_ORDER = ["NORMAL", "WARNING", "CRITICAL"]


@dataclass
class Paths:
    root: Path
    source_dataset: Path
    output_dataset: Path
    output_model: Path
    output_csv: Path
    output_png: Path
    output_report_txt: Path
    output_report_json: Path
    backup_model: Path


def build_paths() -> Paths:
    root = Path(__file__).resolve().parents[1]
    dataset_dir = root / "ai" / "datasets" / "generated"
    models_dir = root / "ai" / "models"
    image_dir = root / "docs" / "images"
    report_dir = root / "docs" / "ai"

    dataset_dir.mkdir(parents=True, exist_ok=True)
    models_dir.mkdir(parents=True, exist_ok=True)
    image_dir.mkdir(parents=True, exist_ok=True)
    report_dir.mkdir(parents=True, exist_ok=True)

    return Paths(
        root=root,
        source_dataset=dataset_dir / "health_training_data.csv",
        output_dataset=dataset_dir / "health_training_data_realistic.csv",
        output_model=models_dir / "health_rf_model.pkl",
        output_csv=image_dir / "figure_confusion_matrix_health_rf_realistic.csv",
        output_png=image_dir / "figure_confusion_matrix_health_rf_realistic.png",
        output_report_txt=report_dir / "health_rf_realistic_report.txt",
        output_report_json=report_dir / "health_rf_realistic_metrics.json",
        backup_model=models_dir / "health_rf_model_backup_before_realistic.pkl",
    )


def _clip_df(df: pd.DataFrame) -> pd.DataFrame:
    # Keep synthetic values in physical ranges compatible with IoT readings.
    bounds = {
        "temperature": (5.0, 60.0),
        "humidity": (0.0, 100.0),
        "soilHumidity": (0.0, 100.0),
        "soilTemperature": (0.0, 60.0),
        "soilEC": (0.1, 7.0),
        "light": (0.0, 120000.0),
        "ppm": (250.0, 3000.0),
    }
    for col, (mn, mx) in bounds.items():
        df[col] = df[col].clip(lower=mn, upper=mx)
    return df


def _generate_cluster(label: str, n_samples: int, rng: np.random.Generator) -> pd.DataFrame:
    if label == "NORMAL":
        mean = [22, 68, 72, 20, 1.2, 32000, 480]
        std = [2.5, 7, 7, 2.5, 0.30, 7000, 100]
    elif label == "WARNING":
        mean = [34, 42, 42, 30, 2.8, 48000, 950]
        std = [3.0, 8, 8, 3.0, 0.40, 10000, 150]
    elif label == "CRITICAL":
        mean = [40, 25, 22, 37, 4.2, 65000, 1600]
        std = [3.5, 8, 8, 3.5, 0.55, 12000, 200]
    else:
        raise ValueError(f"Unknown label: {label}")

    samples = rng.normal(loc=mean, scale=std, size=(n_samples, len(FEATURES)))
    df = pd.DataFrame(samples, columns=FEATURES)

    # Soil temperature has inertia around air temperature.
    soil_offset = rng.normal(loc=-2.8, scale=1.2, size=n_samples)
    df["soilTemperature"] = df["temperature"] + soil_offset

    jitter = rng.normal(loc=0.0, scale=0.05, size=(n_samples, len(FEATURES)))
    df[FEATURES] = df[FEATURES] * (1 + jitter)

    # Keep a small set of borderline samples.
    border_count = max(1, int(n_samples * 0.03))
    border_idx = rng.choice(df.index.to_numpy(), size=border_count, replace=False)
    mix_target = {
        "NORMAL": np.array([26, 58, 60, 24, 1.8, 40000, 680]),
        "WARNING": np.array([36, 36, 36, 32, 3.2, 55000, 1100]),
        "CRITICAL": np.array([38, 30, 28, 35, 3.8, 60000, 1350]),
    }[label]
    df.loc[border_idx, FEATURES] = (
        0.5 * df.loc[border_idx, FEATURES].to_numpy() + 0.5 * mix_target
    )

    df = _clip_df(df)
    df[TARGET] = label
    return df


def generate_realistic_dataset(seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    class_counts = {"NORMAL": 1800, "WARNING": 1400, "CRITICAL": 1600}
    blocks = [_generate_cluster(label, count, rng) for label, count in class_counts.items()]
    df = pd.concat(blocks, ignore_index=True)
    df = df.sample(frac=1.0, random_state=seed).reset_index(drop=True)
    return df


def validate_dataset(df: pd.DataFrame) -> None:
    missing = [c for c in FEATURES + [TARGET] if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    # Quick leakage guard.
    suspicious = {
        "status",
        "state",
        "zone_status",
        "label",
        "class",
        "prediction",
        "target_encoded",
    }
    found = [c for c in df.columns if c.lower() in suspicious and c != TARGET]
    if found:
        raise ValueError(f"Potential leakage columns found: {found}")


def export_confusion_matrix_png(cm: np.ndarray, labels: list[str], output_png: Path) -> str:
    try:
        import matplotlib.pyplot as plt
        import seaborn as sns

        plt.figure(figsize=(7, 5))
        sns.heatmap(
            cm,
            annot=True,
            fmt="d",
            cmap="YlGnBu",
            xticklabels=labels,
            yticklabels=labels,
        )
        plt.title("Matrice de confusion - RandomForest (realistic)")
        plt.xlabel("Classe predite")
        plt.ylabel("Classe reelle")
        plt.tight_layout()
        plt.savefig(output_png, dpi=220)
        plt.close()
        return f"[OK] PNG exported: {output_png}"
    except Exception as exc:  # pragma: no cover
        return f"[WARN] PNG export skipped ({exc})"


def main() -> None:
    paths = build_paths()
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

    df_realistic = generate_realistic_dataset(seed=42)
    validate_dataset(df_realistic)
    df_realistic.to_csv(paths.output_dataset, index=False)

    x = df_realistic[FEATURES]
    y = df_realistic[TARGET]

    x_train, x_test, y_train, y_test = train_test_split(
        x, y, test_size=0.2, random_state=42, stratify=y
    )

    model = RandomForestClassifier(
        n_estimators=220,
        max_depth=11,
        min_samples_split=8,
        min_samples_leaf=4,
        max_features="sqrt",
        random_state=42,
        n_jobs=1,
    )
    model.fit(x_train, y_train)
    y_pred = model.predict(x_test)

    cm = confusion_matrix(y_test, y_pred, labels=LABELS_ORDER)
    cm_df = pd.DataFrame(cm, index=LABELS_ORDER, columns=LABELS_ORDER)
    cm_df.to_csv(paths.output_csv, index=True)

    report_text = classification_report(y_test, y_pred, labels=LABELS_ORDER, zero_division=0)
    report_dict = classification_report(
        y_test, y_pred, labels=LABELS_ORDER, output_dict=True, zero_division=0
    )

    if paths.output_model.exists():
        joblib.dump(joblib.load(paths.output_model), paths.backup_model)
    joblib.dump(model, paths.output_model)

    png_msg = export_confusion_matrix_png(cm, LABELS_ORDER, paths.output_png)

    with paths.output_report_txt.open("w", encoding="utf-8") as f:
        f.write("RandomForest Realistic Retraining Report\n")
        f.write(f"Timestamp: {now}\n\n")
        f.write(f"Dataset: {paths.output_dataset}\n")
        f.write(f"Model: {paths.output_model}\n")
        f.write(f"Backup: {paths.backup_model}\n")
        f.write(f"Confusion CSV: {paths.output_csv}\n")
        f.write(f"Confusion PNG: {paths.output_png}\n\n")
        f.write("Class distribution:\n")
        f.write(str(df_realistic[TARGET].value_counts()))
        f.write("\n\n=== Classification Report ===\n")
        f.write(report_text)
        f.write("\n")

    with paths.output_report_json.open("w", encoding="utf-8") as f:
        json.dump(
            {
                "timestamp": now,
                "dataset": str(paths.output_dataset),
                "model": str(paths.output_model),
                "backup_model": str(paths.backup_model),
                "confusion_csv": str(paths.output_csv),
                "confusion_png": str(paths.output_png),
                "labels_order": LABELS_ORDER,
                "class_distribution": df_realistic[TARGET].value_counts().to_dict(),
                "metrics": report_dict,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )

    print("[OK] Realistic dataset generated:", paths.output_dataset)
    print("[OK] Model saved:", paths.output_model)
    print("[OK] Confusion CSV:", paths.output_csv)
    print(png_msg)
    print("[OK] Report TXT:", paths.output_report_txt)
    print("[OK] Report JSON:", paths.output_report_json)
    print("[INFO] Label order used:", LABELS_ORDER)


if __name__ == "__main__":
    main()
