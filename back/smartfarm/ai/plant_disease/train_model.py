from __future__ import annotations

import argparse
import json
import os
import random
from pathlib import Path
from typing import Iterable

import numpy as np

_DEFAULT_KERAS_HOME = str((Path(__file__).resolve().parents[2] / "ai" / ".keras_cache"))
os.environ.setdefault("KERAS_HOME", _DEFAULT_KERAS_HOME)

import tensorflow as tf
from tensorflow.keras import layers
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

from metadata import CLASS_METADATA, CROP_PREFIXES, normalize_label_name


def _repo_root_from_here() -> Path:
    # back/smartfarm/ai/plant_disease/train_model.py -> back/smartfarm
    return Path(__file__).resolve().parents[2]


def parse_args() -> argparse.Namespace:
    root = _repo_root_from_here()
    parser = argparse.ArgumentParser(
        description="Train AgroMind plant-disease model from prepared AgroMind dataset."
    )
    parser.add_argument(
        "--dataset-root",
        type=Path,
        default=root / "ai" / "datasets" / "processed" / "agromind_26",
        help="Path containing train/ and val/ directories.",
    )
    parser.add_argument(
        "--output-model",
        type=Path,
        default=root / "app" / "services" / "models" / "plant_disease_model.h5",
        help="Final model path used by backend.",
    )
    parser.add_argument(
        "--checkpoint-model",
        type=Path,
        default=root / "app" / "services" / "models" / "plant_disease_best.keras",
        help="Best validation checkpoint path (Keras format).",
    )
    parser.add_argument(
        "--output-labels",
        type=Path,
        default=root / "app" / "services" / "models" / "class_labels.json",
        help="Labels JSON path used by backend.",
    )
    parser.add_argument(
        "--include-crops",
        type=str,
        default="tomato,potato,grape,pepper,apple,olive",
        help="Comma-separated crops to keep (example: tomato,potato,grape,pepper,apple).",
    )
    parser.add_argument("--img-size", type=int, default=224)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--epochs-head", type=int, default=6)
    parser.add_argument("--epochs-finetune", type=int, default=2)
    parser.add_argument(
        "--label-smoothing",
        type=float,
        default=0.05,
        help="Label smoothing for sparse categorical loss (0 disables).",
    )
    parser.add_argument(
        "--disable-class-weights",
        action="store_true",
        help="Disable automatic inverse-frequency class weights.",
    )
    parser.add_argument(
        "--bootstrap-model",
        type=Path,
        default=None,
        help="Optional existing model to load weights by name (useful when ImageNet download is blocked).",
    )
    parser.add_argument(
        "--max-train-batches",
        type=int,
        default=0,
        help="If >0, only this number of train batches are used (quick smoke run).",
    )
    parser.add_argument(
        "--max-val-batches",
        type=int,
        default=0,
        help="If >0, only this number of val batches are used (quick smoke run).",
    )
    parser.add_argument("--seed", type=int, default=42)
    return parser.parse_args()


