from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import numpy as np
import tensorflow as tf
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input
from PIL import Image


def parse_args() -> argparse.Namespace:
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Quick sanity-check for exported disease model.")
    parser.add_argument(
        "--dataset-root",
        type=Path,
        default=root / "ai" / "datasets" / "raw" / "PlantVillage" / "val",
    )
    parser.add_argument(
        "--model-path",
        type=Path,
        default=root / "app" / "services" / "models" / "plant_disease_model.h5",
    )
    parser.add_argument(
        "--labels-path",
        type=Path,
        default=root / "app" / "services" / "models" / "class_labels.json",
    )
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument("--img-size", type=int, default=224)
    parser.add_argument("--seed", type=int, default=42)
    return parser.parse_args()


def preprocess_image(path: Path, img_size: int) -> np.ndarray:
    with Image.open(path) as img:
        if img.mode != "RGB":
            img = img.convert("RGB")
        img = img.resize((img_size, img_size))
        arr = np.array(img).astype("float32")
    arr = preprocess_input(arr)
    return np.expand_dims(arr, axis=0)


def main() -> None:
    args = parse_args()
    random.seed(args.seed)

    model = tf.keras.models.load_model(args.model_path)
    labels = json.loads(args.labels_path.read_text(encoding="utf-8"))
    idx_to_class = {int(k): v.get("class_name", "") for k, v in labels.items()}
    class_to_idx = {v: k for k, v in idx_to_class.items()}

    all_images: list[tuple[Path, str]] = []
    for class_dir in args.dataset_root.iterdir():
        if not class_dir.is_dir():
            continue
        if class_dir.name not in class_to_idx:
            continue
        files = [p for p in class_dir.glob("*") if p.is_file()]
        if not files:
            continue
        all_images.append((random.choice(files), class_dir.name))

    if not all_images:
        raise RuntimeError("No compatible validation images found for current labels.")

    picks = random.sample(all_images, min(args.samples, len(all_images)))
    ok = 0
    for image_path, true_class in picks:
        batch = preprocess_image(image_path, args.img_size)
        preds = model.predict(batch, verbose=0)[0]
        pred_idx = int(np.argmax(preds))
        pred_conf = float(preds[pred_idx]) * 100.0
        pred_class = idx_to_class.get(pred_idx, f"class_{pred_idx}")
        is_ok = pred_class == true_class
        ok += int(is_ok)
        status = "OK" if is_ok else "KO"
        print(f"[{status}] true={true_class} | pred={pred_class} | conf={pred_conf:.2f}% | file={image_path.name}")

    print(f"\nResult: {ok}/{len(picks)} correct on random sanity-check sample.")


if __name__ == "__main__":
    main()

