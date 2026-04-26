"""
ai_rules.py - Rule-based recommendation engine for AgroMind.

Provides:
- get_contextual_thresholds(): Sensor thresholds by crop & soil type
- evaluate_rules(): Generate actionable recommendations from sensor data
- compute_health_score(): Calculate zone health (0-100) with status
- detect_disease_risk(): Identify disease/stress risks from sensor combinations
"""

from copy import deepcopy

# ══════════════════════════════════════════════════════════════════════════════
# DEFAULT THRESHOLDS
# ══════════════════════════════════════════════════════════════════════════════

DEFAULT_THRESHOLDS = {
    "temperature": {"min": 18.0, "max": 32.0},
    "humidity": {"min": 40.0, "max": 70.0},
    "soilHumidity": {"min": 30.0, "max": 80.0},
    "soilTemperature": {"min": 15.0, "max": 28.0},
    "soilEC": {"min": 0.5, "max": 2.5},
    "light": {"min": 10000.0, "max": 80000.0},
    "ppm": {"max": 1000.0},
}


# Hardcoded demo profiles for crops.
# These can be moved later to DB tables (crop_profiles / soil_profiles).
CROP_PROFILES = {
    "tomate": {
        "temperature": {"min": 20.0, "max": 30.0},
        "humidity": {"min": 55.0, "max": 75.0},
        "soilHumidity": {"min": 45.0, "max": 75.0},
        "soilTemperature": {"min": 18.0, "max": 26.0},
        "light": {"min": 18000.0, "max": 70000.0},
    },
    "ble": {
        "temperature": {"min": 14.0, "max": 28.0},
        "humidity": {"min": 35.0, "max": 65.0},
        "soilHumidity": {"min": 30.0, "max": 60.0},
        "soilTemperature": {"min": 12.0, "max": 24.0},
    },
    "mais": {
        "temperature": {"min": 18.0, "max": 33.0},
        "humidity": {"min": 40.0, "max": 70.0},
        "soilHumidity": {"min": 35.0, "max": 68.0},
        "soilTemperature": {"min": 16.0, "max": 28.0},
    },
}


SOIL_ADJUSTMENTS = {
    # Retains water longer -> lower irrigation threshold.
    "argileux": {"soilHumidity": {"min_delta": -5.0, "max_delta": -3.0}, "soilEC": {"max_delta": -0.2}},
    # Balanced behavior -> keep defaults.
    "limoneux": {"soilHumidity": {"min_delta": 0.0, "max_delta": 0.0}},
    # Drains quickly -> higher minimum humidity target.
    "sableux": {"soilHumidity": {"min_delta": 6.0, "max_delta": 4.0}, "soilEC": {"max_delta": 0.2}},
}


CULTURE_ALIASES = {
    "wheat": "ble",
    "blé": "ble",
    "corn": "mais",
}

SOIL_ALIASES = {
    "clay": "argileux",
    "loam": "limoneux",
    "sandy": "sableux",
}


# ══════════════════════════════════════════════════════════════════════════════
# HELPER FUNCTIONS
# ══════════════════════════════════════════════════════════════════════════════

def _normalize(value: str | None, aliases: dict[str, str]) -> str:
    """Normalize and alias a string value (e.g., 'wheat' -> 'ble')."""
    if not value:
        return ""
    cleaned = str(value).strip().lower()
    return aliases.get(cleaned, cleaned)


