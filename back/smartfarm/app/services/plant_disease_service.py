"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/plant_disease_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from __future__ import annotations

import io
import json
import logging
import os
import threading
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError

from app.config import settings

logger = logging.getLogger(__name__)


# JURY-FUNC: Orchestre la logique metier pour: plant disease service.
class PlantDiseaseService:
    _lock = threading.Lock()
    _model: Any | None = None
    _labels: dict[str, Any] | None = None
    _tf: Any | None = None
    _load_error: str | None = None
    _confidence_min: float = float(getattr(settings, "plant_disease_confidence_min", 70.0))
    _confidence_high: float = float(getattr(settings, "plant_disease_confidence_high", 85.0))
    _min_probable_margin: float = float(getattr(settings, "plant_disease_min_probable_margin", 12.0))
    _preprocess_mode: str = str(getattr(settings, "plant_disease_preprocess", "mobilenet_v2")).strip().lower()
    _leaf_green_min_ratio: float = float(getattr(settings, "plant_disease_leaf_green_min_ratio", 0.008))
    _leaf_sat_min_ratio: float = float(getattr(settings, "plant_disease_leaf_sat_min_ratio", 0.05))
    _leaf_component_min_ratio: float = float(getattr(settings, "plant_disease_leaf_component_min_ratio", 0.006))
    _leaf_center_min_ratio: float = float(getattr(settings, "plant_disease_leaf_center_min_ratio", 0.005))
    _leaf_dominant_green_min_ratio: float = float(
        getattr(settings, "plant_disease_leaf_dominant_green_min_ratio", 0.005)
    )
    _leaf_center_dominant_green_min_ratio: float = float(
        getattr(settings, "plant_disease_leaf_center_dominant_green_min_ratio", 0.005)
    )
    _leaf_exg_min_ratio: float = float(getattr(settings, "plant_disease_leaf_exg_min_ratio", 0.01))
    _leaf_center_exg_min_ratio: float = float(getattr(settings, "plant_disease_leaf_center_exg_min_ratio", 0.01))
    _leaf_hard_green_floor: float = float(getattr(settings, "plant_disease_leaf_hard_green_floor", 0.004))
    _leaf_hard_dominant_green_floor: float = float(
        getattr(settings, "plant_disease_leaf_hard_dominant_green_floor", 0.004)
    )
    _leaf_hard_exg_floor: float = float(getattr(settings, "plant_disease_leaf_hard_exg_floor", 0.006))
    _debug_log: bool = bool(getattr(settings, "plant_disease_debug_log", False))
    _unknown_disease_keys = {
        "unknown",
        "inconnu",
        "unknown_non_leaf",
        "non_leaf",
        "not_leaf",
        "no_leaf",
        "pas_feuille",
        "hors_domaine",
        "background",
    }

    @staticmethod
    def _configure_tensorflow_runtime() -> None:
        # Reduce TensorFlow startup noise; env values can still override these defaults.
        os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
        os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")
        os.environ.setdefault("OMP_NUM_THREADS", "1")
        os.environ.setdefault("TF_NUM_INTRAOP_THREADS", "1")
        os.environ.setdefault("TF_NUM_INTEROP_THREADS", "1")

    @classmethod
    # JURY-FUNC: Recupere les donnees pour: load once.
    def _load_once(cls) -> None:
        if cls._model is not None and cls._labels is not None and cls._tf is not None:
            return

        with cls._lock:
            if cls._model is not None and cls._labels is not None and cls._tf is not None:
                return

            model_path = Path(settings.plant_disease_model_path)
            labels_path = Path(settings.plant_disease_labels_path)

            if not model_path.exists():
                cls._load_error = f"Modele IA introuvable: {model_path}"
                raise HTTPException(status_code=503, detail=cls._load_error)
            if not labels_path.exists():
                cls._load_error = f"Labels IA introuvables: {labels_path}"
                raise HTTPException(status_code=503, detail=cls._load_error)

            cls._configure_tensorflow_runtime()
            try:
                import tensorflow as tf  # lazy import
                try:
                    from absl import logging as absl_logging
                    absl_logging.set_verbosity(absl_logging.ERROR)
                except Exception:
                    pass
                try:
                    tf.get_logger().setLevel("ERROR")
                except Exception:
                    pass
                try:
                    tf.config.threading.set_intra_op_parallelism_threads(1)
                    tf.config.threading.set_inter_op_parallelism_threads(1)
                except Exception:
                    pass
            except Exception as exc:  # pragma: no cover
                cls._load_error = f"TensorFlow non disponible ({exc})"
                raise HTTPException(status_code=503, detail="Module IA indisponible sur le serveur.") from exc

            try:
                with open(labels_path, "r", encoding="utf-8") as fp:
                    labels = json.load(fp)
            except Exception as exc:
                cls._load_error = f"Echec lecture labels IA ({exc})"
                raise HTTPException(status_code=500, detail="Impossible de lire les labels IA.") from exc

            try:
                # compile=False avoids compile-metrics warning for inference-only usage.
                model = tf.keras.models.load_model(str(model_path), compile=False)
            except Exception as exc:
                cls._load_error = f"Echec chargement modele IA ({exc})"
                raise HTTPException(status_code=500, detail="Impossible de charger le modele IA.") from exc

            cls._tf = tf
            cls._labels = labels if isinstance(labels, dict) else {}
            cls._model = model
            cls._load_error = None

    @staticmethod
    # JURY-FUNC: Orchestre la logique metier pour: pick text.
    def _pick_text(value: Any) -> str:
        if isinstance(value, dict):
            for key in ("fr", "en", "ar", "de"):
                candidate = value.get(key)
                if isinstance(candidate, str) and candidate.strip():
                    return candidate.strip()
            for candidate in value.values():
                if isinstance(candidate, str) and candidate.strip():
                    return candidate.strip()
            return "--"
        if isinstance(value, str):
            clean = value.strip()
            return clean or "--"
        return "--"

    @classmethod
    # JURY-FUNC: Orchestre la logique metier pour: class info.
    def _class_info(cls, class_id: int) -> dict[str, Any]:
        if cls._labels is None:
            return {}
        return cls._labels.get(str(class_id), {}) if isinstance(cls._labels, dict) else {}

    @staticmethod
    # JURY-FUNC: Transforme/formate les donnees pour: normalize key.
    def _normalize_key(value: Any) -> str:
        return str(value or "").strip().lower().replace("-", "_").replace(" ", "_")

    @classmethod
    # JURY-FUNC: Transforme/formate les donnees pour: normalize disease key.
    def _normalize_disease_key(cls, raw_name: Any) -> str:
        if isinstance(raw_name, dict):
            for lang in ("en", "fr", "de", "ar"):
                candidate = raw_name.get(lang)
                if isinstance(candidate, str) and candidate.strip():
                    return cls._normalize_key(candidate)
            for candidate in raw_name.values():
                if isinstance(candidate, str) and candidate.strip():
                    return cls._normalize_key(candidate)
            return "unknown"
        return cls._normalize_key(raw_name)

    @classmethod
    # JURY-FUNC: Transforme/formate les donnees pour: build verdict.
    def _build_verdict(
        cls,
        disease_key: str,
        confidence: float,
        margin_to_second: float = 0.0,
    ) -> tuple[str, bool, str]:
        key = cls._normalize_key(disease_key)
        if key in cls._unknown_disease_keys:
            return (
                "non_concluant",
                False,
                "Image non valide: aucune feuille exploitable detectee.",
            )
        if confidence < cls._confidence_min:
            return (
                "non_concluant",
                False,
                (
                    f"Confiance trop faible ({confidence}%). "
                    "Feuille detectee mais plante/maladie non reconnue avec certitude."
                ),
            )
        if confidence < cls._confidence_high:
            return (
                "non_concluant",
                False,
                (
                    f"Confiance insuffisante ({confidence}%). "
                    f"Minimum requis: {int(cls._confidence_high)}%. Plante possiblement non supportee."
                ),
            )
        if margin_to_second < cls._min_probable_margin:
            return (
                "non_concluant",
                False,
                (
                    f"Prediction ambigue (ecart top1-top2: {round(margin_to_second, 2)}%). "
                    "Reprendre la photo plus nette avant validation."
                ),
            )
        return (
            "probable",
            True,
            "Diagnostic probable.",
        )

    @classmethod
    # JURY-FUNC: Transforme/formate les donnees pour: build top candidates.
    def _build_top_candidates(cls, probabilities: np.ndarray, limit: int = 3) -> list[dict[str, Any]]:
        top_indices = np.argsort(probabilities)[-limit:][::-1]
        candidates: list[dict[str, Any]] = []
        for idx in top_indices:
            class_id = int(idx)
            info = cls._class_info(class_id)
            raw_name = info.get("name", f"class_{class_id}")
            candidates.append(
                {
                    "class_id": class_id,
                    "class_name": info.get("class_name"),
                    "name": cls._pick_text(raw_name),
                    "disease_key": cls._normalize_disease_key(raw_name),
                    "description": cls._pick_text(info.get("description", "--")),
                    "treatment": cls._pick_text(info.get("treatment", "--")),
                    "confidence": round(float(probabilities[class_id]) * 100, 2),
                }
            )
        return candidates

    @classmethod
    # JURY-FUNC: Valide les preconditions/regles pour: check leaf presence.
    def _check_leaf_presence(cls, img: Image.Image) -> tuple[bool, str]:
        """
        Lightweight guard to reject obvious non-leaf images before disease classification.
        """
        probe = img.resize((128, 128))
        hsv = np.array(probe.convert("HSV"), dtype=np.uint8)
        h = hsv[..., 0].astype(np.int16)
        s = hsv[..., 1].astype(np.int16)
        v = hsv[..., 2].astype(np.int16)

        # Green-ish foliage tones in PIL HSV space (0..255).
        green_mask = (h >= 30) & (h <= 110) & (s >= 35) & (v >= 30)
        green_ratio = float(np.mean(green_mask))
        sat_ratio = float(np.mean(s >= 40))
        center = green_mask[32:96, 32:96]
        center_green_ratio = float(np.mean(center)) if center.size else 0.0
        largest_component_ratio = cls._largest_component_ratio(green_mask)

        rgb = np.array(probe, dtype=np.int16)
        r = rgb[..., 0]
        g = rgb[..., 1]
        b = rgb[..., 2]
        dominant_green_mask = (g > r + 12) & (g > b + 12) & (g > 55)
        dominant_green_ratio = float(np.mean(dominant_green_mask))
        center_dom = dominant_green_mask[32:96, 32:96]
        center_dominant_green_ratio = float(np.mean(center_dom)) if center_dom.size else 0.0
        exg = (2 * g) - r - b
        exg_mask = exg > 20
        exg_ratio = float(np.mean(exg_mask))
        center_exg = exg_mask[32:96, 32:96]
        center_exg_ratio = float(np.mean(center_exg)) if center_exg.size else 0.0
        min_green_presence = max(cls._leaf_green_min_ratio, 0.006)
        min_dom_presence = max(cls._leaf_dominant_green_min_ratio, 0.006)
        min_center_green_presence = max(cls._leaf_center_min_ratio, 0.004)
        min_center_dom_presence = max(cls._leaf_center_dominant_green_min_ratio, 0.004)
        min_component_presence = max(cls._leaf_component_min_ratio, 0.007)

        # JURY-FUNC: Orchestre la logique metier pour: debug leaf.
        def _debug_leaf(stage: str, accepted: bool) -> None:
            if not cls._debug_log:
                return
            logger.info(
                "[PLANT_AI][leaf_check] stage=%s accepted=%s green=%.4f dom_green=%.4f exg=%.4f center_green=%.4f center_dom=%.4f center_exg=%.4f sat=%.4f comp=%.4f",
                stage,
                accepted,
                green_ratio,
                dominant_green_ratio,
                exg_ratio,
                center_green_ratio,
                center_dominant_green_ratio,
                center_exg_ratio,
                sat_ratio,
                largest_component_ratio,
            )

        # Hard reject for obvious non-leaf images (keyboard/glass/table/walls, etc.).
        if (
            green_ratio < cls._leaf_hard_green_floor
            and dominant_green_ratio < cls._leaf_hard_dominant_green_floor
            and exg_ratio < cls._leaf_hard_exg_floor
        ):
            _debug_leaf("hard_floor", False)
            return False, "Image non valide: aucune feuille detectee. Prends une photo de feuille uniquement."

        core_green_presence = (
            green_ratio >= min_green_presence
            or dominant_green_ratio >= min_dom_presence
            or center_green_ratio >= min_center_green_presence
            or center_dominant_green_ratio >= min_center_dom_presence
        )
        if not core_green_presence:
            _debug_leaf("no_core_green", False)
            return False, "Image non valide: aucune feuille detectee. Prends une photo de feuille uniquement."

        primary_hits = 0
        center_hits = 0

        if green_ratio >= cls._leaf_green_min_ratio:
            primary_hits += 1
        if dominant_green_ratio >= cls._leaf_dominant_green_min_ratio:
            primary_hits += 1
        if exg_ratio >= cls._leaf_exg_min_ratio:
            primary_hits += 1
        if largest_component_ratio >= cls._leaf_component_min_ratio:
            primary_hits += 1

        if center_green_ratio >= cls._leaf_center_min_ratio:
            center_hits += 1
        if center_dominant_green_ratio >= cls._leaf_center_dominant_green_min_ratio:
            center_hits += 1
        if center_exg_ratio >= cls._leaf_center_exg_min_ratio:
            center_hits += 1

        if (
            largest_component_ratio < min_component_presence
            and center_green_ratio < min_center_green_presence
            and center_dominant_green_ratio < min_center_dom_presence
            and exg_ratio < max(cls._leaf_exg_min_ratio, 0.008)
        ):
            _debug_leaf("weak_component", False)
            return False, "Image non valide: aucune feuille detectee. Prends une photo de feuille uniquement."

        # Keep this tolerant for real field pictures, but reject weak/non-leaf patterns.
        if primary_hits < 1 or (primary_hits < 2 and center_hits < 1):
            _debug_leaf("hits_threshold", False)
            return False, "Image non valide: aucune feuille detectee. Prends une photo de feuille uniquement."

        _debug_leaf("accepted", True)
        return True, ""

    @staticmethod
    # JURY-FUNC: Orchestre la logique metier pour: largest component ratio.
    def _largest_component_ratio(mask: np.ndarray) -> float:
        if mask.size == 0:
            return 0.0

        h, w = mask.shape
        visited = np.zeros((h, w), dtype=np.uint8)
        largest = 0

        for y in range(h):
            for x in range(w):
                if not mask[y, x] or visited[y, x]:
                    continue

                stack = [(y, x)]
                visited[y, x] = 1
                count = 0

                while stack:
                    cy, cx = stack.pop()
                    count += 1
                    if cy > 0 and mask[cy - 1, cx] and not visited[cy - 1, cx]:
                        visited[cy - 1, cx] = 1
                        stack.append((cy - 1, cx))
                    if cy < h - 1 and mask[cy + 1, cx] and not visited[cy + 1, cx]:
                        visited[cy + 1, cx] = 1
                        stack.append((cy + 1, cx))
                    if cx > 0 and mask[cy, cx - 1] and not visited[cy, cx - 1]:
                        visited[cy, cx - 1] = 1
                        stack.append((cy, cx - 1))
                    if cx < w - 1 and mask[cy, cx + 1] and not visited[cy, cx + 1]:
                        visited[cy, cx + 1] = 1
                        stack.append((cy, cx + 1))

                if count > largest:
                    largest = count

        return float(largest) / float(mask.size)

    @classmethod
    # JURY-FUNC: Orchestre la logique metier pour: preprocess image.
    def _preprocess_image(cls, image_bytes: bytes) -> tuple[np.ndarray, tuple[bool, str]]:
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Image vide.")

        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                if img.mode != "RGB":
                    img = img.convert("RGB")
                leaf_check = cls._check_leaf_presence(img)
                size = int(settings.plant_disease_image_size or 224)
                img = img.resize((size, size))
                arr = np.array(img).astype("float32")
        except UnidentifiedImageError as exc:
            raise HTTPException(status_code=400, detail="Format image invalide.") from exc
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Image non exploitable ({exc}).") from exc

        if cls._tf is not None and cls._preprocess_mode == "mobilenet_v2":
            arr = cls._tf.keras.applications.mobilenet_v2.preprocess_input(arr)
        else:
            arr = arr / 255.0

        return np.expand_dims(arr, axis=0), leaf_check

    @classmethod
    # JURY-FUNC: Orchestre la logique metier pour: predict from bytes.
    def predict_from_bytes(cls, image_bytes: bytes) -> dict[str, Any]:
        cls._load_once()
        if cls._model is None:
            raise HTTPException(status_code=503, detail="Modele IA indisponible.")

        image_arr, leaf_check = cls._preprocess_image(image_bytes)
        leaf_ok, leaf_message = leaf_check
        if not leaf_ok:
            return {
                "status": "success",
                "class_id": -1,
                "disease": "Image non valide (pas une feuille)",
                "disease_key": "unknown_non_leaf",
                "confidence": 0.0,
                "description": "--",
                "treatment": "Prends une photo d'une feuille bien visible, nette et proche.",
                "recommended_action": "Reprendre la capture avec une feuille claire dans le cadre.",
                "verdict": "non_concluant",
                "can_save": False,
                "message": leaf_message,
                "top3": [],
            }

        try:
            prediction = cls._model.predict(image_arr, verbose=0)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Echec prediction IA ({exc}).") from exc

        if prediction is None or len(prediction) == 0:
            raise HTTPException(status_code=500, detail="Prediction IA vide.")

        probabilities = prediction[0]
        predicted_class = int(np.argmax(probabilities))
        confidence = round(float(probabilities[predicted_class]) * 100, 2)
        sorted_indices = np.argsort(probabilities)[::-1]
        second_confidence = (
            round(float(probabilities[int(sorted_indices[1])]) * 100, 2)
            if len(sorted_indices) > 1
            else 0.0
        )
        margin_to_second = round(max(0.0, confidence - second_confidence), 2)
        class_info = cls._class_info(predicted_class)
        raw_name = class_info.get("name", f"class_{predicted_class}")
        disease_name = cls._pick_text(raw_name)
        disease_key = cls._normalize_disease_key(raw_name)
        verdict, can_save, verdict_message = cls._build_verdict(
            disease_key,
            confidence,
            margin_to_second=margin_to_second,
        )
        top3 = cls._build_top_candidates(probabilities, limit=3)
        if cls._debug_log and top3:
            logger.info(
                "[PLANT_AI] top3: %s",
                ", ".join(
                    f"{item.get('class_name') or item.get('name')}={item.get('confidence')}%"
                    for item in top3
                ),
            )

        return {
            "status": "success",
            "class_id": predicted_class,
            "class_name": class_info.get("class_name"),
            "disease": disease_name,
            "disease_key": disease_key,
            "confidence": confidence,
            "second_confidence": second_confidence,
            "margin_to_second": margin_to_second,
            "description": cls._pick_text(class_info.get("description", "--")),
            "treatment": cls._pick_text(class_info.get("treatment", "--")),
            "recommended_action": cls._pick_text(class_info.get("treatment", "--")),
            "verdict": verdict,
            "can_save": can_save,
            "message": verdict_message,
            "top3": top3,
        }



