"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/ai_models.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

"""
Compatibility bridge.

Single source of truth for ML inference is now ai.inference.ai_models.
Keep this module to avoid breaking legacy imports.
"""

from ai.inference.ai_models import MLEngine, ml_engine

__all__ = ["MLEngine", "ml_engine"]