def get_contextual_thresholds(culture_type: str | None = None, soil_type: str | None = None) -> dict:
    """
    Get contextual sensor thresholds based on crop and soil type.
    
    Args:
        culture_type: e.g., "tomate", "ble", "mais"
        soil_type: e.g., "argileux", "limoneux", "sableux"
    
    Returns:
        dict: Thresholds with min/max for each sensor parameter
    """
    thresholds = deepcopy(DEFAULT_THRESHOLDS)

    culture = _normalize(culture_type, CULTURE_ALIASES)
    soil = _normalize(soil_type, SOIL_ALIASES)

    crop_profile = CROP_PROFILES.get(culture, {})
    for parameter, limits in crop_profile.items():
        if parameter not in thresholds:
            thresholds[parameter] = {}
        thresholds[parameter].update(limits)

    soil_adjustment = SOIL_ADJUSTMENTS.get(soil, {})
    soil_hum_adj = soil_adjustment.get("soilHumidity", {})
    if soil_hum_adj:
        thresholds["soilHumidity"]["min"] += soil_hum_adj.get("min_delta", 0.0)
        thresholds["soilHumidity"]["max"] += soil_hum_adj.get("max_delta", 0.0)

    soil_ec_adj = soil_adjustment.get("soilEC", {})
    if soil_ec_adj:
        thresholds["soilEC"]["min"] += soil_ec_adj.get("min_delta", 0.0)
        thresholds["soilEC"]["max"] += soil_ec_adj.get("max_delta", 0.0)

    return thresholds


def evaluate_rules(data: dict, culture_type: str | None = None, soil_type: str | None = None) -> list:
    """
    Evaluate sensor data against contextual rules and return recommendations.
    
    Args:
        data: Dict with sensor readings (temperature, humidity, soilHumidity, etc.)
        culture_type: Crop type (e.g., "tomate")
        soil_type: Soil type (e.g., "argileux")
    
    Returns:
        list: Recommendation dicts with keys: parameter, issue, action, criticality
    """
    thresholds = get_contextual_thresholds(culture_type, soil_type)
    recommendations = []

    temp = data.get("temperature")
    if temp is not None:
        if temp < thresholds["temperature"]["min"]:
            recommendations.append({"parameter": "temperature", "issue": "Too low", "action": "Activer le chauffage", "criticality": "high"})
        elif temp > thresholds["temperature"]["max"]:
            recommendations.append({"parameter": "temperature", "issue": "Too high", "action": "Activer la ventilation / ombrage", "criticality": "high"})

    soil_hum = data.get("soilHumidity")
    if soil_hum is not None:
        if soil_hum < thresholds["soilHumidity"]["min"]:
            recommendations.append({"parameter": "soilHumidity", "issue": "Too low", "action": "Irriguer 12 min puis re-mesurer", "criticality": "high"})
        elif soil_hum > thresholds["soilHumidity"]["max"]:
            recommendations.append({"parameter": "soilHumidity", "issue": "Too high", "action": "Arreter l'irrigation et drainer", "criticality": "medium"})

    hum = data.get("humidity")
    if hum is not None:
        if hum < thresholds["humidity"]["min"]:
            recommendations.append({"parameter": "humidity", "issue": "Too low", "action": "Activer la brumisation", "criticality": "medium"})
        elif hum > thresholds["humidity"]["max"]:
            recommendations.append({"parameter": "humidity", "issue": "Too high", "action": "Augmenter la ventilation", "criticality": "medium"})

    ppm = data.get("ppm")
    if ppm is not None and ppm > thresholds["ppm"]["max"]:
        recommendations.append({"parameter": "airQualityPPM", "issue": "Poor quality", "action": "Renouveler l'air immediatement", "criticality": "high"})

    light = data.get("light")
    if light is not None:
        if light < thresholds["light"]["min"]:
            recommendations.append({"parameter": "light", "issue": "Too low", "action": "Activer l'eclairage artificiel", "criticality": "low"})
        elif light > thresholds["light"]["max"]:
            recommendations.append({"parameter": "light", "issue": "Too high", "action": "Deployer les filets d'ombrage", "criticality": "medium"})

    ec = data.get("soilEC")
    if ec is not None:
        if ec < thresholds["soilEC"]["min"]:
            recommendations.append({"parameter": "soilEC", "issue": "Too low", "action": "Ajouter fertilisant faible dose", "criticality": "medium"})
        elif ec > thresholds["soilEC"]["max"]:
            recommendations.append({"parameter": "soilEC", "issue": "Too high", "action": "Rincer le sol (flushing)", "criticality": "high"})

    soil_temp = data.get("soilTemperature")
    if soil_temp is not None:
        if soil_temp < thresholds["soilTemperature"]["min"]:
            recommendations.append({"parameter": "soilTemperature", "issue": "Too low", "action": "Rechauffer la zone racinaire", "criticality": "medium"})
        elif soil_temp > thresholds["soilTemperature"]["max"]:
            recommendations.append({"parameter": "soilTemperature", "issue": "Too high", "action": "Refroidir le sol / ombrage", "criticality": "medium"})

    return recommendations


