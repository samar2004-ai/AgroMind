"""
ai_rules.py - Rule-based recommendation engine for AgroMind.

Fournit:
- get_contextual_thresholds(): seuils capteurs selon culture et type de sol
- evaluate_rules(): recommandations actionnables a partir des mesures
- compute_health_score(): score de sante de zone (0-100) avec statut
- detect_disease_risk(): risques maladie/stress a partir des combinaisons capteurs
"""

from copy import deepcopy

# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â
# DEFAULT THRESHOLDS
# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â

DEFAULT_THRESHOLDS = {
    "temperature": {"min": 18.0, "max": 32.0},
    "humidity": {"min": 40.0, "max": 70.0},
    "soilHumidity": {"min": 30.0, "max": 80.0},
    "soilTemperature": {"min": 15.0, "max": 28.0},
    "soilEC": {"min": 0.5, "max": 2.5},
    "light": {"min": 10000.0, "max": 80000.0},
    "ppm": {"max": 1000.0},
}


# Profils demo des cultures.
# Ces profils pourront etre deplaces plus tard vers des tables DB
# (profils_cultures / profils_sols).
CROP_PROFILES = {
    "tomate": {
        "temperature":     {"min": 18.0, "max": 30.0},
        "humidity":        {"min": 50.0, "max": 80.0},
        "soilHumidity":    {"min": 55.0, "max": 80.0},
        "soilTemperature": {"min": 15.0, "max": 25.0},
        "soilEC":          {"min": 0.8,  "max": 3.0},
        "light":           {"min": 25000.0, "max": 85000.0},
        "ppm":             {"min": 300.0, "max": 700.0},
    },

    "ble": {
        "temperature":     {"min": 10.0, "max": 24.0},
        "humidity":        {"min": 40.0, "max": 70.0},
        "soilHumidity":    {"min": 40.0, "max": 65.0},
        "soilTemperature": {"min": 8.0,  "max": 20.0},
        "soilEC":          {"min": 0.3,  "max": 2.0},
        "light":           {"min": 20000.0, "max": 70000.0},
        "ppm":             {"min": 300.0, "max": 600.0},
    },

    "mais": {
        "temperature":     {"min": 18.0, "max": 33.0},
        "humidity":        {"min": 45.0, "max": 75.0},
        "soilHumidity":    {"min": 50.0, "max": 75.0},
        "soilTemperature": {"min": 15.0, "max": 28.0},
        "soilEC":          {"min": 0.5,  "max": 2.5},
        "light":           {"min": 30000.0, "max": 90000.0},
        "ppm":             {"min": 300.0, "max": 700.0},
    },

    "olivier": {
        "temperature":     {"min": 10.0, "max": 36.0},
        "humidity":        {"min": 25.0, "max": 60.0},
        "soilHumidity":    {"min": 20.0, "max": 50.0},
        "soilTemperature": {"min": 8.0,  "max": 30.0},
        "soilEC":          {"min": 0.3,  "max": 3.5},
        "light":           {"min": 40000.0, "max": 95000.0},
        "ppm":             {"min": 300.0, "max": 600.0},
    },

    "piment": {
        "temperature":     {"min": 20.0, "max": 33.0},
        "humidity":        {"min": 50.0, "max": 75.0},
        "soilHumidity":    {"min": 50.0, "max": 70.0},
        "soilTemperature": {"min": 18.0, "max": 28.0},
        "soilEC":          {"min": 0.8,  "max": 2.8},
        "light":           {"min": 30000.0, "max": 85000.0},
        "ppm":             {"min": 300.0, "max": 700.0},
    },

    "poivron": {
        "temperature":     {"min": 18.0, "max": 30.0},
        "humidity":        {"min": 55.0, "max": 80.0},
        "soilHumidity":    {"min": 55.0, "max": 75.0},
        "soilTemperature": {"min": 16.0, "max": 26.0},
        "soilEC":          {"min": 0.8,  "max": 2.5},
        "light":           {"min": 30000.0, "max": 80000.0},
        "ppm":             {"min": 300.0, "max": 700.0},
    },

    "pomme_de_terre": {
        "temperature":     {"min": 14.0, "max": 24.0},
        "humidity":        {"min": 60.0, "max": 85.0},
        "soilHumidity":    {"min": 60.0, "max": 80.0},
        "soilTemperature": {"min": 10.0, "max": 20.0},
        "soilEC":          {"min": 0.5,  "max": 2.5},
        "light":           {"min": 20000.0, "max": 60000.0},
        "ppm":             {"min": 300.0, "max": 700.0},
    },

    "laitue": {
        "temperature":     {"min": 8.0,  "max": 21.0},
        "humidity":        {"min": 60.0, "max": 85.0},
        "soilHumidity":    {"min": 55.0, "max": 75.0},
        "soilTemperature": {"min": 7.0,  "max": 18.0},
        "soilEC":          {"min": 0.5,  "max": 1.8},
        "light":           {"min": 12000.0, "max": 45000.0},
        "ppm":             {"min": 300.0, "max": 600.0},
    },
}