def set_determinism(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    tf.random.set_seed(seed)


def list_class_dirs(path: Path) -> set[str]:
    if not path.exists():
        return set()
    return {entry.name for entry in path.iterdir() if entry.is_dir()}


def resolve_selected_classes(dataset_root: Path, crops: Iterable[str]) -> tuple[list[str], list[str]]:
    train_dir = dataset_root / "train"
    val_dir = dataset_root / "val"
    common = list_class_dirs(train_dir) & list_class_dirs(val_dir)

    selected: list[str] = []
    missing_crops: list[str] = []

    for crop in crops:
        crop_key = crop.strip().lower()
        if not crop_key:
            continue
        prefixes = CROP_PREFIXES.get(crop_key)
        if not prefixes:
            missing_crops.append(f"{crop_key} (unknown key)")
            continue

        crop_classes = sorted(
            class_name for class_name in common if any(class_name.startswith(prefix) for prefix in prefixes)
        )
        if not crop_classes:
            missing_crops.append(crop_key)
            continue
        selected.extend(crop_classes)

    selected = sorted(set(selected))
    return selected, missing_crops


def build_dataset(
    directory: Path,
    classes: list[str],
    image_size: int,
    batch_size: int,
    seed: int,
    shuffle: bool,
) -> tf.data.Dataset:
    file_paths: list[str] = []
    file_labels: list[int] = []
    allowed_ext = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

    for class_idx, class_name in enumerate(classes):
        class_dir = directory / class_name
        if not class_dir.exists():
            continue
        for item in class_dir.iterdir():
            if not item.is_file():
                continue
            if item.suffix.lower() not in allowed_ext:
                continue
            file_paths.append(str(item))
            file_labels.append(class_idx)

    if not file_paths:
        raise RuntimeError(f"Aucune image trouvee dans {directory}")

    ds = tf.data.Dataset.from_tensor_slices((file_paths, file_labels))
    if shuffle:
        ds = ds.shuffle(buffer_size=len(file_paths), seed=seed, reshuffle_each_iteration=True)

    def _load_and_preprocess(path: tf.Tensor, label: tf.Tensor) -> tuple[tf.Tensor, tf.Tensor]:
        raw = tf.io.read_file(path)
        img = tf.io.decode_image(raw, channels=3, expand_animations=False)
        img = tf.image.resize(img, [image_size, image_size])
        img = tf.cast(img, tf.float32)
        img = preprocess_input(img)
        return img, tf.cast(label, tf.int32)

    ds = ds.map(_load_and_preprocess, num_parallel_calls=tf.data.AUTOTUNE)
    ds = ds.batch(batch_size)
    return ds.prefetch(tf.data.AUTOTUNE)


def count_images_per_class(directory: Path, classes: list[str]) -> dict[int, int]:
    allowed_ext = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    counts: dict[int, int] = {}
    for class_idx, class_name in enumerate(classes):
        class_dir = directory / class_name
        if not class_dir.exists():
            counts[class_idx] = 0
            continue
        count = 0
        for item in class_dir.iterdir():
            if item.is_file() and item.suffix.lower() in allowed_ext:
                count += 1
        counts[class_idx] = count
    return counts


def build_class_weights(class_counts: dict[int, int]) -> dict[int, float]:
    non_zero_counts = [count for count in class_counts.values() if count > 0]
    if not non_zero_counts:
        return {}
    mean_count = float(sum(non_zero_counts)) / float(len(non_zero_counts))
    class_weights: dict[int, float] = {}
    for class_idx, count in class_counts.items():
        if count <= 0:
            class_weights[class_idx] = 1.0
            continue
        # clipped inverse-frequency: prevents extreme weights and keeps stability.
        raw = mean_count / float(count)
        class_weights[class_idx] = float(np.clip(raw, 0.5, 3.0))
    return class_weights


def build_model(img_size: int, num_classes: int) -> tuple[tf.keras.Model, tf.keras.Model]:
    try:
        base_model = MobileNetV2(
            input_shape=(img_size, img_size, 3),
            include_top=False,
            weights="imagenet",
        )
    except Exception as exc:
        print(f"[WARN] Impossible de charger poids ImageNet ({exc}). Fallback weights=None.")
        base_model = MobileNetV2(
            input_shape=(img_size, img_size, 3),
            include_top=False,
            weights=None,
        )
    base_model.trainable = False

    inputs = tf.keras.Input(shape=(img_size, img_size, 3))
    x = base_model(inputs, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)
    model = tf.keras.Model(inputs, outputs)
    return model, base_model


def compile_model(model: tf.keras.Model, learning_rate: float, label_smoothing: float = 0.0) -> None:
    smoothing = float(np.clip(label_smoothing, 0.0, 0.2))
    try:
        loss_fn = tf.keras.losses.SparseCategoricalCrossentropy(label_smoothing=smoothing)
    except TypeError:
        if smoothing > 0:
            print(
                "[WARN] TensorFlow version does not support label_smoothing in SparseCategoricalCrossentropy. "
                "Fallback to no smoothing."
            )
        loss_fn = tf.keras.losses.SparseCategoricalCrossentropy()
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss=loss_fn,
        metrics=[
            tf.keras.metrics.SparseCategoricalAccuracy(name="acc"),
            tf.keras.metrics.SparseTopKCategoricalAccuracy(k=3, name="top3"),
        ],
    )


