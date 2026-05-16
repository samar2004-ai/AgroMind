"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/recommendations.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime
import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, desc, func
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user

# NEW: Import from centralized AI module
ai_root = Path(__file__).resolve().parent.parent.parent / "ai"
if str(ai_root) not in sys.path:
    sys.path.insert(0, str(ai_root))

from ai.inference.ai_models import ml_engine
from ai.inference.ai_rules import compute_health_score, evaluate_rules
from app.services.report_prompt import build_monthly_report_prompt, build_monthly_report_text
from app.services.ai_service import build_crop_features

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])
reports_router = APIRouter(prefix="/api/reports", tags=["Reports"])
DISEASE_ALERT_PARAMETERS = {
    "mildiou",
    "stress_hydrique",
    "brulure_foliaire",
    "salinite_excessive",
    "pourriture_racines",
    "coup_de_chaleur",
}

# Must match disease-scan business thresholds for consistent monthly reporting.
SCAN_CONFIDENCE_MIN = 70.0
SCAN_CONFIDENCE_HIGH = 85.0


# JURY: Extrait la source des features crop depuis advice (format source=...; ...).
def _extract_crop_source(advice: str | None) -> str | None:
    if not advice:
        return None
    marker = "source="
    if marker not in advice:
        return None
    raw = advice.split(marker, 1)[1]
    return raw.split(";", 1)[0].strip() or None


# JURY: Extrait un marqueur structure dans les conseils IA (ex: water_saved_liters=...).
def _extract_resource_marker(advice: str, key: str) -> str | None:
    token = f"{key}="
    if token not in advice:
        return None
    raw = advice.split(token, 1)[1]
    return raw.split(";", 1)[0].strip()


# JURY: Construit une cle incidente stable pour compter correctement les incidents mensuels.
def _incident_signature(alert: models.Alert) -> tuple[int, str, str]:
    """
    Stable incident key for monthly reports.
    Disease alerts keep a fixed signature even if symptom text changes.
    """
    parameter = (alert.parameter or "").strip().lower()
    if parameter in DISEASE_ALERT_PARAMETERS:
        issue_key = "__disease_active__"
    else:
        issue_key = (alert.issue or "").strip().lower()
    return (alert.zone_id, parameter, issue_key)


# JURY: Produit la prochaine action irrigation interpretable a partir du contexte du mois.
def _build_irrigation_next_action(resources: dict, health_summary: dict) -> str:
    avoided = int(resources.get("irrigation_avoided_rain") or 0)
    irrigation_alerts = int(resources.get("irrigation_alerts") or 0)
    status = str(health_summary.get("global_status") or "").upper()

    if irrigation_alerts >= 3 or status == "CRITICAL":
        return "Priorite immediate: faire un arrosage court tot le matin (6h-8h), puis verifier l'humidite du sol 30 min apres."
    if avoided >= 2:
        return "Reporter l'arrosage lors des episodes de pluie prevue et privilegier un controle humidite sol le matin."
    if irrigation_alerts > 0 or status == "WARNING":
        return "Maintenir un arrosage modere en debut de journee et eviter l'arrosage en plein apres-midi."
    return "Aucun ajustement urgent: conserver le planning actuel avec verification humidite sol 1 fois par jour."


