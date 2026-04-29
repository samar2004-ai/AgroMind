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
- Types de sol : argileux, sableux, limoneux, mixte

REGLES DE REDACTION :
- Langue : francais simple, clair, sans jargon
- Ton : direct, honnete, utile (comme un agronome qui conseille un ami)
- Si une zone va bien : le dire clairement
- Si un probleme existe : dire quoi faire concretement
- Maximum 3 recommandations finales, classees par urgence
- Evite les phrases vagues : chaque recommandation doit inclure une action et un moment
- Ne repete pas mot a mot la meme action entre "A SURVEILLER" et
  "RECOMMANDATIONS POUR LE MOIS PROCHAIN" ; reformule avec precision.

REGLES DE FIABILITE :
- N'invente jamais de valeurs, dates ou incidents absents des donnees
- Si une information manque, ecris explicitement : "Donnee non disponible"
- Si aucune alerte n'existe, indique clairement qu'aucune alerte active n'a ete detectee
- Si les donnees couvrent moins de 7 jours, signale-le en debut de resume
- Si une zone n'a aucune mesure, ecris : "Zone [X] - Aucune donnee recue cette periode"
- Dates au format : JJ/MM/AAAA

STRUCTURE OBLIGATOIRE (respect strict des titres et de l'ordre) :

RESUME DU MOIS
[1 paragraphe de 4 a 6 lignes. Commence par l'evenement le plus important.
Mentionne toutes les zones disponibles. Cite les dates exactes des incidents.]

ZONE PAR ZONE
[Pour chaque zone disponible :]
[Nom zone] - [Culture] - [Type sol]
Score sante moyen : [X]/100 - [NORMAL/WARNING/CRITICAL]
- [Observation 1 concrete avec valeur capteur]
- [Observation 2 concrete avec valeur capteur]
- [Action si necessaire, sinon "Rien a signaler"]

HISTORIQUE
[Analyse de tendance : score en hausse, baisse ou stable.
Comparer au mois precedent si les donnees existent.
Si donnees insuffisantes pour comparer : le dire explicitement.
3 a 4 lignes max.]

CE QUI S'EST BIEN PASSE
- [Point positif 1]
- [Point positif 2]
- [Point positif 3 max]

A SURVEILLER
- [Probleme 1 + action concrete]
- [Probleme 2 + action concrete]
- [Probleme 3 max]

RECOMMANDATIONS POUR LE MOIS PROCHAIN
[1] [URGENT/NORMAL] Action - Raison courte - Quand faire
[2] [URGENT/NORMAL] Action - Raison courte - Quand faire
[3] [URGENT/NORMAL] Action - Raison courte - Quand faire

Commence directement par "RESUME DU MOIS", sans introduction.

DONNEES :
{data_json}
"""


def build_monthly_report_prompt(data: dict) -> str:
    return AGROMIND_REPORT_PROMPT.replace(
        "{data_json}",
        json.dumps(data, ensure_ascii=False, indent=2, default=str),
    )


def build_monthly_report_text(data: dict) -> str:
    health = data.get("health_summary") or {}
    alerts = data.get("alerts_summary") or {}
    zones = data.get("zone_summaries") or []
    diseases = data.get("diseases_detected") or []
    recs = data.get("top_recommendations") or []
    resources = data.get("resources") or {}

    scope = data.get("report_scope") or "zone"
    status = health.get("global_status") or "NO_DATA"
    avg_score = health.get("avg_score", 0)
    total_alerts = alerts.get("total", 0)
    critical_alerts = alerts.get("critical", 0)
    period = data.get("period", "Periode non disponible")

    zone_lines = []
    if scope == "farm" and zones:
        for z in zones:
            zone_lines.append(
                f"{z.get('zone_name','Zone inconnue')} - Culture: Donnee non disponible - Type sol: Donnee non disponible\n"
                f"Score sante moyen : {z.get('avg_score',0)}/100 - "
                f"{'NORMAL' if z.get('avg_score',0) >= 80 else 'WARNING' if z.get('avg_score',0) >= 50 else 'CRITICAL'}\n"
                f"- Alertes totales: {z.get('alerts_total',0)}\n"
                f"- Alertes critiques: {z.get('critical_alerts',0)}\n"
                f"- {'Rien a signaler' if z.get('critical_alerts',0) == 0 else 'Intervenir sur les alertes critiques en priorite'}"
            )
    else:
        zone_lines.append(
            f"{data.get('zone_name','Zone inconnue')} - {data.get('culture_type','Donnee non disponible')} - "
            f"{data.get('soil_type','Donnee non disponible')}\n"
            f"Score sante moyen : {avg_score}/100 - {status}\n"
            f"- Alertes totales: {total_alerts}\n"
            f"- Alertes critiques: {critical_alerts}\n"
            f"- {'Rien a signaler' if critical_alerts == 0 else 'Traiter les alertes critiques en premier'}"
        )

    hist_line = (
        "Donnees insuffisantes pour comparer avec le mois precedent."
        if health.get("days_normal") is None
        else f"Tendance du mois {period}: score moyen {avg_score}/100, statut global {status}."
    )

    good_points = [
        f"Score moyen global: {avg_score}/100.",
        f"{health.get('days_normal',0)} jours en statut normal.",
        f"{resources.get('estimated_water_saved_liters',0)} L d'eau economisee (estimation).",
    ]

    watch_points = [
        f"{critical_alerts} alertes critiques a traiter en priorite.",
        f"{len(diseases)} risques maladies detectes." if diseases else "Aucune maladie detectee sur la periode.",
        f"{resources.get('ec_alerts',0)} alertes EC (fertilisation) a verifier.",
    ]

    if not recs:
        recs = [{"priority": 1, "action": "Continuer la surveillance reguliere de la ferme"}]

    rec_lines = []
    for i, r in enumerate(recs[:3], start=1):
        urgency = "URGENT" if i == 1 and critical_alerts > 0 else "NORMAL"
        rec_lines.append(f"[{i}] [{urgency}] {r.get('action','Action non disponible')} - Raison: priorite agronomique - Quand: cette semaine")

    return (
        "RESUME DU MOIS\n"
        f"Sur {period}, le point principal est un statut global {status} avec un score moyen de {avg_score}/100. "
        f"Le systeme a enregistre {total_alerts} alertes dont {critical_alerts} critiques. "
        f"{'Toutes les zones sont stables.' if critical_alerts == 0 else 'Des interventions sont necessaires sur certaines zones.'}\n\n"
        "ZONE PAR ZONE\n"
        f"{chr(10).join(zone_lines)}\n\n"
        "HISTORIQUE\n"
        f"{hist_line}\n\n"
        "CE QUI S'EST BIEN PASSE\n"
        f"- {good_points[0]}\n- {good_points[1]}\n- {good_points[2]}\n\n"
        "A SURVEILLER\n"
        f"- {watch_points[0]}\n- {watch_points[1]}\n- {watch_points[2]}\n\n"
        "RECOMMANDATIONS POUR LE MOIS PROCHAIN\n"
        f"{chr(10).join(rec_lines)}"
    )