SOIL_ADJUSTMENTS = {
    # Retient l eau plus longtemps -> seuil d irrigation plus bas.
    "argileux": {"soilHumidity": {"min_delta": -5.0, "max_delta": -3.0}, "soilEC": {"max_delta": -0.2}},
    # Comportement equilibre -> seuils de base.
    "limoneux": {"soilHumidity": {"min_delta": 0.0, "max_delta": 0.0}},
    # Draine vite -> humidite minimale cible plus haute.
    "sableux": {"soilHumidity": {"min_delta": 6.0, "max_delta": 4.0}, "soilEC": {"max_delta": 0.2}},
    # Sols intermediaires de plein champ: on adapte l irrigation sans bloquer la culture.
    "sablo-limoneux": {"soilHumidity": {"min_delta": 3.0, "max_delta": 2.0}, "soilEC": {"max_delta": 0.1}},
    "argilo-limoneux": {"soilHumidity": {"min_delta": -2.0, "max_delta": -1.0}, "soilEC": {"max_delta": -0.1}},
    "limono-argileux": {"soilHumidity": {"min_delta": -2.0, "max_delta": -1.0}, "soilEC": {"max_delta": -0.1}},
    # Sol calcaire: pas de blocage culture; les conseils se basent sur l EC et l eau mesurees.
    "calcaire": {"soilHumidity": {"min_delta": 1.0, "max_delta": 1.0}, "soilEC": {"max_delta": -0.1}},
}


CULTURE_ALIASES = {
    "olive":          "olivier",
    "olivier":        "olivier",
    "pomme de terre": "pomme_de_terre",
    "potato":         "pomme_de_terre",
    "pomme_de_terre": "pomme_de_terre",
    "pomme":          "pomme_de_terre",
    "pepper":         "poivron",
    "poivron":        "poivron",
    "lettuce":        "laitue",
    "laitue":         "laitue",
    "chili":          "piment",
    "piment":         "piment",
    "wheat":          "ble",
    "corn":           "mais",
}

SOIL_ALIASES = {
    "clay": "argileux",
    "clayey": "argileux",
    "loam": "limoneux",
    "silt": "limoneux",
    "silty": "limoneux",
    "sandy": "sableux",
    "sandy loam": "sablo-limoneux",
    "sablo limoneux": "sablo-limoneux",
    "clay loam": "argilo-limoneux",
    "argilo limoneux": "argilo-limoneux",
    "limono argileux": "limono-argileux",
    "calcareous": "calcaire",
    "limestone": "calcaire",
}


# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â
# HELPER FUNCTIONS
# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â

def _normalize(value: str | None, aliases: dict[str, str]) -> str:
    """Normalize and alias a string value (e.g., 'wheat' -> 'ble')."""
    if not value:
        return ""
    cleaned = str(value).strip().lower()
    return aliases.get(cleaned, cleaned)


def _soil_humidity_action(issue: str, soil: str) -> str:
    if issue == "low":
        if soil == "sableux":
            return "Irriguer en cycle court puis re-mesurer; ce sol se desseche vite"
        if soil == "sablo-limoneux":
            return "Irriguer en apport modere le matin puis verifier l humidite apres 30 min"
        if soil in {"argileux", "argilo-limoneux", "limono-argileux"}:
            return "Irriguer par petites doses et verifier que l eau penetre sans stagnation"
        return "Irriguer 12 min puis re-mesurer"

    if soil in {"argileux", "argilo-limoneux", "limono-argileux"}:
        return "Suspendre l irrigation et verifier les rigoles de drainage"
    if soil == "sableux":
        return "Suspendre l irrigation et recontroler le capteur; un exces durable est anormal sur sol sableux"
    return "Suspendre l irrigation et ouvrir/entretenir les rigoles de drainage"