# JURY: Calcule un score d'efficacite irrigation (0-100) base sur alertes et statut global.
def _compute_irrigation_efficiency_score(resources: dict, health_summary: dict) -> int:
    avoided = int(resources.get("irrigation_avoided_rain") or 0)
    irrigation_alerts = int(resources.get("irrigation_alerts") or 0)
    ec_alerts = int(resources.get("ec_alerts") or 0)
    status = str(health_summary.get("global_status") or "").upper()

    score = 70
    score += min(20, avoided * 4)
    score -= min(30, irrigation_alerts // 4)
    score -= min(15, ec_alerts // 2)
    if status == "CRITICAL":
        score -= 15
    elif status == "WARNING":
        score -= 8
    return max(0, min(100, int(score)))


# JURY: Estime l'eau economisee avec fallback conservateur si aucune mesure directe.
def _estimate_water_saved_liters(avoided_count: int, measured_saved_liters: float) -> float:
    """
    Keep report coherent:
    - Use measured markers when available.
    - If no marker-based liters but avoided irrigations exist, estimate with a conservative baseline.
    """
    if measured_saved_liters > 0:
        return measured_saved_liters
    if avoided_count <= 0:
        return 0.0
    # Conservative fallback for open-field monthly reporting.
    return round(float(avoided_count) * 25.0, 1)


# JURY: Fonction metier `_count_unique_ec_incidents` utilisee dans le workflow API.
def _count_unique_ec_incidents(alerts: list[models.Alert]) -> int:
    ec_related = [
        a
        for a in alerts
        if (a.parameter or "").lower() in {"soilec", "salinite_excessive"}
    ]
    daily_unique = set()
    for alert in ec_related:
        day_key = alert.created_at.date().isoformat() if alert.created_at else "unknown_day"
        daily_unique.add((alert.zone_id, (alert.parameter or "").lower(), day_key))
    return len(daily_unique)


# JURY: Agrege les scans maladies (volume, confiance, top maladies) pour le reporting.
def _build_disease_scan_summary(scans: list[models.DiseaseScan]) -> dict:
    if not scans:
        return {
            "scans_count": 0,
            "avg_confidence": 0,
            "high_confidence_count": 0,
            "medium_confidence_count": 0,
            "low_confidence_count": 0,
            "top_diseases": [],
        }

    confidences = [float(item.confidence or 0) for item in scans]
    avg_conf = round(sum(confidences) / len(confidences), 1) if confidences else 0
    high_count = sum(1 for c in confidences if c >= SCAN_CONFIDENCE_HIGH)
    medium_count = sum(1 for c in confidences if SCAN_CONFIDENCE_MIN <= c < SCAN_CONFIDENCE_HIGH)
    low_count = sum(1 for c in confidences if c < SCAN_CONFIDENCE_MIN)

    stats = {}
    for scan in scans:
        key = (scan.predicted_disease or "inconnu").strip().lower()
        if not key:
            key = "inconnu"
        if key not in stats:
            stats[key] = {"count": 0, "sum_conf": 0.0}
        stats[key]["count"] += 1
        stats[key]["sum_conf"] += float(scan.confidence or 0)

    top_diseases = sorted(
        (
            {
                "name": disease_name,
                "scans": values["count"],
                "avg_confidence": round(values["sum_conf"] / values["count"], 1),
            }
            for disease_name, values in stats.items()
        ),
        key=lambda item: item["scans"],
        reverse=True,
    )[:5]

    return {
        "scans_count": len(scans),
        "avg_confidence": avg_conf,
        "high_confidence_count": high_count,
        "medium_confidence_count": medium_count,
        "low_confidence_count": low_count,
        "top_diseases": top_diseases,
    }


# JURY: Statistiques robustes (min/max/moyenne) en filtrant les valeurs invalides.
def _safe_stats(values: list[float | None], validator=None) -> dict:
    clean = []
    for v in values:
        if v is None:
            continue
        fv = float(v)
        if validator is not None and not validator(fv):
            continue
        clean.append(fv)
    if not clean:
        return {"min": None, "max": None, "avg": None}
    return {
        "min": round(min(clean), 2),
        "max": round(max(clean), 2),
        "avg": round(sum(clean) / len(clean), 2),
    }


# JURY: Resume les plages capteurs mensuelles pour le rapport agronomique.
def _build_sensor_summary(measurements: list[models.Measurement]) -> dict:
    in_range = lambda v, lo, hi: lo <= v <= hi
    return {
        "temperature_air_c": _safe_stats([m.temp_air for m in measurements], lambda v: in_range(v, -10, 65)),
        "humidity_air_pct": _safe_stats([m.hum_air for m in measurements], lambda v: in_range(v, 0, 100)),
        "humidity_soil_pct": _safe_stats([m.hum_sol for m in measurements], lambda v: in_range(v, 0, 100)),
        "temperature_soil_c": _safe_stats([m.temp_sol for m in measurements], lambda v: in_range(v, 0, 70)),
        "ec_soil_ms_cm": _safe_stats([m.ec_sol for m in measurements], lambda v: in_range(v, 0, 20)),
        "light_lux": _safe_stats([m.light_lux for m in measurements], lambda v: in_range(v, 0, 120000)),
        "air_ppm": _safe_stats([m.air_quality_ppm for m in measurements], lambda v: in_range(v, 250, 10000)),
    }


# JURY: Construit une vue canonique (front + export) pour garantir la coherence des infos affichees.
def _build_export_consistency(payload: dict) -> dict:
    period = str(payload.get("period") or "").strip() or "la periode"
    health = payload.get("health_summary") or {}
    alerts = payload.get("alerts_summary") or {}
    resources = payload.get("resources") or {}
    zones = payload.get("zone_summaries") or []
    diseases = payload.get("diseases_detected") or []
    recommendations = payload.get("top_recommendations") or []
    by_parameter = alerts.get("by_parameter") or {}

    status_label = {
        "NORMAL": "Stable",
        "WARNING": "Attention",
        "CRITICAL": "Critique",
        "NO_DATA": "Aucune donnee",
    }.get(str(health.get("global_status") or "NO_DATA").upper(), "Aucune donnee")

    has_real_data = (
        int(health.get("avg_score") or 0) > 0
        or int(alerts.get("total") or 0) > 0
        or int(health.get("days_normal") or 0) > 0
        or int(health.get("days_warning") or 0) > 0
        or int(health.get("days_critical") or 0) > 0
    )

    if has_real_data:
        summary_text = (
            f"Sur {period}, statut {status_label}. "
            f"Score moyen {int(health.get('avg_score') or 0)}/100. "
            f"{int(alerts.get('unique_incidents') or 0)} incidents uniques, "
            f"dont {int(alerts.get('critical') or 0)} critiques."
        )
    else:
        summary_text = f"Aucune donnee capteur exploitable sur {period}."

    top_alerts = sorted(
        [{"name": str(k), "count": int(v or 0)} for k, v in by_parameter.items()],
        key=lambda item: item["count"],
        reverse=True,
    )[:6]

    watch_points = []
    if int(alerts.get("critical") or 0) > 0:
        watch_points.append(f"{int(alerts.get('critical') or 0)} alertes critiques a traiter.")
    if len(diseases) > 0:
        watch_points.append(f"{len(diseases)} type(s) de maladies detectees.")
    if int(resources.get("ec_alerts") or 0) > 0:
        watch_points.append(f"{int(resources.get('ec_alerts') or 0)} alertes EC a verifier.")

    positive_points = []
    if int(resources.get("irrigation_avoided_rain") or 0) > 0:
        positive_points.append(f"{int(resources.get('irrigation_avoided_rain') or 0)} arrosage(s) evites via meteo.")
    if float(resources.get("estimated_water_saved_liters") or 0) > 0:
        positive_points.append(f"{float(resources.get('estimated_water_saved_liters') or 0)} L d eau economises.")
    if any(int(zone.get("avg_score") or 0) >= 70 for zone in zones):
        positive_points.append("Au moins une zone est restee stable.")

    return {
        "version": 1,
        "order": [
            "summary",
            "kpis",
            "zones",
            "alerts",
            "resources",
            "diseases",
            "key_points",
            "recommendations",
        ],
        "summary": {
            "has_real_data": has_real_data,
            "text": summary_text,
            "status_label": status_label,
        },
        "kpis": {
            "avg_score": int(health.get("avg_score") or 0),
            "unique_incidents": int(alerts.get("unique_incidents") or 0),
            "alerts_total": int(alerts.get("total") or 0),
            "days_critical": int(health.get("days_critical") or 0),
        },
        "zones": zones,
        "top_alerts": top_alerts,
        "resources": {
            "enabled": any(
                [
                    resources.get("estimated_water_saved_liters") is not None,
                    resources.get("irrigation_avoided_rain") is not None,
                    resources.get("irrigation_alerts") is not None,
                    resources.get("ec_alerts") is not None,
                    payload.get("irrigation_efficiency_score") is not None,
                    bool(str(payload.get("irrigation_next_action") or "").strip()),
                ]
            ),
            "water_saved_liters": resources.get("estimated_water_saved_liters"),
            "irrigation_avoided_rain": resources.get("irrigation_avoided_rain"),
            "irrigation_alerts": resources.get("irrigation_alerts"),
            "ec_alerts": resources.get("ec_alerts"),
            "irrigation_efficiency_score": payload.get("irrigation_efficiency_score"),
            "irrigation_next_action": payload.get("irrigation_next_action"),
        },
        "diseases": diseases,
        "key_points": {
            "enabled": len(positive_points) > 0 or len(watch_points) > 0,
            "positive": positive_points,
            "watch": watch_points,
        },
        "recommendations": recommendations,
    }

# JURY: Controle que la zone appartient bien a la ferme de l'utilisateur courant.
def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


# JURY: Valide les preconditions de securite et de donnees dans `_ensure_farm_access`.
def _ensure_farm_access(db: Session, current_user: models.User, farm_id: int) -> models.Farm:
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    return farm


# JURY: Valide le format `YYYY-MM` des requetes de synthese mensuelle.
def _validate_month_key(month: str) -> str:
    try:
        datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc
    return month


# JURY: Fonction metier `_resolve_water_scope` utilisee dans le workflow API.
def _resolve_water_scope(
    db: Session,
    current_user: models.User,
    farm_id: int | None,
    zone_id: int | None,
) -> tuple[str, int]:
    if (farm_id is None and zone_id is None) or (farm_id is not None and zone_id is not None):
        raise HTTPException(status_code=400, detail="Provide exactly one of farm_id or zone_id.")

    if farm_id is not None:
        _ensure_farm_access(db, current_user, farm_id)
        return "farm", int(farm_id)

    _ensure_zone_access(db, current_user, int(zone_id))
    return "zone", int(zone_id)


# JURY: Valide les preconditions de securite et de donnees dans `_validate_non_negative`.
def _validate_non_negative(value: float | None, label: str):
    if value is None:
        return
    if value < 0:
        raise HTTPException(status_code=400, detail=f"{label} must be >= 0.")


@reports_router.get("/monthly-water", response_model=schemas.MonthlyWaterEntryResponse)
# JURY: Lit la saisie eau mensuelle (scope ferme ou zone).
def get_monthly_water_entry(
    month: str = Query(..., description="Format YYYY-MM"),
    farm_id: int | None = Query(None),
    zone_id: int | None = Query(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    month_key = _validate_month_key(month)
    scope_type, scope_id = _resolve_water_scope(db, current_user, farm_id, zone_id)

    row = (
        db.query(models.MonthlyWaterEntry)
        .filter(
            models.MonthlyWaterEntry.scope_type == scope_type,
            models.MonthlyWaterEntry.scope_id == scope_id,
            models.MonthlyWaterEntry.month == month_key,
        )
        .first()
    )

    if not row:
        return schemas.MonthlyWaterEntryResponse(
            month=month_key,
            farm_id=farm_id,
            zone_id=zone_id,
            exists=False,
        )

    return schemas.MonthlyWaterEntryResponse(
        month=row.month,
        farm_id=farm_id if scope_type == "farm" else None,
        zone_id=zone_id if scope_type == "zone" else None,
        start=row.start_level,
        end=row.end_level,
        added=row.added_volume,
        exists=True,
        updated_at=row.updated_at,
    )


@reports_router.put("/monthly-water", response_model=schemas.MonthlyWaterEntryResponse)
# JURY: Cree/met a jour les valeurs eau du mois pour le reporting.
def upsert_monthly_water_entry(
    payload: schemas.MonthlyWaterEntryUpsert,
    month: str = Query(..., description="Format YYYY-MM"),
    farm_id: int | None = Query(None),
    zone_id: int | None = Query(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    month_key = _validate_month_key(month)
    scope_type, scope_id = _resolve_water_scope(db, current_user, farm_id, zone_id)

    _validate_non_negative(payload.start, "start")
    _validate_non_negative(payload.end, "end")
    _validate_non_negative(payload.added, "added")

    row = (
        db.query(models.MonthlyWaterEntry)
        .filter(
            models.MonthlyWaterEntry.scope_type == scope_type,
            models.MonthlyWaterEntry.scope_id == scope_id,
            models.MonthlyWaterEntry.month == month_key,
        )
        .first()
    )

    if not row:
        row = models.MonthlyWaterEntry(
            scope_type=scope_type,
            scope_id=scope_id,
            month=month_key,
        )
        db.add(row)

    row.start_level = payload.start
    row.end_level = payload.end
    row.added_volume = payload.added
    db.commit()
    db.refresh(row)

    return schemas.MonthlyWaterEntryResponse(
        month=row.month,
        farm_id=farm_id if scope_type == "farm" else None,
        zone_id=zone_id if scope_type == "zone" else None,
        start=row.start_level,
        end=row.end_level,
        added=row.added_volume,
        exists=True,
        updated_at=row.updated_at,
    )


@reports_router.delete("/monthly-water")
# JURY: Supprime/ferme une ressource dans `delete_monthly_water_entry` en securisant l'operation.
def delete_monthly_water_entry(
    month: str = Query(..., description="Format YYYY-MM"),
    farm_id: int | None = Query(None),
    zone_id: int | None = Query(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    month_key = _validate_month_key(month)
    scope_type, scope_id = _resolve_water_scope(db, current_user, farm_id, zone_id)

    row = (
        db.query(models.MonthlyWaterEntry)
        .filter(
            models.MonthlyWaterEntry.scope_type == scope_type,
            models.MonthlyWaterEntry.scope_id == scope_id,
            models.MonthlyWaterEntry.month == month_key,
        )
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
    return {"status": "success"}


@router.get("/zone/{zone_id}")
# JURY: Retourne recommandations actionnables pour une zone donnee.
def get_zone_recommendations(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_zone_access(db, current_user, zone_id)

    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()

    latest = (
        db.query(models.Measurement)
        .filter(models.Measurement.zone_id == zone_id)
        .order_by(desc(models.Measurement.timestamp))
        .first()
    )

    if not latest:
        return {
            "status": "no_data",
            "zone_id": zone_id,
            "zone_name": zone.name,
            "culture_type": zone.culture_type,
            "soil_type": farm.soil_type if farm else None,
            "health_score": 0,
            "zone_status": "NO_DATA",
            "recommended_action": "Aucune donnee capteur disponible",
            "recommendations": [],
        }

    data_dict = {
        "temperature": latest.temp_air,
        "humidity": latest.hum_air,
        "soilHumidity": latest.hum_sol,
        "soilTemperature": latest.temp_sol,
        "soilEC": latest.ec_sol,
        "light": latest.light_lux,
        "ppm": latest.air_quality_ppm,
    }

    soil_type = zone.soil_type_override or (farm.soil_type if farm else None)

    recommendations = evaluate_rules(
        data_dict,
        culture_type=zone.culture_type,
        soil_type=soil_type,
    )
    ml_prediction = ml_engine.predict_state(data_dict)
    health_score, zone_status = compute_health_score(recommendations, ml_prediction)

    sorted_recommendations = sorted(
        recommendations,
        key=lambda item: {"high": 0, "medium": 1, "low": 2}.get(item.get("criticality"), 3),
    )

    crop_pred_row = (
        db.query(models.Prediction)
        .filter(
            models.Prediction.measurement_id == latest.id,
            models.Prediction.type == "crop_recommendation",
        )
        .order_by(models.Prediction.timestamp.desc())
        .first()
    )
    if not crop_pred_row:
        crop_pred_row = (
            db.query(models.Prediction)
            .join(models.Measurement, models.Measurement.id == models.Prediction.measurement_id)
            .filter(
                models.Measurement.zone_id == zone_id,
                models.Prediction.type == "crop_recommendation",
            )
            .order_by(models.Prediction.timestamp.desc())
            .first()
        )

    crop_result = None
    crop_source = None
    crop_confidence = None
    crop_timestamp = None
    if crop_pred_row:
        crop_result = crop_pred_row.result
        crop_source = _extract_crop_source(crop_pred_row.advice)
        crop_confidence = crop_pred_row.confidence
        crop_timestamp = crop_pred_row.timestamp.isoformat() if crop_pred_row.timestamp else None
    else:
        # Fallback for old measurements where crop_recommendation was not persisted yet.
        features, source = build_crop_features(
            data_dict=data_dict,
            soil_type=soil_type,
            weather_context=None,
        )
        crop_result = ml_engine.predict_crop(features)
        crop_source = f"{source}:runtime_fallback"

    return {
        "status": "success",
        "zone_id": zone_id,
        "zone_name": zone.name,
        "culture_type": zone.culture_type,
        "soil_type": soil_type,
        "health_score": health_score,
        "zone_status": zone_status,
        "recommended_action": sorted_recommendations[0]["action"] if sorted_recommendations else "Aucune action requise",
        "recommendations": sorted_recommendations,
        "crop_recommendation": {
            "crop": crop_result,
            "source": crop_source,
            "confidence": crop_confidence,
            "timestamp": crop_timestamp,
        },
        "ml_analysis": {
            "status": ml_prediction["ml_status"],
            "anomaly_detected": ml_prediction["anomaly_detected"],
        },
        "last_measurement": {
            "timestamp": latest.timestamp.isoformat() if latest.timestamp else None,
            "node_id": latest.node_id,
        },
    }


@reports_router.get("/monthly/{zone_id}")
# JURY: Genere le rapport mensuel zone (KPI, incidents, recommandations).
def get_monthly_report(
    zone_id: int,
    month: str = Query(..., description="Format YYYY-MM, ex: 2026-04"),
    include_prompt: bool = Query(False, description="Inclure le prompt IA brut pour generation textuelle"),
    include_text: bool = Query(False, description="Inclure un rapport texte pret a afficher"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_zone_access(db, current_user, zone_id)

    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    try:
        month_start = datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc

    if month_start.month == 12:
        month_end = month_start.replace(year=month_start.year + 1, month=1)
    else:
        month_end = month_start.replace(month=month_start.month + 1)

    month_names_fr = {
        1: "Janvier",
        2: "Fevrier",
        3: "Mars",
        4: "Avril",
        5: "Mai",
        6: "Juin",
        7: "Juillet",
        8: "Aout",
        9: "Septembre",
        10: "Octobre",
        11: "Novembre",
        12: "Decembre",
    }
    period_label = f"{month_names_fr.get(month_start.month, month_start.strftime('%B'))} {month_start.year}"

    prev_month_end = month_start
    if month_start.month == 1:
        prev_month_start = month_start.replace(year=month_start.year - 1, month=12)
    else:
        prev_month_start = month_start.replace(month=month_start.month - 1)

    month_predictions_q = (
        db.query(models.Prediction)
        .join(models.Measurement, models.Measurement.id == models.Prediction.measurement_id)
        .filter(
            models.Measurement.zone_id == zone_id,
            models.Prediction.timestamp >= month_start,
            models.Prediction.timestamp < month_end,
            models.Prediction.type == "zone_health",
        )
    )
    month_predictions = month_predictions_q.all()

    scores = []
    status_days = {"NORMAL": set(), "WARNING": set(), "CRITICAL": set()}
    for pred in month_predictions:
        advice_text = pred.advice or ""
        if "score=" in advice_text:
            try:
                raw_score = advice_text.split("score=", 1)[1].split(";", 1)[0].strip()
                scores.append(int(float(raw_score)))
            except (ValueError, TypeError):
                pass
        if pred.result in status_days and pred.timestamp:
            status_days[pred.result].add(pred.timestamp.date())

    avg_score = int(round(sum(scores) / len(scores))) if scores else 0
    if avg_score >= 80:
        global_status = "NORMAL"
    elif avg_score >= 50:
        global_status = "WARNING"
    else:
        global_status = "CRITICAL"

    month_alerts_q = (
        db.query(models.Alert)
        .filter(
            models.Alert.zone_id == zone_id,
            models.Alert.created_at >= month_start,
            models.Alert.created_at < month_end,
        )
    )
    month_alerts = month_alerts_q.all()
    month_measurements = (
        db.query(models.Measurement)
        .filter(
            models.Measurement.zone_id == zone_id,
            models.Measurement.timestamp >= month_start,
            models.Measurement.timestamp < month_end,
        )
        .all()
    )
    prev_alerts_count = (
        db.query(func.count(models.Alert.id))
        .filter(
            models.Alert.zone_id == zone_id,
            models.Alert.created_at >= prev_month_start,
            models.Alert.created_at < prev_month_end,
        )
        .scalar()
        or 0
    )
    prev_predictions = (
        db.query(models.Prediction)
        .join(models.Measurement, models.Measurement.id == models.Prediction.measurement_id)
        .filter(
            models.Measurement.zone_id == zone_id,
            models.Prediction.timestamp >= prev_month_start,
            models.Prediction.timestamp < prev_month_end,
            models.Prediction.type == "zone_health",
        )
        .all()
    )
    prev_scores = []
    for p in prev_predictions:
        advice_text = p.advice or ""
        if "score=" in advice_text:
            try:
                raw_score = advice_text.split("score=", 1)[1].split(";", 1)[0].strip()
                prev_scores.append(int(float(raw_score)))
            except (ValueError, TypeError):
                pass
    prev_avg_score = int(round(sum(prev_scores) / len(prev_scores))) if prev_scores else None
    month_scans = (
        db.query(models.DiseaseScan)
        .filter(
            models.DiseaseScan.zone_id == zone_id,
            models.DiseaseScan.created_at >= month_start,
            models.DiseaseScan.created_at < month_end,
        )
        .all()
    )

    critical_alerts = sum(1 for a in month_alerts if (a.criticality or "").lower() == "high")
    unique_incident_keys = {_incident_signature(a) for a in month_alerts}
    unique_incidents = len(unique_incident_keys)
    by_parameter = {}
    action_frequency = {}
    for alert in month_alerts:
        parameter = alert.parameter or "unknown"
        by_parameter[parameter] = by_parameter.get(parameter, 0) + 1
        if alert.action:
            action_frequency[alert.action] = action_frequency.get(alert.action, 0) + 1

    known_diseases = {
        "mildiou",
        "stress_hydrique",
        "brulure_foliaire",
        "salinite_excessive",
        "pourriture_racines",
        "coup_de_chaleur",
    }
    diseases_detected = []
    for disease_name in sorted(known_diseases):
        disease_alerts = [a for a in month_alerts if (a.parameter or "").lower() == disease_name]
        if not disease_alerts:
            continue
        first_seen = min(a.created_at for a in disease_alerts if a.created_at is not None)
        diseases_detected.append(
            {
                "name": disease_name,
                "occurrences": len(disease_alerts),
                "first_seen": first_seen.date().isoformat() if first_seen else None,
            }
        )

    irrigation_alerts = sum(
        1
        for a in month_alerts
        if (a.parameter or "").lower() == "soilhumidity"
        or "irrig" in (a.action or "").lower()
    )
    irrigation_avoided_rain = 0
    estimated_water_saved_liters = 0.0
    fertilizer_alerts_from_advice = 0
    for pred in month_predictions:
        advice_text = pred.advice or ""

        cancelled = _extract_resource_marker(advice_text, "RES_IRRIGATION_CANCELLED")
        if cancelled == "1":
            irrigation_avoided_rain += 1

        water_saved = _extract_resource_marker(advice_text, "RES_WATER_SAVED_L")
        if water_saved is not None:
            try:
                estimated_water_saved_liters += float(water_saved)
            except ValueError:
                pass

        fertilizer_alert = _extract_resource_marker(advice_text, "RES_FERTILIZER_ALERT")
        if fertilizer_alert == "1":
            fertilizer_alerts_from_advice += 1

    # Backward compatibility when old predictions have no markers.
    if irrigation_avoided_rain == 0:
        irrigation_avoided_rain = sum(
            1
            for pred in month_predictions
            if "rain expected" in (pred.advice or "").lower()
            or "pluie prevue" in (pred.advice or "").lower()
            or "suspendre l'irrigation" in (pred.advice or "").lower()
        )
    if estimated_water_saved_liters < 0:
        estimated_water_saved_liters = 0

    ec_alerts = _count_unique_ec_incidents(month_alerts)
    estimated_water_saved_liters = _estimate_water_saved_liters(
        irrigation_avoided_rain,
        estimated_water_saved_liters,
    )

    top_recommendations = []
    top_actions = sorted(action_frequency.items(), key=lambda item: item[1], reverse=True)[:2]
    for idx, (action, _) in enumerate(top_actions, start=1):
        top_recommendations.append({"priority": idx, "action": action})

    if not top_recommendations:
        top_recommendations = [{"priority": 1, "action": "Continuer la surveillance reguliere de la zone"}]

    resources_payload = {
        "irrigation_alerts": irrigation_alerts,
        "irrigation_avoided_rain": irrigation_avoided_rain,
        "estimated_water_saved_liters": round(estimated_water_saved_liters, 1),
        "ec_alerts": ec_alerts,
    }
    report_payload = {
        "zone_id": zone.id,
        "zone_name": zone.name,
        "culture_type": zone.culture_type,
        "period": period_label,
        "health_summary": {
            "avg_score": avg_score,
            "global_status": global_status,
            "days_normal": len(status_days["NORMAL"]),
            "days_warning": len(status_days["WARNING"]),
            "days_critical": len(status_days["CRITICAL"]),
        },
        "alerts_summary": {
            "total": len(month_alerts),
            "critical": critical_alerts,
            "unique_incidents": unique_incidents,
            "by_parameter": by_parameter,
        },
        "diseases_detected": diseases_detected,
        "disease_scan_summary": _build_disease_scan_summary(month_scans),
        "resources": resources_payload,
        "irrigation_efficiency_score": _compute_irrigation_efficiency_score(resources_payload, {"global_status": global_status}),
        "irrigation_next_action": _build_irrigation_next_action(
            resources_payload,
            {"global_status": global_status},
        ),
        "top_recommendations": top_recommendations,
        "sensor_summary": _build_sensor_summary(month_measurements),
        "comparison_previous_month": {
            "avg_score_previous": prev_avg_score,
            "avg_score_delta": (avg_score - prev_avg_score) if prev_avg_score is not None else None,
            "alerts_previous": int(prev_alerts_count),
            "alerts_delta": int(len(month_alerts) - int(prev_alerts_count)),
        },
    }
    report_payload["export_consistency"] = _build_export_consistency(report_payload)

    if include_prompt:
        report_payload["ai_prompt"] = build_monthly_report_prompt(report_payload)
    if include_text:
        report_payload["ai_report_text"] = build_monthly_report_text(report_payload)

    return report_payload


@reports_router.get("/monthly/farm/{farm_id}")
# JURY: Genere le rapport mensuel global ferme (vision consolidee).
def get_monthly_farm_report(
    farm_id: int,
    month: str = Query(..., description="Format YYYY-MM, ex: 2026-04"),
    include_prompt: bool = Query(False, description="Inclure le prompt IA brut pour generation textuelle"),
    include_text: bool = Query(False, description="Inclure un rapport texte pret a afficher"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _ensure_farm_access(db, current_user, farm_id)
    zones = db.query(models.Zone).filter(models.Zone.farm_id == farm_id).all()
    zone_ids = [zone.id for zone in zones]
    zone_name_by_id = {zone.id: (zone.name or f"Zone {zone.id}") for zone in zones}

    try:
        month_start = datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc

    if month_start.month == 12:
        month_end = month_start.replace(year=month_start.year + 1, month=1)
    else:
        month_end = month_start.replace(month=month_start.month + 1)

    month_names_fr = {
        1: "Janvier",
        2: "Fevrier",
        3: "Mars",
        4: "Avril",
        5: "Mai",
        6: "Juin",
        7: "Juillet",
        8: "Aout",
        9: "Septembre",
        10: "Octobre",
        11: "Novembre",
        12: "Decembre",
    }
    period_label = f"{month_names_fr.get(month_start.month, month_start.strftime('%B'))} {month_start.year}"

    if not zone_ids:
        empty_payload = {
            "report_scope": "farm",
            "farm_id": farm.id,
            "farm_name": farm.farm_name,
            "zones_count": 0,
            "period": period_label,
            "health_summary": {
                "avg_score": 0,
                "global_status": "NO_DATA",
                "days_normal": 0,
                "days_warning": 0,
                "days_critical": 0,
            },
            "alerts_summary": {
                "total": 0,
                "critical": 0,
                "by_parameter": {},
            },
            "diseases_detected": [],
            "disease_scan_summary": {
                "scans_count": 0,
                "avg_confidence": 0,
                "high_confidence_count": 0,
                "medium_confidence_count": 0,
                "low_confidence_count": 0,
                "top_diseases": [],
            },
            "resources": {
                "irrigation_alerts": 0,
                "irrigation_avoided_rain": 0,
                "estimated_water_saved_liters": 0,
                "ec_alerts": 0,
            },
            "irrigation_efficiency_score": 0,
            "irrigation_next_action": "Aucune donnee suffisante pour proposer une action d'irrigation.",
            "zone_summaries": [],
            "top_recommendations": [{"priority": 1, "action": "Continuer la surveillance reguliere de la ferme"}],
        }
        empty_payload["export_consistency"] = _build_export_consistency(empty_payload)
        if include_prompt:
            empty_payload["ai_prompt"] = build_monthly_report_prompt(empty_payload)
        if include_text:
            empty_payload["ai_report_text"] = build_monthly_report_text(empty_payload)
        return empty_payload

    prev_month_end = month_start
    if month_start.month == 1:
        prev_month_start = month_start.replace(year=month_start.year - 1, month=12)
    else:
        prev_month_start = month_start.replace(month=month_start.month - 1)

    month_predictions_q = (
        db.query(models.Prediction, models.Measurement.zone_id)
        .join(models.Measurement, models.Measurement.id == models.Prediction.measurement_id)
        .filter(
            models.Measurement.zone_id.in_(zone_ids),
            models.Prediction.timestamp >= month_start,
            models.Prediction.timestamp < month_end,
            models.Prediction.type == "zone_health",
        )
    )
    month_predictions = month_predictions_q.all()

    scores = []
    status_days = {"NORMAL": set(), "WARNING": set(), "CRITICAL": set()}
    zone_scores: dict[int, list[int]] = {}
    for pred, zone_id in month_predictions:
        advice_text = pred.advice or ""
        if "score=" in advice_text:
            try:
                raw_score = advice_text.split("score=", 1)[1].split(";", 1)[0].strip()
                parsed_score = int(float(raw_score))
                scores.append(parsed_score)
                zone_scores.setdefault(zone_id, []).append(parsed_score)
            except (ValueError, TypeError):
                pass
        if pred.result in status_days and pred.timestamp:
            status_days[pred.result].add(pred.timestamp.date())

    avg_score = int(round(sum(scores) / len(scores))) if scores else 0
    if avg_score >= 80:
        global_status = "NORMAL"
    elif avg_score >= 50:
        global_status = "WARNING"
    else:
        global_status = "CRITICAL"

    month_alerts_q = (
        db.query(models.Alert)
        .filter(
            models.Alert.zone_id.in_(zone_ids),
            models.Alert.created_at >= month_start,
            models.Alert.created_at < month_end,
        )
    )
    month_alerts = month_alerts_q.all()
    month_measurements = (
        db.query(models.Measurement)
        .filter(
            models.Measurement.zone_id.in_(zone_ids),
            models.Measurement.timestamp >= month_start,
            models.Measurement.timestamp < month_end,
        )
        .all()
    )
    prev_alerts_count = (
        db.query(func.count(models.Alert.id))
        .filter(
            models.Alert.zone_id.in_(zone_ids),
            models.Alert.created_at >= prev_month_start,
            models.Alert.created_at < prev_month_end,
        )
        .scalar()
        or 0
    )
    prev_predictions = (
        db.query(models.Prediction)
        .join(models.Measurement, models.Measurement.id == models.Prediction.measurement_id)
        .filter(
            models.Measurement.zone_id.in_(zone_ids),
            models.Prediction.timestamp >= prev_month_start,
            models.Prediction.timestamp < prev_month_end,
            models.Prediction.type == "zone_health",
        )
        .all()
    )
    prev_scores = []
    for p in prev_predictions:
        advice_text = p.advice or ""
        if "score=" in advice_text:
            try:
                raw_score = advice_text.split("score=", 1)[1].split(";", 1)[0].strip()
                prev_scores.append(int(float(raw_score)))
            except (ValueError, TypeError):
                pass
    prev_avg_score = int(round(sum(prev_scores) / len(prev_scores))) if prev_scores else None
    month_scans = (
        db.query(models.DiseaseScan)
        .filter(
            models.DiseaseScan.farm_id == farm_id,
            models.DiseaseScan.created_at >= month_start,
            models.DiseaseScan.created_at < month_end,
        )
        .all()
    )

    critical_alerts = sum(1 for a in month_alerts if (a.criticality or "").lower() == "high")
    unique_incident_keys = {_incident_signature(a) for a in month_alerts}
    unique_incidents = len(unique_incident_keys)
    by_parameter = {}
    action_frequency = {}
    action_zones = {}
    zone_alert_count = {zone_id: 0 for zone_id in zone_ids}
    zone_critical_count = {zone_id: 0 for zone_id in zone_ids}
    for alert in month_alerts:
        parameter = alert.parameter or "unknown"
        by_parameter[parameter] = by_parameter.get(parameter, 0) + 1
        zone_alert_count[alert.zone_id] = zone_alert_count.get(alert.zone_id, 0) + 1
        if (alert.criticality or "").lower() == "high":
            zone_critical_count[alert.zone_id] = zone_critical_count.get(alert.zone_id, 0) + 1
        if alert.action:
            action_frequency[alert.action] = action_frequency.get(alert.action, 0) + 1
            action_zones.setdefault(alert.action, set()).add(zone_name_by_id.get(alert.zone_id, f"Zone {alert.zone_id}"))

    known_diseases = {
        "mildiou",
        "stress_hydrique",
        "brulure_foliaire",
        "salinite_excessive",
        "pourriture_racines",
        "coup_de_chaleur",
    }
    diseases_detected = []
    for disease_name in sorted(known_diseases):
        disease_alerts = [a for a in month_alerts if (a.parameter or "").lower() == disease_name]
        if not disease_alerts:
            continue
        first_seen = min(a.created_at for a in disease_alerts if a.created_at is not None)
        zones_impacted = sorted(
            {
                zone_name_by_id.get(a.zone_id, f"Zone {a.zone_id}")
                for a in disease_alerts
            }
        )
        diseases_detected.append(
            {
                "name": disease_name,
                "occurrences": len(disease_alerts),
                "first_seen": first_seen.date().isoformat() if first_seen else None,
                "zones": zones_impacted,
            }
        )

    irrigation_alerts = sum(
        1
        for a in month_alerts
        if (a.parameter or "").lower() == "soilhumidity"
        or "irrig" in (a.action or "").lower()
    )
    irrigation_avoided_rain = 0
    estimated_water_saved_liters = 0.0
    fertilizer_alerts_from_advice = 0
    for pred, _zone_id in month_predictions:
        advice_text = pred.advice or ""

        cancelled = _extract_resource_marker(advice_text, "RES_IRRIGATION_CANCELLED")
        if cancelled == "1":
            irrigation_avoided_rain += 1

        water_saved = _extract_resource_marker(advice_text, "RES_WATER_SAVED_L")
        if water_saved is not None:
            try:
                estimated_water_saved_liters += float(water_saved)
            except ValueError:
                pass

        fertilizer_alert = _extract_resource_marker(advice_text, "RES_FERTILIZER_ALERT")
        if fertilizer_alert == "1":
            fertilizer_alerts_from_advice += 1

    if irrigation_avoided_rain == 0:
        irrigation_avoided_rain = sum(
            1
            for pred, _zone_id in month_predictions
            if "rain expected" in (pred.advice or "").lower()
            or "pluie prevue" in (pred.advice or "").lower()
            or "suspendre l'irrigation" in (pred.advice or "").lower()
        )
    if estimated_water_saved_liters < 0:
        estimated_water_saved_liters = 0

    ec_alerts = _count_unique_ec_incidents(month_alerts)
    estimated_water_saved_liters = _estimate_water_saved_liters(
        irrigation_avoided_rain,
        estimated_water_saved_liters,
    )

    top_recommendations = []
    top_actions = sorted(action_frequency.items(), key=lambda item: item[1], reverse=True)[:3]
    for idx, (action, count) in enumerate(top_actions, start=1):
        zones_impacted = sorted(action_zones.get(action, []))
        zones_label = ", ".join(zones_impacted[:3])
        if len(zones_impacted) > 3:
            zones_label += f" (+{len(zones_impacted) - 3})"
        action_label = action if not zones_label else f"{action} (zones: {zones_label})"
        top_recommendations.append({"priority": idx, "action": action_label, "occurrences": count})

    if not top_recommendations:
        top_recommendations = [{"priority": 1, "action": "Continuer la surveillance reguliere de la ferme"}]

    zone_summaries = []
    for zone_id in zone_ids:
        zone_specific_scores = zone_scores.get(zone_id, [])
        zone_avg = int(round(sum(zone_specific_scores) / len(zone_specific_scores))) if zone_specific_scores else 0
        zone_summaries.append(
            {
                "zone_id": zone_id,
                "zone_name": zone_name_by_id.get(zone_id, f"Zone {zone_id}"),
                "culture_type": next((z.culture_type for z in zones if z.id == zone_id), None),
                "soil_type": farm.soil_type,
                "avg_score": zone_avg,
                "alerts_total": zone_alert_count.get(zone_id, 0),
                "critical_alerts": zone_critical_count.get(zone_id, 0),
            }
        )

    resources_payload = {
        "irrigation_alerts": irrigation_alerts,
        "irrigation_avoided_rain": irrigation_avoided_rain,
        "estimated_water_saved_liters": round(estimated_water_saved_liters, 1),
        "ec_alerts": ec_alerts,
    }
    report_payload = {
        "report_scope": "farm",
        "farm_id": farm.id,
        "farm_name": farm.farm_name,
        "zones_count": len(zone_ids),
        "period": period_label,
        "health_summary": {
            "avg_score": avg_score,
            "global_status": global_status,
            "days_normal": len(status_days["NORMAL"]),
            "days_warning": len(status_days["WARNING"]),
            "days_critical": len(status_days["CRITICAL"]),
        },
        "alerts_summary": {
            "total": len(month_alerts),
            "critical": critical_alerts,
            "unique_incidents": unique_incidents,
            "by_parameter": by_parameter,
        },
        "diseases_detected": diseases_detected,
        "disease_scan_summary": _build_disease_scan_summary(month_scans),
        "resources": resources_payload,
        "irrigation_efficiency_score": _compute_irrigation_efficiency_score(resources_payload, {"global_status": global_status}),
        "irrigation_next_action": _build_irrigation_next_action(
            resources_payload,
            {"global_status": global_status},
        ),
        "zone_summaries": zone_summaries,
        "top_recommendations": top_recommendations,
        "sensor_summary": _build_sensor_summary(month_measurements),
        "comparison_previous_month": {
            "avg_score_previous": prev_avg_score,
            "avg_score_delta": (avg_score - prev_avg_score) if prev_avg_score is not None else None,
            "alerts_previous": int(prev_alerts_count),
            "alerts_delta": int(len(month_alerts) - int(prev_alerts_count)),
        },
    }
    report_payload["export_consistency"] = _build_export_consistency(report_payload)

    if include_prompt:
        report_payload["ai_prompt"] = build_monthly_report_prompt(report_payload)
    if include_text:
        report_payload["ai_report_text"] = build_monthly_report_text(report_payload)

    return report_payload



