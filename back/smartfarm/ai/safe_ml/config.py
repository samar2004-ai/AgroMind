"""Safe local ML configuration for low-resource laptops."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEFAULT_DATASET = ROOT.parent / "datasets" / "generated" / "health_training_data_realistic.csv"
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"

RANDOM_STATE = 42

FEATURES = [
    "temperature",
    "humidity",
    "soilHumidity",
    "soilTemperature",
    "soilEC",
    "light",
    "ppm",
]
TARGET = "target"

RF_PARAMS = {
    "n_estimators": 120,
    "max_depth": 12,
    "min_samples_split": 8,
    "min_samples_leaf": 3,
    "max_features": "sqrt",
    "n_jobs": 1,
    "random_state": RANDOM_STATE,
    "class_weight": "balanced",
}

ISO_PARAMS = {
    "n_estimators": 150,
    "contamination": 0.03,
    "max_samples": "auto",
    "n_jobs": 1,
    "random_state": RANDOM_STATE,
}

TRAIN_RATIO = 0.70
VAL_RATIO = 0.15
TEST_RATIO = 0.15

assert abs(TRAIN_RATIO + VAL_RATIO + TEST_RATIO - 1.0) < 1e-9