def _soil_ec_action(issue: str, soil: str) -> str:
    if issue == "low":
        if soil == "calcaire":
            return "Fractionner le prochain apport fertilisant et recontroler l EC apres irrigation"
        return "Ajouter une fertilisation legere en petites doses puis re-mesurer l EC"

    if soil in {"sableux", "sablo-limoneux"}:
        return "Stopper la fertilisation, irriguer moderement et re-mesurer l EC apres drainage"
    return "Stopper la fertilisation, faire un arrosage de lessivage controle et re-mesurer l EC"


def get_contextual_thresholds(culture_type: str | None = None, soil_type: str | None = None) -> dict:
    """
    Retourne les seuils capteurs selon la culture et le type de sol.
    
    Args:
        culture_type: ex. "tomate", "ble", "mais"
        soil_type: ex. "argileux", "limoneux", "sableux"
    
    Returns:
        dict: seuils min/max par parametre capteur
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
    Evalue les mesures capteurs avec les regles contextuelles.
    
    Args:
        data: mesures capteurs (temperature, humidity, soilHumidity, etc.)
        culture_type: type de culture (ex. "tomate")
        soil_type: type de sol (ex. "argileux")
    
    Returns:
        list: recommandations avec parameter, issue, action, criticality
    """
    thresholds = get_contextual_thresholds(culture_type, soil_type)
    soil = _normalize(soil_type, SOIL_ALIASES)
    recommendations = []

    temp = data.get("temperature")
    if temp is not None:
        if temp < thresholds["temperature"]["min"]:
            recommendations.append({"parameter": "temperature", "issue": "Trop bas", "action": "Reporter l'arrosage jusqu'au lever du jour et surveiller la culture.", "criticality": "high"})
        elif temp > thresholds["temperature"]["max"]:
            recommendations.append({"parameter": "temperature", "issue": "Trop eleve", "action": "Arroser tot le matin ou en fin de journee et reduire l'arrosage en pleine chaleur.", "criticality": "high"})

    soil_hum = data.get("soilHumidity")
    if soil_hum is not None:
        if soil_hum < thresholds["soilHumidity"]["min"]:
            recommendations.append({"parameter": "soilHumidity", "issue": "Trop bas", "action": _soil_humidity_action("low", soil), "criticality": "high"})
        elif soil_hum > thresholds["soilHumidity"]["max"]:
            recommendations.append({"parameter": "soilHumidity", "issue": "Trop eleve", "action": _soil_humidity_action("high", soil), "criticality": "medium"})

    hum = data.get("humidity")
    if hum is not None:
        if hum < thresholds["humidity"]["min"]:
            recommendations.append({"parameter": "humidity", "issue": "Trop bas", "action": "Faire un arrosage leger en deux periodes (matin et fin de journee).", "criticality": "medium"})
        elif hum > thresholds["humidity"]["max"]:
            recommendations.append({"parameter": "humidity", "issue": "Trop eleve", "action": "Eviter l'arrosage de nuit.", "criticality": "medium"})

    ppm = data.get("ppm")
    ppm_min = thresholds["ppm"].get("min")
    ppm_max = thresholds["ppm"].get("max")
    if ppm is not None:
        if ppm_min is not None and ppm < ppm_min:
            recommendations.append({"parameter": "airQualityPPM", "issue": "Trop bas", "action": "Refaire la mesure et verifier le capteur.", "criticality": "medium"})
        elif ppm_max is not None and ppm > ppm_max:
            recommendations.append({"parameter": "airQualityPPM", "issue": "Qualite degradee", "action": "Eloigner les sources de fumee/poussiere puis refaire la mesure.", "criticality": "high"})

    light = data.get("light")
    if light is not None:
        if light < thresholds["light"]["min"]:
            recommendations.append({"parameter": "light", "issue": "Trop bas", "action": "Verifier l'emplacement de la culture et l'acces a la lumiere.", "criticality": "low"})
        elif light > thresholds["light"]["max"]:
            recommendations.append({"parameter": "light", "issue": "Trop eleve", "action": "Mettre un ombrage partiel aux heures de forte chaleur.", "criticality": "medium"})

    ec = data.get("soilEC")
    if ec is not None:
        if ec < thresholds["soilEC"]["min"]:
            recommendations.append({"parameter": "soilEC", "issue": "Trop bas", "action": _soil_ec_action("low", soil), "criticality": "medium"})
        elif ec > thresholds["soilEC"]["max"]:
            recommendations.append({"parameter": "soilEC", "issue": "Trop eleve", "action": _soil_ec_action("high", soil), "criticality": "high"})

    soil_temp = data.get("soilTemperature")
    if soil_temp is not None:
        if soil_temp < thresholds["soilTemperature"]["min"]:
            recommendations.append({"parameter": "soilTemperature", "issue": "Trop bas", "action": "Reporter l'arrosage au moment ou la temperature remonte.", "criticality": "medium"})
        elif soil_temp > thresholds["soilTemperature"]["max"]:
            recommendations.append({"parameter": "soilTemperature", "issue": "Trop eleve", "action": "Faire un arrosage leger matin/soir et ajouter un ombrage partiel.", "criticality": "medium"})

    return recommendations


