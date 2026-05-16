"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/train_models.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

"""
prepare_training_data.py - AgroMind
Genere un dataset synthetique equilibre (~1000 NORMAL / ~1000 WARNING / ~1000 CRITICAL)
pour entrainer le modele RandomForest de zone health.
"""

import random
from pathlib import Path

import pandas as pd

try:
    from app.services.ai_rules import compute_health_score, evaluate_rules
except ImportError:
    from ai_rules import compute_health_score, evaluate_rules


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Scenarios - plages calibrees pour equilibre
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

SCENARIOS = {
    # Tout dans les seuils sains -> 0 violations -> NORMAL
    "normal_pur": {
        "temperature":   (21.0, 29.0),
        "humidity":      (50.0, 68.0),
        "soilHumidity":  (40.0, 72.0),
        "soilEC":        (0.7,  2.0),
        "light":         (14000.0, 65000.0),
        "ppm":           (320.0,  800.0),
        "target": "NORMAL",
    },
    # Legerement hors seuils sur 1-2 parametres -> WARNING
    "warning_leger": {
        "temperature":   (30.5, 33.0),   # juste au-dessus du max tomate (30Â°)
        "humidity":      (38.0, 45.0),   # juste sous le min
        "soilHumidity":  (28.0, 35.0),   # lÃ©ger manque
        "soilEC":        (2.3,  2.8),    # lÃ©gÃ¨rement Ã©levÃ©
        "light":         (70000.0, 82000.0),
        "ppm":           (750.0, 1000.0),
        "target": "WARNING",
    },
    # Valeurs critiques sur plusieurs parametres -> CRITICAL
    "secheresse": {
        "temperature":   (34.0, 42.0),
        "humidity":      (12.0, 30.0),
        "soilHumidity":  (3.0,  20.0),
        "soilEC":        (2.8,  3.8),
        "light":         (75000.0, 100000.0),
        "ppm":           (950.0, 1500.0),
        "target": "CRITICAL",
    },
    # Chaleur extreme -> CRITICAL
    "chaleur_critique": {
        "temperature":   (37.0, 44.0),
        "humidity":      (10.0, 25.0),
        "soilHumidity":  (10.0, 30.0),
        "soilEC":        (1.8,  3.2),
        "light":         (82000.0, 100000.0),
        "ppm":           (800.0, 1500.0),
        "target": "CRITICAL",
    },
    # Mildiou - humidite haute + temp moderee + lumiere basse -> WARNING
    "mildiou": {
        "temperature":   (15.0, 22.0),
        "humidity":      (80.0, 94.0),
        "soilHumidity":  (70.0, 88.0),
        "soilEC":        (0.6,  1.8),
        "light":         (1000.0, 8000.0),
        "ppm":           (350.0, 900.0),
        "target": "WARNING",
    },
    # Stress hydrique severe -> CRITICAL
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

# Nombre de tentatives max par ligne pour atteindre le label cible
MAX_TRIES = 20

CULTURES = ["tomate", "ble", "mais", "olivier", "piment", "poivron", "pomme_de_terre", "laitue"]
SOILS    = ["argileux", "limoneux", "sableux"]

TARGET_PER_CLASS = 1000   # lignes voulues par classe finale


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Helpers
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

# JURY-FUNC: Orchestre la logique metier pour: r.
def _r(a: float, b: float) -> float:
    return round(random.uniform(a, b), 2)


# JURY-FUNC: Transforme/formate les donnees pour: build sample.
def _build_sample(scenario_cfg: dict) -> dict:
    temp = _r(*scenario_cfg["temperature"])
    return {
        "temperature":     temp,
        "humidity":        _r(*scenario_cfg["humidity"]),
        "soilHumidity":    _r(*scenario_cfg["soilHumidity"]),
        "soilTemperature": round(temp - random.uniform(2.0, 5.0), 2),
        "soilEC":          _r(*scenario_cfg["soilEC"]),
        "light":           _r(*scenario_cfg["light"]),
        "ppm":             _r(*scenario_cfg["ppm"]),
    }


# JURY-FUNC: Orchestre la logique metier pour: ml hint.
def _ml_hint(target_status: str) -> dict:
    """
    Fournit un hint ML cohÃ©rent avec le label cible pour que
    compute_health_score() ne contredise pas le scÃ©nario.
    """
    if target_status == "NORMAL":
        return {"ml_status": "NORMAL",    "anomaly_detected": False}
    if target_status == "WARNING":
        return {"ml_status": "WARNING",   "anomaly_detected": False}
    return     {"ml_status": "CRITICAL",  "anomaly_detected": True}


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Generation par scenario avec verification label
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

# JURY-FUNC: Orchestre la logique metier pour: generate for scenario.
def _generate_for_scenario(name: str, cfg: dict, count: int) -> list[dict]:
    rows = []
    target = cfg["target"]
    attempts = 0
    max_total = count * MAX_TRIES

    while len(rows) < count and attempts < max_total:
        attempts += 1
        culture = random.choice(CULTURES)
        soil    = random.choice(SOILS)
        sample  = _build_sample(cfg)

        violations = evaluate_rules(sample, culture_type=culture, soil_type=soil)
        ml_pred    = _ml_hint(target)
        score, status = compute_health_score(violations, ml_pred)

        if status != target:
            continue   # reessayer jusqu'a obtenir le bon label

        rows.append({
            "scenario":        name,
            "culture_type":    culture,
            "soil_type":       soil,
            "temperature":     sample["temperature"],
            "humidity":        sample["humidity"],
            "soilHumidity":    sample["soilHumidity"],
            "soilTemperature": sample["soilTemperature"],
            "soilEC":          sample["soilEC"],
            "light":           sample["light"],
            "ppm":             sample["ppm"],
            "violations_count": len(violations),
            "health_score":    score,
            "health_status":   status,
        })

    if len(rows) < count:
        print(f"  [WARN] {name}: seulement {len(rows)}/{count} lignes generees "
              f"(trop de rejets - verifier les plages du scenario)")
    return rows


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Equilibrage final par classe
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

# JURY-FUNC: Orchestre la logique metier pour: balance.
def _balance(df: pd.DataFrame, target_per_class: int) -> pd.DataFrame:
    """
    Sur-echantillonne les classes minoritaires par duplication aleatoire
    pour atteindre target_per_class lignes par label.
    """
    parts = []
    for label, group in df.groupby("health_status"):
        if len(group) >= target_per_class:
            parts.append(group.sample(target_per_class, random_state=42))
        else:
            extra = group.sample(
                target_per_class - len(group),
                replace=True,
                random_state=42,
            )
            parts.append(pd.concat([group, extra], ignore_index=True))
    return pd.concat(parts, ignore_index=True).sample(frac=1, random_state=42)


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Repartition des lignes par scenario
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

# On gÃ©nÃ¨re plus que nÃ©cessaire puis on Ã©quilibre
SCENARIO_COUNTS = {
    "normal_pur":       700,
    "warning_leger":    600,
    "secheresse":       500,
    "chaleur_critique": 500,
    "mildiou":          600,
    "stress_hydrique":  500,
}


# JURY-FUNC: Orchestre la logique metier pour: generate dataset.
def generate_dataset() -> pd.DataFrame:
    all_rows = []
    for name, cfg in SCENARIOS.items():
        count = SCENARIO_COUNTS[name]
        print(f"  -> Generation scenario '{name}' ({count} lignes cible label={cfg['target']})...")
        rows = _generate_for_scenario(name, cfg, count)
        all_rows.extend(rows)
        print(f"     [OK] {len(rows)} lignes generees")

    df = pd.DataFrame(all_rows)

    print("
Distribution avant equilibrage:")
    print(df["health_status"].value_counts().to_string())

    df = _balance(df, TARGET_PER_CLASS)

    return df


# JURY-FUNC: Orchestre la logique metier pour: main.
def main():
    random.seed(42)
    print("=== AgroMind - Generation dataset synthetique ===
")

    df = generate_dataset()

    output_dir = Path(__file__).resolve().parent / "ml_data"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_file = output_dir / "synthetic_health_data.csv"
    df.to_csv(output_file, index=False)

    stats = df["health_status"].value_counts()
    print(f"
Dataset sauvegarde: {output_file}")
    print(f"Total lignes: {len(df)}")
    print("
Distribution finale health_status:")
    print(f"  NORMAL:   {int(stats.get('NORMAL', 0))}")
    print(f"  WARNING:  {int(stats.get('WARNING', 0))}")
    print(f"  CRITICAL: {int(stats.get('CRITICAL', 0))}")
    print("
[OK] Pret pour train_models.py")


if __name__ == "__main__":
    main()



