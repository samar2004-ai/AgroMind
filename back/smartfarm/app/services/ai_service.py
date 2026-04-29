import logging
import sys
from datetime import datetime, timedelta
from pathlib import Path

from app.database import SessionLocal
from app.models import Alert, Farm, Measurement, Prediction, Zone
from app.services.weather_service import get_weather_context_sync

ai_root = Path(__file__).resolve().parent.parent.parent / "ai"
if str(ai_root) not in sys.path:
    sys.path.insert(0, str(ai_root))

from ai.inference.ai_models import ml_engine
from ai.inference.ai_rules import (
    compute_health_score,
    detect_disease_risk,
    evaluate_rules,
    get_contextual_thresholds,
)

logger = logging.getLogger(__name__)

ALERTABLE_CRITICALITIES = {"medium", "high"}
ALERT_COOLDOWN_MINUTES = 30
DEFAULT_ZONE_CONFIG = {
    "irrigation_duration_min": 15,
    "pump_flow_lph": 500,
}


def _is_alertable_rule(violation: dict) -> bool:
    return (violation.get("criticality") or "").lower() in ALERTABLE_CRITICALITIES


def _in_cooldown(db, measurement: Measurement, key: tuple[str, str]) -> bool:
    latest_same_alert = (
        db.query(Alert)
        .filter(
            Alert.zone_id == measurement.zone_id,
            Alert.node_id == measurement.node_id,
            Alert.parameter == key[0],
            Alert.issue == key[1],
        )
        .order_by(Alert.created_at.desc())
        .first()
    )
    if not latest_same_alert or not latest_same_alert.created_at:
        return False

    return datetime.utcnow() - latest_same_alert.created_at < timedelta(minutes=ALERT_COOLDOWN_MINUTES)


def compute_resource_optimization(
    data_dict: dict,
    weather_context: dict | None,
    culture_type: str | None = None,
    soil_type: str | None = None,
    zone_config: dict | None = None,
) -> dict:
    """
    Advice-only optimization for reports:
    - water (irrigation need / rain-based cancel / estimated savings)
    - fertilizer (EC too high/low)
    """
    cfg = {**DEFAULT_ZONE_CONFIG, **(zone_config or {})}
    thresholds = get_contextual_thresholds(culture_type, soil_type)

    soil_humidity = data_dict.get("soilHumidity")
    soil_ec = data_dict.get("soilEC")
    soil_hum_min = thresholds["soilHumidity"]["min"]
    soil_ec_min = thresholds["soilEC"]["min"]
    soil_ec_max = thresholds["soilEC"]["max"]

    irrigation_needed = soil_humidity is not None and soil_humidity < soil_hum_min
    irrigation_cancelled = False
    water_saved_liters = 0.0

    if irrigation_needed and weather_context:
        rain_today = bool(weather_context.get("rain_expected_today"))
        precipitation_mm = float(weather_context.get("precipitation_mm") or 0)
        if rain_today and precipitation_mm >= 5.0:
            irrigation_cancelled = True
            duration_h = cfg["irrigation_duration_min"] / 60
            water_saved_liters = round(cfg["pump_flow_lph"] * duration_h, 1)

    fertilizer_alert = False
    fertilizer_reason = None
    if soil_ec is not None:
        if soil_ec > soil_ec_max:
            fertilizer_alert = True
            fertilizer_reason = "ec_high"
        elif soil_ec < soil_ec_min:
            fertilizer_alert = True
            fertilizer_reason = "ec_low"

    return {
        "irrigation_needed": irrigation_needed,
        "irrigation_cancelled": irrigation_cancelled,
        "water_saved_liters": water_saved_liters,
        "fertilizer_alert": fertilizer_alert,
        "fertilizer_reason": fertilizer_reason,
    }


def _format_resources_for_advice(resources: dict) -> str:
    """
    Machine-readable markers for monthly reports.
    Keep format stable: RES_KEY=value
    """
    return "; ".join(
        [
            f"RES_IRRIGATION_NEEDED={1 if resources['irrigation_needed'] else 0}",
            f"RES_IRRIGATION_CANCELLED={1 if resources['irrigation_cancelled'] else 0}",
            f"RES_WATER_SAVED_L={resources['water_saved_liters']:.1f}",
            f"RES_FERTILIZER_ALERT={1 if resources['fertilizer_alert'] else 0}",
            f"RES_FERTILIZER_REASON={resources['fertilizer_reason'] or 'none'}",
        ]
    )


