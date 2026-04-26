from datetime import datetime
import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, desc, func
from sqlalchemy.orm import Session

from app import database, models
from app.security import get_current_user

# ─────────────────────────────────────────────────────────────────────────────
# NEW: Import from centralized AI module
# ─────────────────────────────────────────────────────────────────────────────
ai_root = Path(__file__).resolve().parent.parent.parent / "ai"
if str(ai_root) not in sys.path:
    sys.path.insert(0, str(ai_root))

from ai.inference.ai_models import ml_engine
from ai.inference.ai_rules import compute_health_score, evaluate_rules

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])
reports_router = APIRouter(prefix="/api/reports", tags=["Reports"])

def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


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
    irrigation_avoided_rain = sum(
        1
        for a in month_alerts
        if "rain expected" in (a.issue or "").lower()
        or "pluie" in (a.action or "").lower()
    )
    if irrigation_avoided_rain == 0:
        irrigation_avoided_rain = sum(
            1
            for pred in month_predictions
            if "rain expected" in (pred.advice or "").lower()
            or "pluie prevue" in (pred.advice or "").lower()
            or "suspendre l'irrigation" in (pred.advice or "").lower()
        )

    estimated_water_saved_liters = irrigation_avoided_rain * 120
    ec_alerts = sum(
        1
        for a in month_alerts
        if (a.parameter or "").lower() in {"soilec", "salinite_excessive"}
    )

    top_recommendations = []
    top_actions = sorted(action_frequency.items(), key=lambda item: item[1], reverse=True)[:2]
    for idx, (action, _) in enumerate(top_actions, start=1):
        top_recommendations.append({"priority": idx, "action": action})

    if not top_recommendations:
        top_recommendations = [{"priority": 1, "action": "Continuer la surveillance reguliere de la zone"}]

    return {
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
            "by_parameter": by_parameter,
        },
        "diseases_detected": diseases_detected,
        "resources": {
            "irrigation_alerts": irrigation_alerts,
            "irrigation_avoided_rain": irrigation_avoided_rain,
            "estimated_water_saved_liters": estimated_water_saved_liters,
            "ec_alerts": ec_alerts,
        },
        "top_recommendations": top_recommendations,
    }
