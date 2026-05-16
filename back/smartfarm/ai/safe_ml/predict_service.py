"""Prediction service for safe local models (load once, predict fast)."""
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Any

import joblib
import pandas as pd

from config import FEATURES, MODELS_DIR


@dataclass
class SafePrediction:
    ml_status: str
    anomaly_detected: bool
    ml_confidence: float | None


class SafeMLService:
    def __init__(self, models_dir: Path | None = None):
        self.models_dir = Path(models_dir) if models_dir else MODELS_DIR
        self.rf = joblib.load(self.models_dir / "health_rf_safe.pkl")
        self.iso = joblib.load(self.models_dir / "health_iso_safe.pkl")
        self.imputer = joblib.load(self.models_dir / "health_imputer_safe.pkl")

    def predict(self, payload: Dict[str, Any]) -> SafePrediction:
        row = {feature: payload.get(feature) for feature in FEATURES}
        x_df = pd.DataFrame([row], columns=FEATURES)
        x_i = self.imputer.transform(x_df)

        label = str(self.rf.predict(x_i)[0])
        confidence = None
        if hasattr(self.rf, "predict_proba"):
            probs = self.rf.predict_proba(x_i)[0]
            confidence = float(max(probs))

        iso_out = self.iso.predict(x_i)[0]
        return SafePrediction(
            ml_status=label,
            anomaly_detected=bool(iso_out == -1),
            ml_confidence=confidence,
        )


if __name__ == "__main__":
    service = SafeMLService()
    sample = {
        "temperature": 27.5,
        "humidity": 60.0,
        "soilHumidity": 45.0,
        "soilTemperature": 24.0,
        "soilEC": 1.7,
        "light": 42000,
        "ppm": 430,
    }
    print(service.predict(sample))