def run_ai_analysis(measurement_id: int):
    db = SessionLocal()
    try:
        measurement = db.query(Measurement).filter(Measurement.id == measurement_id).first()
        if not measurement:
            logger.error("AI Error: Measurement %s not found", measurement_id)
            return

        zone = db.query(Zone).filter(Zone.id == measurement.zone_id).first()
        farm = db.query(Farm).filter(Farm.id == zone.farm_id).first() if zone else None

        weather_context = None
        if farm and getattr(farm, "gps_lat", None) is not None and getattr(farm, "gps_lng", None) is not None:
            try:
                weather_context = get_weather_context_sync(farm.gps_lat, farm.gps_lng)
            except Exception as exc:
                logger.warning("Weather context failed for farm %s: %s", getattr(farm, "id", None), exc)

        culture_type = zone.culture_type if zone else None
        soil_type = farm.soil_type if farm else None

        data_dict = {
            "temperature": measurement.temp_air,
            "humidity": measurement.hum_air,
            "soilHumidity": measurement.hum_sol,
            "soilTemperature": measurement.temp_sol,
            "soilEC": measurement.ec_sol,
            "light": measurement.light_lux,
            "ppm": measurement.air_quality_ppm,
        }

        rules_violations = evaluate_rules(
            data_dict,
            culture_type=culture_type,
            soil_type=soil_type,
        )

        disease_risks = detect_disease_risk(
            data_dict,
            culture_type=culture_type,
            soil_type=soil_type,
        )

        # Weather recommendation for water saving (kept as info for reports, not as active alert).
        try:
            if weather_context:
                if weather_context.get("rain_expected_today") and (data_dict.get("soilHumidity") or 0) > 40:
                    rules_violations.append(
                        {
                            "parameter": "soilHumidity",
                            "issue": "Rain expected",
                            "action": "Pluie prevue: suspendre l'irrigation aujourd'hui",
                            "criticality": "info",
                        }
                    )

                if weather_context.get("weather_alert") == "canicule" and (data_dict.get("temperature") or 0) > 30:
                    for violation in rules_violations:
                        if violation.get("parameter") == "temperature":
                            violation["criticality"] = "high"
                    rules_violations.append(
                        {
                            "parameter": "temperature",
                            "issue": "External heatwave",
                            "action": "Canicule confirmee: proteger rapidement les cultures",
                            "criticality": "high",
                        }
                    )
        except Exception:
            logger.exception("Error while applying weather-based rules")

        alertable_violations = [violation for violation in rules_violations if _is_alertable_rule(violation)]

        active_violation_keys = {
            (violation.get("parameter"), violation.get("issue")) for violation in alertable_violations
        }
        active_disease_keys = {(risk.get("disease_name"), risk.get("symptoms")) for risk in disease_risks}
        active_alert_keys = active_violation_keys | active_disease_keys

        unresolved_alerts = (
            db.query(Alert)
            .filter(
                Alert.zone_id == measurement.zone_id,
                Alert.node_id == measurement.node_id,
                Alert.resolved_at == None,
            )
            .all()
        )
        unresolved_keys = {(alert.parameter, alert.issue) for alert in unresolved_alerts}

        for alert in unresolved_alerts:
            if (alert.parameter, alert.issue) not in active_alert_keys:
                alert.resolved_at = datetime.utcnow()

        for violation in alertable_violations:
            key = (violation.get("parameter"), violation.get("issue"))
            if key in unresolved_keys or _in_cooldown(db, measurement, key):
                continue

            db.add(
                Alert(
                    zone_id=measurement.zone_id,
                    node_id=measurement.node_id,
                    measurement_id=measurement_id,
                    parameter=violation.get("parameter"),
                    issue=violation.get("issue"),
                    action=violation.get("action"),
                    criticality=violation.get("criticality", "medium"),
                )
            )

        for disease_risk in disease_risks:
            key = (disease_risk.get("disease_name"), disease_risk.get("symptoms"))
            if key in unresolved_keys or _in_cooldown(db, measurement, key):
                continue

            db.add(
                Alert(
                    zone_id=measurement.zone_id,
                    node_id=measurement.node_id,
                    measurement_id=measurement_id,
                    parameter=disease_risk.get("disease_name"),
                    issue=disease_risk.get("symptoms"),
                    action=disease_risk.get("recommended_action"),
                    criticality="high" if disease_risk.get("risk_level") == "high" else "medium",
                )
            )

        db.commit()

        ml_prediction = ml_engine.predict_state(data_dict)
        health_score, health_status = compute_health_score(
            rules_violations,
            ml_prediction,
            weather_context=weather_context,
            diseases=disease_risks,
        )

        resources = compute_resource_optimization(
            data_dict=data_dict,
            weather_context=weather_context,
            culture_type=culture_type,
            soil_type=soil_type,
            zone_config=None,
        )

        advice_parts = [f"[{violation.get('parameter')}] {violation.get('action')}" for violation in rules_violations]
        violations_advice = "; ".join(advice_parts) if advice_parts else "Zone is in optimal condition"

        disease_prefix = ""
        if disease_risks:
            disease_summary = ", ".join(f"{d.get('disease_name')}({d.get('risk_level')})" for d in disease_risks)
            disease_prefix = f"MALADIES: {disease_summary}; "

        resource_markers = _format_resources_for_advice(resources)
        advice = f"score={health_score}; {disease_prefix}{violations_advice}; {resource_markers}"
        if len(advice) > 500:
            advice = advice[:497] + "..."

        db.add(
            Prediction(
                measurement_id=measurement_id,
                type="zone_health",
                result=health_status,
                confidence=0.8 if health_status == "CRITICAL" else 0.88 if health_status == "WARNING" else 0.95,
                advice=advice,
            )
        )
        db.commit()

        logger.info(
            "AI Analysis complete for measurement %s: status=%s score=%s rule_alerts=%s disease_alerts=%s ml=%s",
            measurement_id,
            health_status,
            health_score,
            len(alertable_violations),
            len(disease_risks),
            ml_prediction["ml_status"],
        )
    except Exception as exc:
        logger.error("AI Service Error: %s", exc, exc_info=True)
        db.rollback()
    finally:
        db.close()
