"""
prepare_data.py - Generate synthetic training dataset for health models.

Generates balanced synthetic sensor readings for NORMAL, WARNING, CRITICAL states.
Output: ai/datasets/generated/health_training_data.csv
"""

import logging
import random
from pathlib import Path

import pandas as pd

from config import (
    HEALTH_FEATURES,
    SCENARIOS,
    SYNTHETIC_DATA_CONFIG,
    SYNTHETIC_HEALTH_DATA,
)

logger = logging.getLogger(__name__)


def _soil_temperature_from_air(temperature: float) -> float:
    """Estimate soil temperature from air temperature with lag and smoothing."""
    return temperature - 3.0 + random.uniform(-0.5, 0.5)


def _generate_sample(scenario: str) -> dict:
    """Generate a single sensor reading sample from a scenario profile."""
    if scenario not in SCENARIOS:
        raise ValueError(f"Scenario inconnu: {scenario}")

    scenario_def = SCENARIOS[scenario]
    target = scenario_def["target"]
    
    sample = {"target": target}
    for param, value_range in scenario_def.items():
        if param == "target":
            continue
        min_val, max_val = value_range
        sample[param] = random.uniform(min_val, max_val)

    # Derive soil temperature from air temperature to satisfy HEALTH_FEATURES
    if "temperature" in sample and "soilTemperature" not in sample:
        sample["soilTemperature"] = _soil_temperature_from_air(sample["temperature"])
    
    return sample


def generate_synthetic_dataset(
    output_path: Path = SYNTHETIC_HEALTH_DATA,
    samples_per_scenario: int = SYNTHETIC_DATA_CONFIG["samples_per_scenario"],
) -> pd.DataFrame:
    """
    Generate balanced synthetic dataset for health state training.
    
    Returns:
        DataFrame with columns: [temperature, humidity, soilHumidity, soilTemperature,
                                soilEC, light, ppm, target]
    """
    logger.info("🔄 Generating synthetic dataset...")
    
    data = []
    
    for scenario in SCENARIOS.keys():
        logger.info(f"  Generating {samples_per_scenario} samples for scenario: {scenario}")
        for _ in range(samples_per_scenario):
            sample = _generate_sample(scenario)
            data.append(sample)
    
    df = pd.DataFrame(data)
    
    # Ensure all expected health features exist and are ordered
    for feature in HEALTH_FEATURES:
        if feature not in df.columns:
            df[feature] = 0.0
    df = df[HEALTH_FEATURES + ["target"]]
    
    logger.info(f"✅ Generated {len(df)} synthetic samples")
    logger.info(f"   Class distribution:\n{df['target'].value_counts()}")
    
    # Create output directory if needed
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    # Save to CSV
    df.to_csv(output_path, index=False)
    logger.info(f"💾 Saved to: {output_path}")
    
    return df


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    )
    
    df = generate_synthetic_dataset()
    print(f"\n📊 Dataset shape: {df.shape}")
    print(f"\n📋 Dataset preview:\n{df.head()}")
