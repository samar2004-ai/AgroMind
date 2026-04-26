"""
Compatibility bridge.

Single source of truth for ML inference is now ai.inference.ai_models.
Keep this module to avoid breaking legacy imports.
"""

from ai.inference.ai_models import MLEngine, ml_engine

__all__ = ["MLEngine", "ml_engine"]
