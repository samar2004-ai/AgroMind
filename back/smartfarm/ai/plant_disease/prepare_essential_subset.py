from __future__ import annotations

import argparse
import csv
import json
import random
import shutil
from pathlib import Path

from metadata import CROP_PREFIXES

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _repo_root_from_here() -> Path:
    return Path(__file__).resolve().parents[2]


def parse_args() -> argparse.Namespace:
    root = _repo_root_from_here()
    parser = argparse.ArgumentParser(
        description="Build reduced essential dataset for AgroMind disease scan."
    )
    parser.add_argument(
        "--source-root",
        type=Path,
        default=root / "ai" / "datasets" / "processed" / "agromind_26",
        help="Source dataset root containing train/ and val/ folders.",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        default=root / "ai" / "datasets" / "processed" / "agromind_essential",
        help="Output dataset root.",
    )
    parser.add_argument(
        "--include-crops",
        type=str,
        default="tomato,potato,pepper,olive",
        help="Comma-separated crops to keep.",
    )
    parser.add_argument(
        "--max-train-per-class",
        type=int,
        default=1200,
        help="Max train images per class (0 disables cap).",
    )
    parser.add_argument(
        "--max-val-per-class",
        type=int,
        default=300,
        help="Max val images per class (0 disables cap).",
    )
    parser.add_argument(
        "--mode",
        type=str,
        choices=["hardlink", "copy"],
        default="hardlink",
        help="Use hard links (fast/min space) or copy files.",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Random seed for stable sampling.",
    )
    parser.add_argument(
        "--clear-output",
        action="store_true",
        help="Remove output root before rebuilding.",
    )
    return parser.parse_args()


def _list_images(folder: Path) -> list[Path]:
    if not folder.exists():
        return []
    return sorted(
        [
            p
            for p in folder.iterdir()
            if p.is_file() and p.suffix.lower() in ALLOWED_EXT
        ]
    )


def _link_or_copy(src: Path, dst: Path, mode: str) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        return
    if mode == "hardlink":
        try:
            src.link_to(dst)
            return
        except Exception:
            pass
    shutil.copy2(src, dst)


def _sample_images(images: list[Path], max_count: int, rng: random.Random) -> list[Path]:
    if max_count <= 0 or len(images) <= max_count:
        return images
    sampled = rng.sample(images, max_count)
    return sorted(sampled)


def _resolve_classes(source_root: Path, include_crops: str) -> tuple[list[str], list[str]]:
    train_dir = source_root / "train"
    val_dir = source_root / "val"
    common_classes = sorted(
        {p.name for p in train_dir.iterdir() if p.is_dir()}
        & {p.name for p in val_dir.iterdir() if p.is_dir()}
    )

    requested = [c.strip().lower() for c in include_crops.split(",") if c.strip()]
    missing_keys: list[str] = []
    prefixes: list[str] = []
    for crop in requested:
        crop_prefixes = CROP_PREFIXES.get(crop)
        if not crop_prefixes:
            missing_keys.append(crop)
            continue
        prefixes.extend(crop_prefixes)

    if not prefixes:
        return [], missing_keys

    selected = [
        name for name in common_classes if any(name.startswith(prefix) for prefix in prefixes)
    ]
    return sorted(selected), missing_keys


def main() -> None:
    args = parse_args()
    rng = random.Random(args.seed)

    source_root = args.source_root.resolve()
    output_root = args.output_root.resolve()
    source_train = source_root / "train"
    source_val = source_root / "val"
    output_train = output_root / "train"
    output_val = output_root / "val"

    if not source_train.exists() or not source_val.exists():
        raise FileNotFoundError(f"Invalid source dataset: {source_root}")

    selected_classes, missing_keys = _resolve_classes(source_root, args.include_crops)
    if not selected_classes:
        raise RuntimeError("No classes matched include-crops filter.")

    if args.clear_output and output_root.exists():
        shutil.rmtree(output_root)

    output_train.mkdir(parents=True, exist_ok=True)
    output_val.mkdir(parents=True, exist_ok=True)

    rows: list[dict[str, int | str]] = []
    total_source_train = 0
    total_source_val = 0
    total_used_train = 0
    total_used_val = 0

    for class_name in selected_classes:
        src_train_images = _list_images(source_train / class_name)
        src_val_images = _list_images(source_val / class_name)
        chosen_train = _sample_images(src_train_images, args.max_train_per_class, rng)
        chosen_val = _sample_images(src_val_images, args.max_val_per_class, rng)

        for img in chosen_train:
            _link_or_copy(img, output_train / class_name / img.name, args.mode)
        for img in chosen_val:
            _link_or_copy(img, output_val / class_name / img.name, args.mode)

        source_train_count = len(src_train_images)
        source_val_count = len(src_val_images)
        used_train_count = len(chosen_train)
        used_val_count = len(chosen_val)

        total_source_train += source_train_count
        total_source_val += source_val_count
        total_used_train += used_train_count
        total_used_val += used_val_count

        rows.append(
            {
                "class_name": class_name,
                "source_train": source_train_count,
                "used_train": used_train_count,
                "source_val": source_val_count,
                "used_val": used_val_count,
                "source_total": source_train_count + source_val_count,
                "used_total": used_train_count + used_val_count,
            }
        )

    report = {
        "source_root": str(source_root),
        "output_root": str(output_root),
        "include_crops": args.include_crops,
        "selected_classes": selected_classes,
        "missing_crop_keys": missing_keys,
        "max_train_per_class": args.max_train_per_class,
        "max_val_per_class": args.max_val_per_class,
        "mode": args.mode,
        "seed": args.seed,
        "source_train_images": total_source_train,
        "source_val_images": total_source_val,
        "source_total_images": total_source_train + total_source_val,
        "used_train_images": total_used_train,
        "used_val_images": total_used_val,
        "used_total_images": total_used_train + total_used_val,
    }

    report_path = output_root / "dataset_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    csv_path = output_root / "class_counts.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "class_name",
                "source_train",
                "used_train",
                "source_val",
                "used_val",
                "source_total",
                "used_total",
            ],
        )
        writer.writeheader()
        writer.writerows(rows)

    print("[OK] Essential subset created.")
    print(f"[INFO] Output: {output_root}")
    print(f"[INFO] Classes kept: {len(selected_classes)}")
    print(f"[INFO] Source total images: {total_source_train + total_source_val}")
    print(f"[INFO] Used total images:   {total_used_train + total_used_val}")
    if missing_keys:
        print(f"[WARN] Unknown crop keys: {', '.join(missing_keys)}")


if __name__ == "__main__":
    main()
