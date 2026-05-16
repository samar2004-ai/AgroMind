from __future__ import annotations

import argparse
import csv
import json
import shutil
from pathlib import Path

from metadata import CLASS_METADATA

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def parse_args() -> argparse.Namespace:
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Prepare clean AgroMind PlantVillage subset.")
    parser.add_argument(
        "--dataset-root",
        type=Path,
        default=root / "ai" / "datasets" / "raw" / "PlantVillage",
        help="Path with train/ and val/ folders.",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        default=root / "ai" / "datasets" / "processed" / "agromind_26",
        help="Output folder for cleaned subset.",
    )
    parser.add_argument(
        "--mode",
        type=str,
        choices=["hardlink", "copy"],
        default="hardlink",
        help="Use hard links (fast/min space) or copy files.",
    )
    parser.add_argument(
        "--olive-root",
        type=Path,
        default=root / "ai" / "datasets" / "raw" / "archive (3)" / "dataset",
        help="Optional olive dataset root containing train/ and test/ folders.",
    )
    return parser.parse_args()


def _list_images(folder: Path) -> list[Path]:
    if not folder.exists():
        return []
    images: list[Path] = []
    for p in folder.iterdir():
        if p.is_file() and p.suffix.lower() in ALLOWED_EXT:
            images.append(p)
    return sorted(images)


def _link_or_copy(src: Path, dst: Path, mode: str) -> None:
    if dst.exists():
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    if mode == "hardlink":
        try:
            src.link_to(dst)
            return
        except Exception:
            pass
    shutil.copy2(src, dst)


def _copy_class_images(images: list[Path], dst_dir: Path, mode: str) -> int:
    dst_dir.mkdir(parents=True, exist_ok=True)
    for img in images:
        _link_or_copy(img, dst_dir / img.name, mode)
    return len(images)


def main() -> None:
    args = parse_args()
    dataset_root = args.dataset_root.resolve()
    output_root = args.output_root.resolve()
    train_dir = dataset_root / "train"
    val_dir = dataset_root / "val"

    if not train_dir.exists() or not val_dir.exists():
        raise FileNotFoundError(f"Dataset invalide: {dataset_root} (train/ et val/ obligatoires)")

    target_classes = sorted(CLASS_METADATA.keys())
    missing_train: list[str] = []
    missing_val: list[str] = []
    stats_rows: list[dict[str, int | str]] = []
    total_train = 0
    total_val = 0
    olive_added = 0

    (output_root / "train").mkdir(parents=True, exist_ok=True)
    (output_root / "val").mkdir(parents=True, exist_ok=True)

    olive_mapping = {
        "Olive___healthy": "Healthy",
        "Olive___Peacock_spot": "olive_peacock_spot",
        "Olive___Aculus_olearius": "aculus_olearius",
    }
    olive_root = args.olive_root.resolve()
    olive_train = olive_root / "train"
    olive_test = olive_root / "test"
    olive_ready = olive_train.exists() and olive_test.exists()

    for class_name in target_classes:
        if class_name in olive_mapping and olive_ready:
            src_train = olive_train / olive_mapping[class_name]
            src_val = olive_test / olive_mapping[class_name]
            train_images = _list_images(src_train)
            val_images = _list_images(src_val)
        else:
            src_train = train_dir / class_name
            src_val = val_dir / class_name
            train_images = _list_images(src_train)
            val_images = _list_images(src_val)

        if not train_images:
            missing_train.append(class_name)
        if not val_images:
            missing_val.append(class_name)

        out_train_class = output_root / "train" / class_name
        out_val_class = output_root / "val" / class_name

        _copy_class_images(train_images, out_train_class, args.mode)
        _copy_class_images(val_images, out_val_class, args.mode)

        train_count = len(train_images)
        val_count = len(val_images)
        total_train += train_count
        total_val += val_count
        if class_name in olive_mapping and train_count + val_count > 0:
            olive_added += train_count + val_count

        stats_rows.append(
            {
                "class_name": class_name,
                "train_count": train_count,
                "val_count": val_count,
                "total": train_count + val_count,
            }
        )

    report = {
        "dataset_root": str(dataset_root),
        "output_root": str(output_root),
        "mode": args.mode,
        "olive_root": str(olive_root),
        "olive_detected": olive_ready,
        "olive_images_added": olive_added,
        "target_classes": len(target_classes),
        "total_train": total_train,
        "total_val": total_val,
        "total_images": total_train + total_val,
        "missing_train_classes": missing_train,
        "missing_val_classes": missing_val,
    }

    report_path = output_root / "dataset_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    csv_path = output_root / "class_counts.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["class_name", "train_count", "val_count", "total"])
        writer.writeheader()
        writer.writerows(stats_rows)

    print("[OK] Dataset AgroMind préparé.")
    print(f"[INFO] Output: {output_root}")
    print(f"[INFO] Classes cibles: {len(target_classes)}")
    print(f"[INFO] Images train: {total_train}")
    print(f"[INFO] Images val:   {total_val}")
    print(f"[INFO] Total:        {total_train + total_val}")
    if missing_train or missing_val:
        print("[WARN] Classes manquantes détectées. Voir dataset_report.json")
    else:
        print("[OK] Aucune classe manquante.")


if __name__ == "__main__":
    main()
