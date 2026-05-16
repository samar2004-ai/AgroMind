from __future__ import annotations

import argparse
from pathlib import Path

from metadata import CROP_PREFIXES


def parse_args() -> argparse.Namespace:
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Inspect prepared AgroMind subset for disease scan.")
    parser.add_argument(
        "--dataset-root",
        type=Path,
        default=root / "ai" / "datasets" / "processed" / "agromind_26",
        help="Path containing train/ and val/ directories.",
    )
    parser.add_argument(
        "--include-crops",
        type=str,
        default="tomato,potato,grape,pepper,apple,olive",
        help="Comma-separated crops filter.",
    )
    return parser.parse_args()


def _count_images(path: Path) -> int:
    return len([p for p in path.glob("*") if p.is_file()])


def main() -> None:
    args = parse_args()
    root = args.dataset_root.resolve()
    train_dir = root / "train"
    val_dir = root / "val"
    if not train_dir.exists() or not val_dir.exists():
        raise FileNotFoundError(f"Invalid dataset root: {root}")

    crops = [c.strip().lower() for c in args.include_crops.split(",") if c.strip()]
    prefixes = []
    for crop in crops:
        prefixes.extend(CROP_PREFIXES.get(crop, ()))

    common_classes = sorted(
        {p.name for p in train_dir.iterdir() if p.is_dir()} & {p.name for p in val_dir.iterdir() if p.is_dir()}
    )
    selected = [name for name in common_classes if any(name.startswith(pref) for pref in prefixes)] if prefixes else common_classes

    print(f"[INFO] Dataset: {root}")
    print(f"[INFO] Classes communes train/val: {len(common_classes)}")
    print(f"[INFO] Classes filtrees: {len(selected)}")

    total_train = 0
    total_val = 0
    for class_name in selected:
        train_count = _count_images(train_dir / class_name)
        val_count = _count_images(val_dir / class_name)
        total_train += train_count
        total_val += val_count
        print(f"- {class_name}: train={train_count}, val={val_count}")

    print(f"[INFO] TOTAL train={total_train}, val={total_val}")


if __name__ == "__main__":
    main()
