"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/prepare_training_data.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import random
from pathlib import Path

import pandas as pd

try:
    from app.services.ai_rules import compute_health_score, evaluate_rules
except ImportError:
    from ai_rules import compute_health_score, evaluate_rules


TOTAL_BY_SCENARIO = {
    "normal": 1000,
    "secheresse": 700,
    "chaleur_critique": 700,
    "mildiou": 600,
}

CULTURES = ["tomate", "ble", "mais", "olivier", "piment", "poivron", "pomme_de_terre", "laitue", "vigne", "pommier"]
SOILS = ["argileux", "limoneux", "sableux"]


# JURY-FUNC: Orchestre la logique metier pour: r.
def _r(a: float, b: float) -> float:
    return round(random.uniform(a, b), 2)


# JURY-FUNC: Orchestre la logique metier pour: soil temperature from air.
def _soil_temperature_from_air(temperature: float) -> float:
    return round(temperature - random.uniform(2.0, 5.0), 2)


# JURY-FUNC: Transforme/formate les donnees pour: build sample.
def _build_sample(scenario: str) -> dict:
    if scenario == "normal":
        temperature = _r(20.0, 31.5)
        humidity = _r(45.0, 70.0)
        soil_humidity = _r(35.0, 75.0)
        soil_ec = _r(0.7, 2.2)
        light = _r(12000.0, 70000.0)
        ppm = _r(320.0, 900.0)
    elif scenario == "secheresse":
        temperature = _r(30.0, 40.0)
        humidity = _r(18.0, 48.0)
        soil_humidity = _r(5.0, 28.0)
        soil_ec = _r(2.3, 3.5)  # EC eleve
        light = _r(30000.0, 95000.0)
        ppm = _r(550.0, 1300.0)
    elif scenario == "chaleur_critique":
        temperature = _r(36.0, 44.0)
        humidity = _r(12.0, 35.0)  # humidite basse
        soil_humidity = _r(15.0, 45.0)
        soil_ec = _r(1.6, 3.2)  # tendance elevee
        light = _r(60000.0, 100000.0)  # lumiere elevee
        ppm = _r(600.0, 1500.0)
    elif scenario == "mildiou":
        temperature = _r(15.0, 22.0)
        humidity = _r(80.0, 95.0)
        soil_humidity = _r(70.0, 90.0)
        soil_ec = _r(0.6, 1.8)  # plutot bas/modere
        light = _r(1000.0, 8000.0)
        ppm = _r(350.0, 950.0)
    else:
        raise ValueError(f"Scenario inconnu: {scenario}")

    return {
        "temperature": temperature,
        "humidity": humidity,
        "soilHumidity": soil_humidity,
        "soilTemperature": _soil_temperature_from_air(temperature),
        "soilEC": soil_ec,
        "light": light,
        "ppm": ppm,
    }


# JURY-FUNC: Orchestre la logique metier pour: ml prediction for sample.
def _ml_prediction_for_sample(scenario: str, violations_count: int) -> dict:
    # Prediction simple/coherente pour enrichir compute_health_score(...)
    if scenario == "normal" and violations_count == 0:
        return {"ml_status": "NORMAL", "anomaly_detected": False}
    if scenario in {"secheresse", "chaleur_critique"}:
        return {"ml_status": "CRITICAL", "anomaly_detected": True}
    if scenario == "mildiou":
        return {
            "ml_status": "WARNING" if violations_count <= 2 else "CRITICAL",
            "anomaly_detected": violations_count >= 2,
        }
    return {"ml_status": "WARNING", "anomaly_detected": violations_count > 0}


# JURY-FUNC: Orchestre la logique metier pour: generate dataset.
def generate_dataset() -> pd.DataFrame:
    rows = []
    for scenario, count in TOTAL_BY_SCENARIO.items():
        for _ in range(count):
            sample = _build_sample(scenario)
            culture_type = random.choice(CULTURES)
            soil_type = random.choice(SOILS)

            violations = evaluate_rules(
                sample,
                culture_type=culture_type,
                soil_type=soil_type,
            )
            ml_prediction = _ml_prediction_for_sample(scenario, len(violations))
            health_score, health_status = compute_health_score(violations, ml_prediction)

            rows.append(
                {
                    "scenario": scenario,
                    "culture_type": culture_type,
                    "soil_type": soil_type,
                    "temperature": sample["temperature"],
                    "humidity": sample["humidity"],
                    "soilHumidity": sample["soilHumidity"],
                    "soilTemperature": sample["soilTemperature"],
                    "soilEC": sample["soilEC"],
                    "light": sample["light"],
                    "ppm": sample["ppm"],
                    "violations_count": len(violations),
                    "health_score": health_score,
                    "health_status": health_status,
                }
            )

    return pd.DataFrame(rows)


# JURY-FUNC: Orchestre la logique metier pour: main.
def main():
    random.seed(42)

    df = generate_dataset()
    output_dir = Path(__file__).resolve().parent / "ml_data"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_file = output_dir / "synthetic_health_data.csv"
    df.to_csv(output_file, index=False)

    stats = df["health_status"].value_counts()
    print(f"Dataset genere: {output_file}")
    print(f"Total lignes: {len(df)}")
    print("Distribution health_status:")
    print(f"NORMAL: {int(stats.get('NORMAL', 0))}")
    print(f"WARNING: {int(stats.get('WARNING', 0))}")
    print(f"CRITICAL: {int(stats.get('CRITICAL', 0))}")


if __name__ == "__main__":
    main()