def make_label_payload(class_names: list[str]) -> dict[str, dict]:
    payload: dict[str, dict] = {}
    for idx, class_name in enumerate(class_names):
        meta = CLASS_METADATA.get(class_name)
        if meta is None:
            display = normalize_label_name(class_name)
            payload[str(idx)] = {
                "class_name": class_name,
                "name": {"fr": display, "en": display},
                "description": {
                    "fr": "Diagnostic automatique a verifier sur le terrain.",
                    "en": "Automatic diagnosis to verify in the field.",
                },
                "treatment": {
                    "fr": "Verifier la plante sur le terrain avant intervention.",
                    "en": "Check plant on field before intervention.",
                },
            }
            continue

        payload[str(idx)] = {
            "class_name": class_name,
            "name": {"fr": meta.name_fr, "en": meta.name_en},
            "description": {"fr": meta.description_fr, "en": meta.description_en},
            "treatment": {"fr": meta.treatment_fr, "en": meta.treatment_en},
        }
    return payload


def main() -> None:
    args = parse_args()
    set_determinism(args.seed)
    Path(os.environ["KERAS_HOME"]).mkdir(parents=True, exist_ok=True)

    dataset_root = args.dataset_root.resolve()
    train_dir = dataset_root / "train"
    val_dir = dataset_root / "val"

    if not train_dir.exists() or not val_dir.exists():
        raise FileNotFoundError(f"Dataset invalide: {dataset_root} (train/ et val/ obligatoires)")

    requested_crops = [item.strip().lower() for item in args.include_crops.split(",") if item.strip()]
    class_names, missing_crops = resolve_selected_classes(dataset_root, requested_crops)
    if not class_names:
        raise RuntimeError("Aucune classe detectee pour les cultures demandees.")

    print(f"[INFO] Dataset root: {dataset_root}")
    print(f"[INFO] Classes retenues ({len(class_names)}):")
    for name in class_names:
        print(f"  - {name}")
    if missing_crops:
        print(f"[WARN] Cultures sans classes detectees: {', '.join(missing_crops)}")

    train_counts = count_images_per_class(train_dir, class_names)
    val_counts = count_images_per_class(val_dir, class_names)
    print("[INFO] Distribution dataset (train | val):")
    for idx, class_name in enumerate(class_names):
        print(f"  [{idx:02d}] {class_name}: {train_counts.get(idx, 0)} | {val_counts.get(idx, 0)}")

    train_ds = build_dataset(
        directory=train_dir,
        classes=class_names,
        image_size=args.img_size,
        batch_size=args.batch_size,
        seed=args.seed,
        shuffle=True,
    )
    val_ds = build_dataset(
        directory=val_dir,
        classes=class_names,
        image_size=args.img_size,
        batch_size=args.batch_size,
        seed=args.seed,
        shuffle=False,
    )
    if args.max_train_batches > 0:
        train_ds = train_ds.take(args.max_train_batches)
        print(f"[INFO] train batches limitees a {args.max_train_batches}")
    if args.max_val_batches > 0:
        val_ds = val_ds.take(args.max_val_batches)
        print(f"[INFO] val batches limitees a {args.max_val_batches}")

    model, base_model = build_model(args.img_size, len(class_names))
    if args.bootstrap_model is not None:
        bootstrap_model = args.bootstrap_model.resolve()
    else:
        bootstrap_model = None
    if bootstrap_model is not None and bootstrap_model.exists():
        try:
            model.load_weights(str(bootstrap_model), by_name=True, skip_mismatch=True)
            print(f"[INFO] Bootstrap weights charges depuis: {bootstrap_model}")
        except Exception as exc:
            print(f"[WARN] Bootstrap weights ignores ({exc}).")
    compile_model(model, learning_rate=1e-3, label_smoothing=args.label_smoothing)

    class_weights: dict[int, float] | None = None
    if not args.disable_class_weights:
        class_weights = build_class_weights(train_counts)
        if class_weights:
            print("[INFO] Class weights actives:")
            for idx, value in sorted(class_weights.items()):
                print(f"  class {idx:02d}: {value:.3f}")

    args.checkpoint_model.parent.mkdir(parents=True, exist_ok=True)
    checkpoint_path = args.checkpoint_model.resolve()
    callbacks = [
        tf.keras.callbacks.TerminateOnNaN(),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_acc",
            patience=4,
            mode="max",
            restore_best_weights=True,
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=2,
            min_lr=1e-7,
            verbose=1,
        ),
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(checkpoint_path),
            monitor="val_acc",
            mode="max",
            save_best_only=True,
            verbose=1,
        ),
    ]

    print("[INFO] Phase 1: entrainement tete de classification...")
    model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=max(1, args.epochs_head),
        callbacks=callbacks,
        class_weight=class_weights,
        verbose=1,
    )

    if args.epochs_finetune > 0:
        print("[INFO] Phase 2: fine-tuning partiel MobileNetV2...")
        base_model.trainable = True
        # Keep most layers frozen for stability.
        for layer in base_model.layers[:-40]:
            layer.trainable = False
        for layer in base_model.layers[-40:]:
            if isinstance(layer, layers.BatchNormalization):
                layer.trainable = False
            else:
                layer.trainable = True

        compile_model(model, learning_rate=1e-5, label_smoothing=args.label_smoothing)
        model.fit(
            train_ds,
            validation_data=val_ds,
            epochs=args.epochs_finetune,
            callbacks=callbacks,
            class_weight=class_weights,
            verbose=1,
        )

    if checkpoint_path.exists():
        try:
            model = tf.keras.models.load_model(str(checkpoint_path))
            print(f"[INFO] Best checkpoint recharge: {checkpoint_path}")
        except Exception as exc:
            print(f"[WARN] Impossible de recharger checkpoint ({exc}), continuation avec modele en memoire.")

    print("[INFO] Evaluation finale...")
    metrics = model.evaluate(val_ds, verbose=0, return_dict=True)
    for key, value in metrics.items():
        print(f"  {key}: {value:.4f}")

    args.output_model.parent.mkdir(parents=True, exist_ok=True)
    args.output_labels.parent.mkdir(parents=True, exist_ok=True)

    model.save(args.output_model)
    labels_payload = make_label_payload(class_names)
    args.output_labels.write_text(json.dumps(labels_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"[OK] Modele exporte: {args.output_model.resolve()}")
    print(f"[OK] Checkpoint best: {checkpoint_path}")
    print(f"[OK] Labels exportes: {args.output_labels.resolve()}")
    print("[INFO] .env backend recommande:")
    print(f"  PLANT_DISEASE_MODEL_PATH={args.output_model.resolve()}")
    print(f"  PLANT_DISEASE_LABELS_PATH={args.output_labels.resolve()}")
    print(f"  PLANT_DISEASE_IMAGE_SIZE={args.img_size}")
    print("  PLANT_DISEASE_PREPROCESS=mobilenet_v2")
    print("  PLANT_DISEASE_CONFIDENCE_MIN=70")
    print("  PLANT_DISEASE_CONFIDENCE_HIGH=85")
    print("[OK] Training termine.")


if __name__ == "__main__":
    main()
