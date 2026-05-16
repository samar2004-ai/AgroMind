"""
ai_models.py - Machine Learning inference engine for AgroMind.

Models:
- RandomForestClassifier: Health state classification (NORMAL, WARNING, CRITICAL)
- IsolationForest: Anomaly detection in sensor readings
- Optional crop recommendation model

Auto-loads trained models from ai/models/ with fallback to dummy models.
"""

import logging
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier

logger = logging.getLogger(__name__)

HEALTH_FEATURES = [
    "temperature",
    "humidity",
    "soilHumidity",
    "soilTemperature",
    "soilEC",
    "light",
    "ppm",
]

CROP_FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]


class MLEngine:
    """
    Machine Learning engine for health status prediction and anomaly detection.
    
    Models directory: ai/models/
    Expected files:
    - health_rf_model.pkl (RandomForest)
    - health_iso_model.pkl (IsolationForest)
    - crop_rec_model.pkl (optional, Crop recommendation)
    - crop_label_encoder.pkl (optional, Label encoder)
    """

    def __init__(self):
        """Initialize the Machine Learning models."""
        self.rf_model = None
        self.iso_model = None
        self.crop_model = None
        self.crop_encoder = None
        self._load_models()

    def _build_dummy_health_models(self):
        """Create fallback dummy models when trained models unavailable."""
        # Features: temperature, humidity, soilHumidity, soilTemperature, soilEC, light, ppm
        rf_model = RandomForestClassifier(n_estimators=10, random_state=42)
        X_dummy = np.array(
            [
                [25.0, 50.0, 60.0, 22.0, 1.2, 50000, 400],  # Normal
                [30.0, 30.0, 40.0, 26.0, 2.0, 90000, 800],  # Warning
                [35.0, 20.0, 10.0, 30.0, 3.0, 100000, 1200],  # Critical
            ]
        )
        y_dummy = np.array(["NORMAL", "WARNING", "CRITICAL"])
        rf_model.fit(X_dummy, y_dummy)

        iso_model = IsolationForest(contamination=0.1, random_state=42)
        iso_model.fit(X_dummy)
        return rf_model, iso_model

    def _load_models(self):
        """Load trained models from disk, fallback to dummy models if unavailable."""
        # Models are stored in ai/models/ relative to this file
        ai_root = Path(__file__).resolve().parent.parent
        models_dir = ai_root / "models"

        health_rf_path = models_dir / "health_rf_model.pkl"
        health_iso_path = models_dir / "health_iso_model.pkl"
        crop_model_path = models_dir / "crop_rec_model.pkl"
        crop_encoder_path = models_dir / "crop_label_encoder.pkl"

        # Health models: load from pkl, otherwise fallback to dummy
        if health_rf_path.exists() and health_iso_path.exists():
            try:
                self.rf_model = joblib.load(health_rf_path)
                self.iso_model = joblib.load(health_iso_path)
                logger.info(
                    "✅ Health models loaded from %s and %s",
                    health_rf_path,
                    health_iso_path,
                )
            except Exception as exc:
                logger.warning(
                    "⚠️  Failed to load health models from disk (%s). Falling back to dummy models.",
                    exc,
                )
                self.rf_model, self.iso_model = self._build_dummy_health_models()
        else:
            logger.warning(
                "⚠️  Health model files not found in %s. Falling back to dummy models.",
                models_dir,
            )
            self.rf_model, self.iso_model = self._build_dummy_health_models()

        # Crop models: optional load
        if crop_model_path.exists() and crop_encoder_path.exists():
            try:
                self.crop_model = joblib.load(crop_model_path)
                self.crop_encoder = joblib.load(crop_encoder_path)
                logger.info(
                    "✅ Crop recommendation models loaded from %s and %s",
                    crop_model_path,
                    crop_encoder_path,
                )
            except Exception as exc:
                self.crop_model = None
                self.crop_encoder = None
                logger.warning(
                    "⚠️  Failed to load crop recommendation models (%s). predict_crop will return 'unknown'.",
                    exc,
                )
        else:
            logger.warning(
                "⚠️  Crop model files not found in %s. predict_crop will return 'unknown'.",
                models_dir,
            )

    def predict_state(self, data: dict) -> dict:
        """
        Predict the overall health state using Random Forest and detect anomalies.
        
        Args:
            data: Dict with sensor readings (temperature, humidity, soilHumidity, etc.)
        
        Returns:
            dict with keys:
            - ml_status: "NORMAL", "WARNING", or "CRITICAL"
            - anomaly_detected: bool
        """
        # Ensure all features are present
        feature_values = {
            "temperature": data.get("temperature", 25.0),
            "humidity": data.get("humidity", 50.0),
            "soilHumidity": data.get("soilHumidity", 50.0),
            "soilTemperature": data.get("soilTemperature", 22.0),
            "soilEC": data.get("soilEC", 1.2),
            "light": data.get("light", 50000),
            "ppm": data.get("ppm", 400),
        }
        X_input = pd.DataFrame([feature_values], columns=HEALTH_FEATURES)
        
        # Classification
        rf_prediction = self.rf_model.predict(X_input)[0]
        confidence = None
        if hasattr(self.rf_model, "predict_proba"):
            try:
                probs = self.rf_model.predict_proba(X_input)[0]
                confidence = float(np.max(probs))
            except Exception:
                confidence = None
        
        # Anomaly Detection (1 = normal, -1 = anomaly)
        iso_prediction = self.iso_model.predict(X_input)[0]
        is_anomaly = bool(iso_prediction == -1)

        return {
            "ml_status": rf_prediction,
            "anomaly_detected": is_anomaly,
            "ml_confidence": confidence,
        }

    def predict_crop(self, soil_data: dict) -> str:
        """
        Predict recommended crop based on soil properties.
        
        Args:
            soil_data: Dict with N, P, K, temperature, humidity, ph, rainfall
        
        Returns:
            str: Crop name or "unknown" if model unavailable
        """
        if self.crop_model is None or self.crop_encoder is None:
            return "unknown"

        feature_values = {
            "N": soil_data.get("N", 0.0),
            "P": soil_data.get("P", 0.0),
            "K": soil_data.get("K", 0.0),
            "temperature": soil_data.get("temperature", 25.0),
            "humidity": soil_data.get("humidity", 50.0),
            "ph": soil_data.get("ph", 6.5),
            "rainfall": soil_data.get("rainfall", 100.0),
        }
        X_input = pd.DataFrame([feature_values], columns=CROP_FEATURES)

        try:
            encoded_pred = self.crop_model.predict(X_input)[0]
            crop_label = self.crop_encoder.inverse_transform([encoded_pred])[0]
            return str(crop_label)
        except Exception as exc:
            logger.warning("predict_crop failed (%s). Returning 'unknown'.", exc)
            return "unknown"


# Global instance to be used across requests
ml_engine = MLEngine()
