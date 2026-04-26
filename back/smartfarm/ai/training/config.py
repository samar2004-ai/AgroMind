"""
config.py - Training configuration for AgroMind AI models.

Contains hyperparameters, data paths, and training settings.
"""

from pathlib import Path

# ══════════════════════════════════════════════════════════════════════════════
# PATHS
# ══════════════════════════════════════════════════════════════════════════════

AI_ROOT = Path(__file__).resolve().parent.parent
DATASETS_RAW = AI_ROOT / "datasets" / "raw"
DATASETS_PROCESSED = AI_ROOT / "datasets" / "processed"
DATASETS_GENERATED = AI_ROOT / "datasets" / "generated"
MODELS_DIR = AI_ROOT / "models"

# Input data
CROP_RECOMMENDATION_CSV = DATASETS_RAW / "crop_recommendation.csv"
PLANT_MONITOR_HEALTH_CSV = DATASETS_RAW / "plant_monitor_health_data.csv"

# Generated synthetic training data
SYNTHETIC_HEALTH_DATA = DATASETS_GENERATED / "health_training_data.csv"

# Output models
HEALTH_RF_MODEL = MODELS_DIR / "health_rf_model.pkl"
HEALTH_ISO_MODEL = MODELS_DIR / "health_iso_model.pkl"
CROP_REC_MODEL = MODELS_DIR / "crop_rec_model.pkl"
CROP_LABEL_ENCODER = MODELS_DIR / "crop_label_encoder.pkl"


# ══════════════════════════════════════════════════════════════════════════════
# TRAINING HYPERPARAMETERS
# ══════════════════════════════════════════════════════════════════════════════

# RandomForest for health state classification
RF_CONFIG = {
    "n_estimators": 100,
    "max_depth": 10,
    "random_state": 42,
    "n_jobs": -1,
}

# IsolationForest for anomaly detection
ISO_CONFIG = {
    "contamination": 0.1,
    "random_state": 42,
    "n_jobs": -1,
}

# Synthetic data generation
SYNTHETIC_DATA_CONFIG = {
    "samples_per_scenario": 1000,
    "scenarios": [
        "normal_pur",
        "warning_leger",
        "secheresse",
        "chaleur_critique",
        "mildiou",
        "stress_hydrique",
    ],
}


# ══════════════════════════════════════════════════════════════════════════════
# DATA FEATURES
# ══════════════════════════════════════════════════════════════════════════════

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


# ══════════════════════════════════════════════════════════════════════════════
# SENSOR READING SCENARIOS FOR SYNTHETIC DATA
# ══════════════════════════════════════════════════════════════════════════════

SCENARIOS = {
    "normal_pur": {
        "temperature":   (21.0, 29.0),
        "humidity":      (50.0, 68.0),
        "soilHumidity":  (40.0, 72.0),
        "soilEC":        (0.7,  2.0),
        "light":         (14000.0, 65000.0),
        "ppm":           (320.0,  800.0),
        "target": "NORMAL",
    },
    "warning_leger": {
        "temperature":   (30.5, 33.0),
        "humidity":      (38.0, 45.0),
        "soilHumidity":  (28.0, 35.0),
        "soilEC":        (2.3,  2.8),
        "light":         (70000.0, 82000.0),
        "ppm":           (750.0, 1000.0),
        "target": "WARNING",
    },
    "secheresse": {
        "temperature":   (34.0, 42.0),
        "humidity":      (12.0, 30.0),
        "soilHumidity":  (3.0,  20.0),
        "soilEC":        (2.8,  3.8),
        "light":         (75000.0, 100000.0),
        "ppm":           (950.0, 1500.0),
        "target": "CRITICAL",
    },
    "chaleur_critique": {
        "temperature":   (37.0, 44.0),
        "humidity":      (10.0, 25.0),
        "soilHumidity":  (10.0, 30.0),
        "soilEC":        (1.8,  3.2),
        "light":         (82000.0, 100000.0),
        "ppm":           (800.0, 1500.0),
        "target": "CRITICAL",
    },
    "mildiou": {
        "temperature":   (15.0, 22.0),
        "humidity":      (80.0, 94.0),
        "soilHumidity":  (70.0, 88.0),
        "soilEC":        (0.6,  1.8),
        "light":         (1000.0, 8000.0),
        "ppm":           (350.0, 900.0),
        "target": "WARNING",
    },
    "stress_hydrique": {
        "temperature":   (31.0, 40.0),
        "humidity":      (15.0, 35.0),
        "soilHumidity":  (2.0,  18.0),
        "soilEC":        (2.5,  4.0),
        "light":         (40000.0, 90000.0),
        "ppm":           (500.0, 1200.0),
        "target": "CRITICAL",
    },
}
