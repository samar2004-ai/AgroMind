"""
utils.py - Utility functions for AI model training and inference.
"""

import logging
from pathlib import Path

logger = logging.getLogger(__name__)


def ensure_ai_root_importable():
    """Add ai/ root to sys.path for imports."""
    import sys
    ai_root = Path(__file__).resolve().parent.parent
    if str(ai_root) not in sys.path:
        sys.path.insert(0, str(ai_root))
        logger.debug(f"Added {ai_root} to sys.path")


def load_model(model_path: Path):
    """Load a pickled model from disk."""
    import joblib
    if not model_path.exists():
        raise FileNotFoundError(f"Model not found: {model_path}")
    return joblib.load(model_path)


def save_model(model, model_path: Path):
    """Save a model to disk as pickle."""
    import joblib
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, model_path)
    logger.info(f"Model saved to: {model_path}")
