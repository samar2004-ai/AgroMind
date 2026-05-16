"""Evaluate the plant disease image model on a labeled image folder."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

BASE_DIR = Path(__file__).resolve().parents[2]
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from app.config import settings


IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _load_labels(labels_path: Path) -> tuple[list[int], list[str], dict[str, int]]:
    with labels_path.open("r", encoding="utf-8") as fp:
        raw = json.load(fp)

    if not isinstance(raw, dict):
        raise ValueError("labels JSON must be an object keyed by class id.")

    class_ids: list[int] = []
    class_names: list[str] = []
    class_to_id: dict[str, int] = {}

    for key, value in sorted(raw.items(), key=lambda kv: int(kv[0])):
        class_id = int(key)
        class_name = str((value or {}).get("class_name", f"class_{class_id}"))
        class_ids.append(class_id)
        class_names.append(class_name)
        class_to_id[class_name] = class_id

    return class_ids, class_names, class_to_id


def _list_image_samples(data_dir: Path, class_to_id: dict[str, int]) -> list[tuple[Path, int]]:
    samples: list[tuple[Path, int]] = []
    unknown_folders: list[str] = []

    for class_dir in sorted([p for p in data_dir.iterdir() if p.is_dir()], key=lambda p: p.name.lower()):
        class_name = class_dir.name
        if class_name not in class_to_id:
            unknown_folders.append(class_name)
            continue
        target = class_to_id[class_name]
        for file_path in class_dir.rglob("*"):
            if file_path.is_file() and file_path.suffix.lower() in IMAGE_EXTS:
                samples.append((file_path, target))

    if unknown_folders:
        print("WARN: ignored folders not present in labels:")
        for folder in unknown_folders:
            print(f"  - {folder}")

    return samples


def _load_and_preprocess_image(path: Path, image_size: int, tf_module: Any, mode: str) -> np.ndarray:
    try:
        with Image.open(path) as img:
            if img.mode != "RGB":
                img = img.convert("RGB")
            img = img.resize((image_size, image_size))
            arr = np.array(img).astype("float32")
    except UnidentifiedImageError as exc:
        raise ValueError(f"Invalid image file: {path}") from exc

    if mode == "mobilenet_v2":
        arr = tf_module.keras.applications.mobilenet_v2.preprocess_input(arr)
    else:
        arr = arr / 255.0

    return np.expand_dims(arr, axis=0)


def _safe_rate(numerator: int, denominator: int) -> float:
    return float(numerator) / float(denominator) if denominator else 0.0


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate plant disease model quality.")
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=Path("ai/datasets/processed/agromind_23/val"),
        help="Root directory containing one subfolder per class with images.",
    )
    parser.add_argument(
        "--model-path",
        type=Path,
        default=Path(settings.plant_disease_model_path),
        help="Path to .h5/.keras model file.",
    )
    parser.add_argument(
        "--labels-path",
        type=Path,
        default=Path(settings.plant_disease_labels_path),
        help="Path to class labels JSON.",
    )
    parser.add_argument(
        "--confidence-threshold",
        type=float,
        default=float(getattr(settings, "plant_disease_confidence_high", 90.0)),
        help="Confidence threshold (in %) for accepted predictions.",
    )
    parser.add_argument(
        "--output-json",
        type=Path,
        default=Path("ai/plant_disease/reports/evaluation_summary.json"),
        help="Where to write summary JSON report.",
    )
    parser.add_argument(
        "--output-csv",
        type=Path,
        default=Path("ai/plant_disease/reports/confusion_matrix.csv"),
        help="Where to write confusion matrix CSV report.",
    )
    args = parser.parse_args()

    if not args.data_dir.exists():
        raise SystemExit(f"Dataset not found: {args.data_dir}")
    if not args.model_path.exists():
        raise SystemExit(f"Model not found: {args.model_path}")
    if not args.labels_path.exists():
        raise SystemExit(f"Labels not found: {args.labels_path}")

    import tensorflow as tf

    class_ids, class_names, class_to_id = _load_labels(args.labels_path)
    samples = _list_image_samples(args.data_dir, class_to_id)
    if not samples:
        raise SystemExit(f"No images found in: {args.data_dir}")

    model = tf.keras.models.load_model(str(args.model_path), compile=False)
    size = int(settings.plant_disease_image_size or 224)
    preprocess_mode = str(getattr(settings, "plant_disease_preprocess", "mobilenet_v2")).strip().lower()

    y_true: list[int] = []
    y_pred: list[int] = []
    top3_hits = 0
    accepted_count = 0
    accepted_correct = 0
    skipped_invalid = 0

    for image_path, target in samples:
        try:
            image_tensor = _load_and_preprocess_image(image_path, size, tf, preprocess_mode)
            probs = model.predict(image_tensor, verbose=0)[0]
        except Exception:
            skipped_invalid += 1
            continue

        pred_idx = int(np.argmax(probs))
        confidence = float(probs[pred_idx]) * 100.0
        top3_idx = np.argsort(probs)[::-1][:3]

        y_true.append(target)
        y_pred.append(pred_idx)

        if target in top3_idx:
            top3_hits += 1
        if confidence >= args.confidence_threshold:
            accepted_count += 1
            if pred_idx == target:
                accepted_correct += 1

    if not y_true:
        raise SystemExit("No valid predictions were produced.")

    labels_for_metrics = class_ids
    cm = confusion_matrix(y_true, y_pred, labels=labels_for_metrics)
    report = classification_report(
        y_true,
        y_pred,
        labels=labels_for_metrics,
        target_names=class_names,
        output_dict=True,
        zero_division=0,
    )

    metrics = {
        "dataset_dir": str(args.data_dir.resolve()),
        "model_path": str(args.model_path.resolve()),
        "labels_path": str(args.labels_path.resolve()),
        "samples_total": len(samples),
        "samples_evaluated": len(y_true),
        "samples_skipped_invalid": skipped_invalid,
        "accuracy_top1": float(accuracy_score(y_true, y_pred)),
        "accuracy_top3": _safe_rate(top3_hits, len(y_true)),
        "f1_macro": float(f1_score(y_true, y_pred, average="macro")),
        "confidence_threshold_percent": float(args.confidence_threshold),
        "accepted_predictions": accepted_count,
        "accepted_rate": _safe_rate(accepted_count, len(y_true)),
        "accepted_accuracy": _safe_rate(accepted_correct, accepted_count),
        "classification_report": report,
        "class_names": class_names,
        "confusion_matrix": cm.tolist(),
    }

    args.output_json.parent.mkdir(parents=True, exist_ok=True)
    args.output_csv.parent.mkdir(parents=True, exist_ok=True)

    with args.output_json.open("w", encoding="utf-8") as fp:
        json.dump(metrics, fp, indent=2, ensure_ascii=False)

    with args.output_csv.open("w", encoding="utf-8") as fp:
        fp.write("," + ",".join(class_names) + "\n")
        for idx, row in enumerate(cm.tolist()):
            fp.write(class_names[idx] + "," + ",".join(str(v) for v in row) + "\n")

    print("Evaluation completed.")
    print(f"Top-1 accuracy : {metrics['accuracy_top1']*100:.2f}%")
    print(f"Top-3 accuracy : {metrics['accuracy_top3']*100:.2f}%")
    print(f"Macro F1       : {metrics['f1_macro']*100:.2f}%")
    print(
        "Accepted @"
        f"{args.confidence_threshold:.1f}%: {metrics['accepted_predictions']}/{metrics['samples_evaluated']}"
        f" ({metrics['accepted_rate']*100:.2f}%), accuracy={metrics['accepted_accuracy']*100:.2f}%"
    )
    print(f"JSON report    : {args.output_json}")
    print(f"Confusion CSV  : {args.output_csv}")


if __name__ == "__main__":
    main()
