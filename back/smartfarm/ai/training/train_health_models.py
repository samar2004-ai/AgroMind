"""
train_health_models.py - Train RandomForest and IsolationForest models.

Usage:
    python train_health_models.py

Output:
    - ai/models/health_rf_model.pkl (RandomForest classifier)
    - ai/models/health_iso_model.pkl (IsolationForest anomaly detector)
"""

import logging
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix

from config import (
    HEALTH_FEATURES,
    HEALTH_RF_MODEL,
    HEALTH_ISO_MODEL,
    SYNTHETIC_HEALTH_DATA,
    RF_CONFIG,
    ISO_CONFIG,
)
from prepare_data import generate_synthetic_dataset

logger = logging.getLogger(__name__)


def load_or_generate_training_data(regenerate: bool = False) -> pd.DataFrame:
    """
    Load training data from CSV or generate if missing.
    
    Args:
        regenerate: Force regeneration of synthetic data
    
    Returns:
        DataFrame with training data
    """
    if SYNTHETIC_HEALTH_DATA.exists() and not regenerate:
        logger.info(f"📖 Loading existing dataset from {SYNTHETIC_HEALTH_DATA}")
        return pd.read_csv(SYNTHETIC_HEALTH_DATA)
    else:
        logger.info("🔄 Generating new synthetic dataset...")
        return generate_synthetic_dataset()


def train_health_models(regenerate_data: bool = False):
    """
    Train RandomForest and IsolationForest models.
    
    Args:
        regenerate_data: Force regeneration of training data
    """
    logger.info("=" * 80)
    logger.info("🚀 TRAINING HEALTH MODELS FOR AGROMIND AI")
    logger.info("=" * 80)
    
    # ─────────────────────────────────────────────────────────────────────────
    # STEP 1: Load/Generate Data
    # ─────────────────────────────────────────────────────────────────────────
    df = load_or_generate_training_data(regenerate=regenerate_data)
    logger.info(f"\n📊 Dataset shape: {df.shape}")
    logger.info(f"   Features: {HEALTH_FEATURES}")
    logger.info(f"   Target distribution:\n{df['target'].value_counts()}")
    
    # Prepare X and y
    X = df[HEALTH_FEATURES]
    y = df["target"]
    
    # Train-test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    logger.info(f"\n📈 Train/Test split: {len(X_train)}/{len(X_test)}")
    
    # ─────────────────────────────────────────────────────────────────────────
    # STEP 2: Train RandomForest Classifier
    # ─────────────────────────────────────────────────────────────────────────
    logger.info(f"\n🌲 Training RandomForest classifier...")
    logger.info(f"   Config: {RF_CONFIG}")
    
    rf_model = RandomForestClassifier(**RF_CONFIG)
    rf_model.fit(X_train, y_train)
    
    # Evaluate
    y_pred = rf_model.predict(X_test)
    accuracy = (y_pred == y_test).mean()
    logger.info(f"✅ RandomForest accuracy: {accuracy:.4f}")
    logger.info(f"\n📋 Classification Report:\n{classification_report(y_test, y_pred)}")
    logger.info(f"\n🔢 Confusion Matrix:\n{confusion_matrix(y_test, y_pred)}")
    
    # Feature importance
    importances = rf_model.feature_importances_
    feature_importance_df = pd.DataFrame({
        "feature": HEALTH_FEATURES,
        "importance": importances
    }).sort_values("importance", ascending=False)
    logger.info(f"\n🔍 Feature Importance:\n{feature_importance_df}")
    
    # ─────────────────────────────────────────────────────────────────────────
    # STEP 3: Train IsolationForest for Anomaly Detection
    # ─────────────────────────────────────────────────────────────────────────
    logger.info(f"\n🎯 Training IsolationForest for anomaly detection...")
    logger.info(f"   Config: {ISO_CONFIG}")
    
    iso_model = IsolationForest(**ISO_CONFIG)
    iso_model.fit(X_train)
    
    # Evaluate on test set
    iso_pred = iso_model.predict(X_test)  # 1 = normal, -1 = anomaly
    anomaly_rate = (iso_pred == -1).mean()
    logger.info(f"✅ Anomaly rate on test set: {anomaly_rate:.4f}")
    
    # ─────────────────────────────────────────────────────────────────────────
    # STEP 4: Save Models
    # ─────────────────────────────────────────────────────────────────────────
    logger.info(f"\n💾 Saving models...")
    
    # Create models directory if needed
    HEALTH_RF_MODEL.parent.mkdir(parents=True, exist_ok=True)
    
    joblib.dump(rf_model, HEALTH_RF_MODEL)
    logger.info(f"✅ RandomForest saved to: {HEALTH_RF_MODEL}")
    
    joblib.dump(iso_model, HEALTH_ISO_MODEL)
    logger.info(f"✅ IsolationForest saved to: {HEALTH_ISO_MODEL}")
    
    # ─────────────────────────────────────────────────────────────────────────
    # SUMMARY
    # ─────────────────────────────────────────────────────────────────────────
    logger.info("\n" + "=" * 80)
    logger.info("✅ TRAINING COMPLETE!")
    logger.info("=" * 80)
    logger.info(f"\n📁 Models saved in: {HEALTH_RF_MODEL.parent}")
    logger.info(f"   - {HEALTH_RF_MODEL.name}")
    logger.info(f"   - {HEALTH_ISO_MODEL.name}")
    logger.info(f"\n🚀 Ready for inference in ai/inference/ai_models.py")
    
    return {
        "rf_model": rf_model,
        "iso_model": iso_model,
        "rf_accuracy": accuracy,
        "anomaly_rate": anomaly_rate,
    }


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(levelname)s - %(message)s"
    )
    
    train_health_models(regenerate_data=True)
