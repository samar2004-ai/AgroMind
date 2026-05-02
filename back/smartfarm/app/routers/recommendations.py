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


def _extract_resource_marker(advice: str, key: str) -> str | None:
    token = f"{key}="
    if token not in advice:
        return None
    raw = advice.split(token, 1)[1]
    return raw.split(";", 1)[0].strip()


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


def _build_irrigation_next_action(resources: dict, health_summary: dict) -> str:
    avoided = int(resources.get("irrigation_avoided_rain") or 0)
    irrigation_alerts = int(resources.get("irrigation_alerts") or 0)
    status = str(health_summary.get("global_status") or "").upper()

    if avoided >= 2:
        return "Reporter l'arrosage lors des episodes de pluie prevue et privilegier un controle humidite sol le matin."
    if irrigation_alerts >= 3 or status == "CRITICAL":
        return "Programmer un arrosage court tot le matin (6h-8h), puis verifier l'humidite du sol 30 min apres."
    if irrigation_alerts > 0 or status == "WARNING":
        return "Maintenir un arrosage modere en debut de journee et eviter l'arrosage en plein apres-midi."
    return "Aucun ajustement urgent: conserver le planning actuel avec verification humidite sol 1 fois par jour."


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

def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


def _ensure_farm_access(db: Session, current_user: models.User, farm_id: int) -> models.Farm:
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    return farm


def _validate_month_key(month: str) -> str:
    try:
        datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc
    return month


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


def _validate_non_negative(value: float | None, label: str):
    if value is None:
        return
    if value < 0:
        raise HTTPException(status_code=400, detail=f"{label} must be >= 0.")


@reports_router.get("/monthly-water", response_model=schemas.MonthlyWaterEntryResponse)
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

    recommendations = evaluate_rules(
        data_dict,
        culture_type=zone.culture_type,
        soil_type=farm.soil_type if farm else None,
    )
    ml_prediction = ml_engine.predict_state(data_dict)
    health_score, zone_status = compute_health_score(recommendations, ml_prediction)

    sorted_recommendations = sorted(
        recommendations,
        key=lambda item: {"high": 0, "medium": 1, "low": 2}.get(item.get("criticality"), 3),
    )

    return {
        "status": "success",
        "zone_id": zone_id,
        "zone_name": zone.name,
        "culture_type": zone.culture_type,
        "soil_type": farm.soil_type if farm else None,
        "health_score": health_score,
        "zone_status": zone_status,
        "recommended_action": sorted_recommendations[0]["action"] if sorted_recommendations else "Aucune action requise",
        "recommendations": sorted_recommendations,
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

    ec_alerts = sum(
        1
        for a in month_alerts
        if (a.parameter or "").lower() in {"soilec", "salinite_excessive"}
    )
    ec_alerts = max(ec_alerts, fertilizer_alerts_from_advice)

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
        "resources": resources_payload,
        "irrigation_efficiency_score": _compute_irrigation_efficiency_score(resources_payload, {"global_status": global_status}),
        "irrigation_next_action": _build_irrigation_next_action(
            resources_payload,
            {"global_status": global_status},
        ),
        "top_recommendations": top_recommendations,
    }

    if include_prompt:
        report_payload["ai_prompt"] = build_monthly_report_prompt(report_payload)
    if include_text:
        report_payload["ai_report_text"] = build_monthly_report_text(report_payload)

    return report_payload


@reports_router.get("/monthly/farm/{farm_id}")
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
        if include_prompt:
            empty_payload["ai_prompt"] = build_monthly_report_prompt(empty_payload)
        if include_text:
            empty_payload["ai_report_text"] = build_monthly_report_text(empty_payload)
        return empty_payload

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

    ec_alerts = sum(
        1
        for a in month_alerts
        if (a.parameter or "").lower() in {"soilec", "salinite_excessive"}
    )
    ec_alerts = max(ec_alerts, fertilizer_alerts_from_advice)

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
        "resources": resources_payload,
        "irrigation_efficiency_score": _compute_irrigation_efficiency_score(resources_payload, {"global_status": global_status}),
        "irrigation_next_action": _build_irrigation_next_action(
            resources_payload,
            {"global_status": global_status},
        ),
        "zone_summaries": zone_summaries,
        "top_recommendations": top_recommendations,
    }

    if include_prompt:
        report_payload["ai_prompt"] = build_monthly_report_prompt(report_payload)
    if include_text:
        report_payload["ai_report_text"] = build_monthly_report_text(report_payload)

    return report_payload