def _score_between(value, low: float, high: float, points: float) -> float:
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return 0.0
    if numeric <= low:
        return 0.0
    if numeric >= high:
        return points
    return ((numeric - low) / (high - low)) * points


def evaluate_fire_risk(data: dict, threshold: int = 70) -> dict | None:
    """
    Calcule un score incendie 0..100 depuis MQ135/PPM + chaleur + air sec.
    Retourne une alerte seulement si le score atteint le seuil demande.
    """
    ppm = data.get("ppm")
    temp = data.get("temperature")
    hum_air = data.get("humidity")
    ppm_delta = data.get("ppm_delta")

    score = 0.0
    score += _score_between(ppm, 800.0, 2000.0, 60.0)
    score += _score_between(temp, 32.0, 45.0, 25.0)

    try:
        humidity_value = float(hum_air)
        if humidity_value < 45.0:
            score += _score_between(45.0 - humidity_value, 0.0, 30.0, 15.0)
    except (TypeError, ValueError):
        pass

    score += _score_between(ppm_delta, 100.0, 700.0, 15.0)
    score = max(0, min(100, int(round(score))))
    if score < threshold:
        return None

    details = []
    if ppm is not None:
        details.append(f"gaz={float(ppm):.0f}ppm")
    if temp is not None:
        details.append(f"temp={float(temp):.1f}C")
    if hum_air is not None:
        details.append(f"hum={float(hum_air):.0f}%")
    if ppm_delta is not None and float(ppm_delta) > 0:
        details.append(f"+{float(ppm_delta):.0f}ppm")

    return {
        "parameter": "fire_risk",
        "issue": f"Risque incendie {score}%",
        "action": (
            f"Risque incendie estime a {score}% ({', '.join(details)}). "
            "Verifiez immediatement la zone et appelez les secours si fumee/flammes visibles."
        ),
        "criticality": "high",
        "fire_risk_score": score,
        "sms_required": True,
    }


