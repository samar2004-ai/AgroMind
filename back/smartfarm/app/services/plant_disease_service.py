from __future__ import annotations

import io
import json
import threading
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError

from app.config import settings


class PlantDiseaseService:
    _lock = threading.Lock()
    _model: Any | None = None
    _labels: dict[str, Any] | None = None
    _tf: Any | None = None
    _load_error: str | None = None
    _confidence_min: float = float(getattr(settings, "plant_disease_confidence_min", 70.0))
    _confidence_high: float = float(getattr(settings, "plant_disease_confidence_high", 85.0))
    _preprocess_mode: str = str(getattr(settings, "plant_disease_preprocess", "mobilenet_v2")).strip().lower()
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

    @classmethod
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

            try:
                import tensorflow as tf  # lazy import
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
                model = tf.keras.models.load_model(str(model_path))
            except Exception as exc:
                cls._load_error = f"Echec chargement modele IA ({exc})"
                raise HTTPException(status_code=500, detail="Impossible de charger le modele IA.") from exc

            cls._tf = tf
            cls._labels = labels if isinstance(labels, dict) else {}
            cls._model = model
            cls._load_error = None

    @staticmethod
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
    def _class_info(cls, class_id: int) -> dict[str, Any]:
        if cls._labels is None:
            return {}
        return cls._labels.get(str(class_id), {}) if isinstance(cls._labels, dict) else {}

    @staticmethod
    def _normalize_key(value: Any) -> str:
        return str(value or "").strip().lower().replace("-", "_").replace(" ", "_")

    @classmethod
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
    def _build_verdict(cls, disease_key: str, confidence: float) -> tuple[str, bool, str]:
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
                f"Confiance trop faible ({confidence}%). Reprends une photo plus nette.",
            )
        if confidence < cls._confidence_high:
            return (
                "a_verifier",
                True,
                "Diagnostic moyen: verifier visuellement avant action.",
            )
        return (
            "probable",
            True,
            "Diagnostic probable.",
        )

    @classmethod
    def _preprocess_image(cls, image_bytes: bytes) -> np.ndarray:
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Image vide.")

        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                if img.mode != "RGB":
                    img = img.convert("RGB")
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

        return np.expand_dims(arr, axis=0)

    @classmethod
    def predict_from_bytes(cls, image_bytes: bytes) -> dict[str, Any]:
        cls._load_once()
        if cls._model is None:
            raise HTTPException(status_code=503, detail="Modele IA indisponible.")

        image_arr = cls._preprocess_image(image_bytes)

        try:
            prediction = cls._model.predict(image_arr, verbose=0)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Echec prediction IA ({exc}).") from exc

        if prediction is None or len(prediction) == 0:
            raise HTTPException(status_code=500, detail="Prediction IA vide.")

        probabilities = prediction[0]
        predicted_class = int(np.argmax(probabilities))
        confidence = round(float(probabilities[predicted_class]) * 100, 2)
        class_info = cls._class_info(predicted_class)
        raw_name = class_info.get("name", f"class_{predicted_class}")
        disease_name = cls._pick_text(raw_name)
        disease_key = cls._normalize_disease_key(raw_name)
        verdict, can_save, verdict_message = cls._build_verdict(disease_key, confidence)

        top_indices = np.argsort(probabilities)[-3:][::-1]
        top3 = []
        for idx in top_indices:
            info = cls._class_info(int(idx))
            top3.append(
                {
                    "name": cls._pick_text(info.get("name", f"class_{int(idx)}")),
                    "confidence": round(float(probabilities[int(idx)]) * 100, 2),
                }
            )

        return {
            "status": "success",
            "class_id": predicted_class,
            "disease": disease_name,
            "disease_key": disease_key,
            "confidence": confidence,
            "description": cls._pick_text(class_info.get("description", "--")),
            "treatment": cls._pick_text(class_info.get("treatment", "--")),
            "recommended_action": cls._pick_text(class_info.get("treatment", "--")),
            "verdict": verdict,
            "can_save": can_save,
            "message": verdict_message,
            "top3": top3,
        }