def compute_health_score(
    rules_violations: list,
    ml_prediction: dict | None = None,
    weather_context: dict | None = None,
    diseases: list | None = None
) -> tuple[int, str]:
    """
    Compute zone health score (0-100) and status from rules + ML.
    
    Args:
        rules_violations: List of rule violations from evaluate_rules()
        ml_prediction: Dict from ml_engine.predict_state()
        weather_context: Dict with weather alerts (e.g., canicule, gel)
        diseases: List of detected disease risks
    
    Returns:
        tuple: (score: int 0-100, status: str "NORMAL"/"WARNING"/"CRITICAL")
    """
    score = 100

    for violation in rules_violations:
        criticality = (violation.get("criticality") or "medium").lower()
        if criticality == "high":
            score -= 20
        elif criticality == "medium":
            score -= 10
        else:
            score -= 5

    if ml_prediction:
        if ml_prediction.get("anomaly_detected"):
            score -= 15

        ml_status = (ml_prediction.get("ml_status") or "").upper()
        if ml_status == "CRITICAL":
            score -= 15
        elif ml_status == "WARNING":
            score -= 8

    # Apply weather-based malus
    try:
        if weather_context:
            alert = (weather_context.get("weather_alert") or "").lower()
            if alert in ("canicule", "gel"):
                score -= 10
    except Exception:
        pass

    # Apply disease penalties
    try:
        if diseases:
            for d in diseases:
                level = (d.get("risk_level") or "").lower()
                if level == "high":
                    score -= 25
                elif level == "medium":
                    score -= 12
    except Exception:
        pass

    score = max(0, min(100, int(round(score))))
    if score >= 80:
        status = "NORMAL"
    elif score >= 50:
        status = "WARNING"
    else:
        status = "CRITICAL"

    return score, status


# ══════════════════════════════════════════════════════════════════════════════
# DISEASE DETECTION
# ══════════════════════════════════════════════════════════════════════════════

_DISEASE_CROP_OVERRIDES = {
    "tomate": {
        "mildiou_hum_air_min":       75.0,
        "mildiou_temp_max":          24.0,
        "stress_hydrique_sol_max":   30.0,
    },
    "ble": {
        "stress_hydrique_sol_max":   32.0,
    },
    "mais": {
        "brulure_temp_min":          33.0,
    },
}


