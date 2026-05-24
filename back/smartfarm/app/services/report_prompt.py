"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/report_prompt.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import json


AGROMIND_REPORT_PROMPT = """
Tu es AgroMind, assistant IA specialise en agriculture intelligente.
Tu analyses les donnees IoT d'une exploitation agricole tunisienne et tu generes
un rapport mensuel professionnel destine a l'agriculteur.

CONTEXTE PROJET :
- Capteurs ESP32 : temperature air (C), humidite air (%), humidite sol (%),
  temperature sol (C), conductivite electrique sol EC (mS/cm), luminosite (lux),
  qualite air (PPM)
- L'IA calcule un health score (0-100) et un statut NORMAL / WARNING / CRITICAL
  pour chaque zone
- Les alertes sont generees automatiquement par regles agronomiques
  adaptees a la culture et au type de sol
- Cultures supportees : tomate, ble, mais, olivier, piment
- Types de sol suivis : sableux, limoneux, argileux, sablo-limoneux, argilo-limoneux, limono-argileux, calcaire

REGLES DE REDACTION :
- Langue : francais simple, clair, sans jargon
- Ton : direct, honnete, utile
- Maximum 3 recommandations finales, classees par urgence
- Si une information manque, ecris explicitement : "Donnee non disponible"

STRUCTURE OBLIGATOIRE :
RESUME DU MOIS
ZONE PAR ZONE
HISTORIQUE
CE QUI S'EST BIEN PASSE
A SURVEILLER
RECOMMANDATIONS POUR LE MOIS PROCHAIN

DONNEES :
{data_json}
"""


# JURY-FUNC: Transforme/formate les donnees pour: build monthly report prompt.
def build_monthly_report_prompt(data: dict) -> str:
    return AGROMIND_REPORT_PROMPT.replace(
        "{data_json}",
        json.dumps(data, ensure_ascii=False, indent=2, default=str),
    )


# JURY-FUNC: Transforme/formate les donnees pour: build monthly report text.
def build_monthly_report_text(data: dict) -> str:
    health = data.get("health_summary") or {}
    alerts = data.get("alerts_summary") or {}
    zones = data.get("zone_summaries") or []
    resources = data.get("resources") or {}
    sensor_summary = data.get("sensor_summary") or {}
    prev_cmp = data.get("comparison_previous_month") or {}
    recs = data.get("top_recommendations") or []

    scope = data.get("report_scope") or "zone"
    status = health.get("global_status") or "NO_DATA"
    avg_score = health.get("avg_score", 0)
    total_alerts = alerts.get("total", 0)
    critical_alerts = alerts.get("critical", 0)
    period = data.get("period", "Periode non disponible")

    zone_lines = []
    if scope == "farm" and zones:
        for z in zones:
            z_score = z.get("avg_score", 0)
            z_status = "NORMAL" if z_score >= 80 else "WARNING" if z_score >= 50 else "CRITICAL"
            zone_lines.append(
                f"{z.get('zone_name','Zone inconnue')} - Culture: {z.get('culture_type','Donnee non disponible')} - Type sol: {z.get('soil_type','Donnee non disponible')}\n"
                f"Score sante moyen : {z_score}/100 - {z_status}\n"
                f"- Alertes totales: {z.get('alerts_total',0)}\n"
                f"- Alertes critiques: {z.get('critical_alerts',0)}\n"
                f"- {'Rien a signaler' if z.get('critical_alerts',0) == 0 else 'Intervenir sur les alertes critiques en priorite'}"
            )
    else:
        zone_lines.append(
            f"{data.get('zone_name','Zone inconnue')} - {data.get('culture_type','Donnee non disponible')} - {data.get('soil_type','Donnee non disponible')}\n"
            f"Score sante moyen : {avg_score}/100 - {status}\n"
            f"- Alertes totales: {total_alerts}\n"
            f"- Alertes critiques: {critical_alerts}\n"
            f"- {'Rien a signaler' if critical_alerts == 0 else 'Traiter les alertes critiques en premier'}"
        )

    prev_score = prev_cmp.get("avg_score_previous")
    score_delta = prev_cmp.get("avg_score_delta")
    alerts_prev = prev_cmp.get("alerts_previous")
    alerts_delta = prev_cmp.get("alerts_delta")
    if prev_score is None:
        hist_line = "Donnees insuffisantes pour comparer avec le mois precedent."
    else:
        score_delta_txt = f"{'+' if score_delta and score_delta > 0 else ''}{score_delta}" if score_delta is not None else "0"
        alerts_delta_txt = f"{'+' if alerts_delta and alerts_delta > 0 else ''}{alerts_delta}" if alerts_delta is not None else "0"
        hist_line = (
            f"Score moyen: {avg_score}/100 (mois precedent: {prev_score}/100, ecart {score_delta_txt}). "
            f"Alertes: {total_alerts} (mois precedent: {alerts_prev}, ecart {alerts_delta_txt})."
        )

    air_temp = (sensor_summary.get("temperature_air_c") or {}).get("avg")
    soil_hum = (sensor_summary.get("humidity_soil_pct") or {}).get("avg")
    soil_ec = (sensor_summary.get("ec_soil_ms_cm") or {}).get("avg")
    sensor_obs = [
        f"Temperature air moyenne: {air_temp} C" if air_temp is not None else "Temperature air: Donnee non disponible",
        f"Humidite sol moyenne: {soil_hum} %" if soil_hum is not None else "Humidite sol: Donnee non disponible",
        f"EC sol moyenne: {soil_ec} mS/cm" if soil_ec is not None else "EC sol: Donnee non disponible",
    ]

    if not recs:
        recs = [{"priority": 1, "action": "Continuer la surveillance reguliere de la zone"}]

    rec_lines = []
    for i, r in enumerate(recs[:3], start=1):
        urgency = "URGENT" if i == 1 and critical_alerts > 0 else "NORMAL"
        when = "maintenant" if urgency == "URGENT" else ("aujourd'hui" if i == 2 else "cette semaine")
        rec_lines.append(f"[{i}] [{urgency}] {r.get('action','Action non disponible')} - Raison: priorite agronomique - Quand: {when}")

    return (
        "RESUME DU MOIS\n"
        f"Sur {period}, le statut global est {status} avec un score moyen de {avg_score}/100. "
        f"Le systeme a enregistre {total_alerts} alertes dont {critical_alerts} critiques.\n\n"
        "ZONE PAR ZONE\n"
        f"{chr(10).join(zone_lines)}\n\n"
        "HISTORIQUE\n"
        f"{hist_line}\n\n"
        "CE QUI S'EST BIEN PASSE\n"
        f"- Score moyen global: {avg_score}/100.\n"
        f"- {health.get('days_normal',0)} jours en statut normal.\n"
        f"- {resources.get('estimated_water_saved_liters',0)} L d'eau economisee (estimation).\n\n"
        "A SURVEILLER\n"
        f"- {critical_alerts} alertes critiques a traiter en priorite.\n"
        f"- {resources.get('ec_alerts',0)} alertes EC (fertilisation) a verifier.\n"
        "- Confirmer la stabilite des mesures sur toute la periode.\n\n"
        "INDICATEURS CAPTEURS\n"
        f"- {sensor_obs[0]}\n"
        f"- {sensor_obs[1]}\n"
        f"- {sensor_obs[2]}\n\n"
        "RECOMMANDATIONS POUR LE MOIS PROCHAIN\n"
        f"{chr(10).join(rec_lines)}"
    )