def compute_health_score(
    rules_violations: list,
    ml_prediction: dict | None = None,
    weather_context: dict | None = None,
    diseases: list | None = None
) -> tuple[int, str]:
    """
    Calcule le score de sante de zone (0-100) avec les regles + ML.
    
    Args:
        rules_violations: liste des violations issues de evaluate_rules()
        ml_prediction: resultat de ml_engine.predict_state()
        weather_context: alertes meteo (ex. canicule, gel)
        diseases: risques maladie detectes
    
    Returns:
        tuple: (score: int 0-100, status: "NORMAL"/"WARNING"/"CRITICAL")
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


# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â
# DISEASE DETECTION
# Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â

_DISEASE_CROP_OVERRIDES = {
    "tomate": {
        "mildiou_hum_air_min":       75.0,
        "mildiou_temp_max":          24.0,
        "stress_hydrique_sol_max":   30.0,
    },
    "pomme_de_terre": {
        "mildiou_hum_air_min":       72.0,
        "mildiou_temp_max":          22.0,
        "stress_hydrique_sol_max":   34.0,
    },
    "poivron": {
        "mildiou_hum_air_min":       78.0,
        "mildiou_temp_max":          25.0,
        "stress_hydrique_sol_max":   32.0,
    },
    "piment": {
        "mildiou_hum_air_min":       78.0,
        "mildiou_temp_max":          25.0,
        "stress_hydrique_sol_max":   30.0,
        "brulure_temp_min":          35.0,
    },
    "laitue": {
        "mildiou_hum_air_min":       76.0,
        "mildiou_temp_max":          22.0,
        "stress_hydrique_sol_max":   35.0,
    },
    "olivier": {
        "stress_hydrique_sol_max":   20.0,
        "brulure_temp_min":          36.0,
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
    Analyze sensor combinations and return simple disease/stress risks.
    Champs retournes:
    - disease_name
    - risk_level: low | medium | high
    - symptoms
    - recommended_action
    - capteurs_impliques
    """
    culture = _normalize(culture_type, CULTURE_ALIASES)
    overrides = _DISEASE_CROP_OVERRIDES.get(culture, {})

    hum_air = data.get("humidity")
    temp = data.get("temperature")
    light = data.get("light")
    hum_sol = data.get("soilHumidity")
    ec_sol = data.get("soilEC")

    risks = []

    # 1) Mildiou
    mildiou_hum_min = overrides.get("mildiou_hum_air_min", 80.0)
    mildiou_temp_max = overrides.get("mildiou_temp_max", 24.0)
    if (
        hum_air is not None and hum_air >= mildiou_hum_min
        and temp is not None and 13.0 <= temp <= mildiou_temp_max
        and light is not None and light <= 8000.0
    ):
        level = "high" if hum_air >= 90.0 else "medium"
        risks.append({
            "disease_name": "mildiou",
            "risk_level": level,
            "symptoms": f"Humidite air elevee ({hum_air:.0f}%), temperature moderee ({temp:.1f} C), faible lumiere.",
            "recommended_action": "Traitement preventif et reduire l'humidite autour des plants.",
            "capteurs_impliques": ["hum_air", "temperature", "light"],
        })

    # 2) Stress hydrique
    stress_sol_max = overrides.get("stress_hydrique_sol_max", 25.0)
    if hum_sol is not None and hum_sol <= stress_sol_max and temp is not None and temp >= 30.0:
        level = "high" if hum_sol <= 15.0 else "medium"
        risks.append({
            "disease_name": "stress_hydrique",
            "risk_level": level,
            "symptoms": f"Sol trop sec ({hum_sol:.0f}%) avec temperature elevee ({temp:.1f} C).",
            "recommended_action": "Lancer une irrigation courte puis re-mesurer.",
            "capteurs_impliques": ["soilHumidity", "temperature"],
        })

    # 3) Brulure foliaire
    brulure_temp_min = overrides.get("brulure_temp_min", 34.0)
    if light is not None and light >= 85000.0 and temp is not None and temp >= brulure_temp_min:
        level = "high" if light >= 95000.0 else "medium"
        risks.append({
            "disease_name": "brulure_foliaire",
            "risk_level": level,
            "symptoms": f"Lumiere tres forte ({light:.0f} lux) avec temperature elevee ({temp:.1f} C).",
            "recommended_action": "Ajouter ombrage et reduire stress thermique.",
            "capteurs_impliques": ["light", "temperature"],
        })

    # 4) Salinite excessive
    if ec_sol is not None and ec_sol >= 3.0:
        level = "high" if ec_sol >= 4.0 else "medium"
        risks.append({
            "disease_name": "salinite_excessive",
            "risk_level": level,
            "symptoms": f"EC sol elevee ({ec_sol:.2f} mS/cm).",
            "recommended_action": "Faire un rincage du sol et controler la fertigation.",
            "capteurs_impliques": ["soilEC"],
        })

    # 5) Pourriture racines
    if hum_sol is not None and hum_sol >= 85.0:
        level = "high" if hum_sol >= 92.0 else "medium"
        risks.append({
            "disease_name": "pourriture_racines",
            "risk_level": level,
            "symptoms": f"Sol trop humide ({hum_sol:.0f}%).",
            "recommended_action": "Arreter irrigation et ameliorer drainage.",
            "capteurs_impliques": ["soilHumidity"],
        })

    # 6) Coup de chaleur
    if temp is not None and temp >= 38.0 and hum_air is not None and hum_air <= 35.0:
        risks.append({
            "disease_name": "coup_de_chaleur",
            "risk_level": "high",
            "symptoms": f"Temperature extreme ({temp:.1f} C) avec air sec ({hum_air:.0f}%).",
            "recommended_action": "Ombrage urgent et refroidissement par irrigation controlee.",
            "capteurs_impliques": ["temperature", "hum_air"],
        })

    return risks