def detect_disease_risk(
    data: dict,
    culture_type: str | None = None,
    soil_type: str | None = None,
) -> list[dict]:
    """
    Analyze sensor combinations to detect disease or physiological stress risks.
    
    Args:
        data: Sensor readings dict
        culture_type: Crop type
        soil_type: Soil type
    
    Returns:
        list: Disease risk dicts with keys:
        - disease_name: name of disease/risk
        - risk_level: "low", "medium", or "high"
        - symptoms: description
        - recommended_action: action to take
        - capteurs_impliques: sensor list involved
    """
    culture = _normalize(culture_type, CULTURE_ALIASES)
    overrides = _DISEASE_CROP_OVERRIDES.get(culture, {})

    hum_air   = data.get("humidity")
    temp      = data.get("temperature")
    light     = data.get("light")
    hum_sol   = data.get("soilHumidity")
    ec_sol    = data.get("soilEC")

    risks = []

    # ── 1. MILDIOU ──────────────────────────────────────────────────
    mildiou_hum_min  = overrides.get("mildiou_hum_air_min", 80.0)
    mildiou_temp_max = overrides.get("mildiou_temp_max", 24.0)

    if (
        hum_air  is not None and hum_air  >= mildiou_hum_min
        and temp is not None and 13.0 <= temp <= mildiou_temp_max
        and light is not None and light <= 8000.0
    ):
        level = "high" if hum_air >= 90.0 else "medium"
        risks.append({
            "disease_name":       "mildiou",
            "risk_level":         level,
            "symptoms":           (
                f"Humidité air élevée ({hum_air:.0f}%) avec température "
                f"modérée ({temp:.1f}°C) et faible luminosité"
            ),
            "recommended_action": (
                "Appliquer fongicide préventif, augmenter ventilation"
            ),
            "capteurs_impliques": ["hum_air", "temperature", "light"],
        })

    # ── 2. STRESS HYDRIQUE ──────────────────────────────────────────
    stress_sol_max = overrides.get("stress_hydrique_sol_max", 25.0)

    if (
        hum_sol is not None and hum_sol <= stress_sol_max
        and temp  is not None and temp  >= 30.0
    ):
        level = "high" if hum_sol <= 15.0 else "medium"
        risks.append({
            "disease_name":       "stress_hydrique",
            "risk_level":         level,
            "symptoms":           (
                f"Sol trop sec ({hum_sol:.0f}%) avec température élevée ({temp:.1f}°C)"
            ),
            "recommended_action": (
                "Irrigation immédiate, vérifier le mulching"
            ),
            "capteurs_impliques": ["soilHumidity", "temperature"],
        })

    # ── 3. BRÛLURE FOLIAIRE ─────────────────────────────────────────
    brulure_temp_min = overrides.get("brulure_temp_min", 34.0)

    if (
        light is not None and light >= 85000.0
        and temp  is not None and temp  >= brulure_temp_min
    ):
        level = "high" if light >= 95000.0 else "medium"
        risks.append({
            "disease_name":       "brulure_foliaire",
            "risk_level":         level,
            "symptoms":           (
                f"Lumière critique ({light:.0f} lux) avec température élevée ({temp:.1f}°C)"
            ),
            "recommended_action": (
                "Déployer filets d'ombrage, augmenter irrigation"
            ),
            "capteurs_impliques": ["light", "temperature"],
        })

    # ── 4. SALINITÉ EXCESSIVE ───────────────────────────────────────
    if ec_sol is not None and ec_sol >= 3.0:
        level = "high" if ec_sol >= 4.0 else "medium"
        risks.append({
            "disease_name":       "salinite_excessive",
            "risk_level":         level,
            "symptoms":           f"Conductivité élevée ({ec_sol:.2f} mS/cm) — stress salin",
            "recommended_action": (
                "Lessivage du sol, suspendre fertigation, vérifier eau d'irrigation"
            ),
            "capteurs_impliques": ["soilEC"],
        })

    # ── 5. POURRITURE RACINES ───────────────────────────────────────
    if hum_sol is not None and hum_sol >= 85.0:
        level = "high" if hum_sol >= 92.0 else "medium"
        risks.append({
            "disease_name":       "pourriture_racines",
            "risk_level":         level,
            "symptoms":           f"Sol saturé en eau ({hum_sol:.0f}%) — conditions anaérobies",
            "recommended_action": (
                "Arrêter irrigation, améliorer drainage, inspecter racines"
            ),
            "capteurs_impliques": ["soilHumidity"],
        })

    # ── 6. COUP DE CHALEUR ──────────────────────────────────────────
    if (
        temp    is not None and temp    >= 38.0
        and hum_air is not None and hum_air <= 35.0
    ):
        risks.append({
            "disease_name":       "coup_de_chaleur",
            "risk_level":         "high",
            "symptoms":           (
                f"Température extrême ({temp:.1f}°C) avec air très sec ({hum_air:.0f}%)"
            ),
            "recommended_action": (
                "Ombrage urgent + brumisation, irrigation refroidissement"
            ),
            "capteurs_impliques": ["temperature", "hum_air"],
        })

    return risks
