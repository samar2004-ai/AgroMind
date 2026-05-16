"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/ai_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import logging
import sys
from datetime import datetime, timedelta
from pathlib import Path

from app.database import SessionLocal
from app.models import Alert, Farm, Measurement, Prediction, Zone
from app.services.weather_service import get_weather_context_sync
from sqlalchemy import func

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
DISEASE_ALERT_PARAMETERS = {
    "mildiou",
    "stress_hydrique",
    "brulure_foliaire",
    "salinite_excessive",
    "pourriture_racines",
    "coup_de_chaleur",
}
SOIL_PROFILE_DEFAULTS = {
    # Approximate agronomic profiles used only when direct lab data (N/P/K/pH) is unavailable.
    "sandy": {"N": 38.0, "P": 32.0, "K": 40.0, "ph": 6.1},
    "sand": {"N": 38.0, "P": 32.0, "K": 40.0, "ph": 6.1},
    "clay": {"N": 62.0, "P": 54.0, "K": 66.0, "ph": 6.8},
    "clayey": {"N": 62.0, "P": 54.0, "K": 66.0, "ph": 6.8},
    "loam": {"N": 54.0, "P": 48.0, "K": 58.0, "ph": 6.5},
    "silt": {"N": 58.0, "P": 50.0, "K": 60.0, "ph": 6.6},
    "silty": {"N": 58.0, "P": 50.0, "K": 60.0, "ph": 6.6},
}
SOIL_PROFILE_FALLBACK = {"N": 50.0, "P": 50.0, "K": 50.0, "ph": 6.5}


# JURY-FUNC: Orchestre la logique metier pour: clamp float.
def _clamp_float(value: float, lower: float, upper: float) -> float:
    return max(lower, min(float(value), upper))


# JURY-FUNC: Orchestre la logique metier pour: infer crop features.
def build_crop_features(
    *,
    data_dict: dict,
    soil_type: str | None,
    weather_context: dict | None,
) -> tuple[dict, str]:
    """
    Build crop-model features from runtime data.
    Runtime sensors do not provide direct N/P/K/pH lab values, so we derive an
    approximate profile from soil type + EC + humidity + weather as a pragmatic fallback.
    """
    soil_key = str(soil_type or "").strip().lower()
    profile = SOIL_PROFILE_DEFAULTS.get(soil_key, SOIL_PROFILE_FALLBACK).copy()

    ec = data_dict.get("soilEC")
    if ec is not None:
        try:
            ec_factor = _clamp_float(float(ec) / 1.5, 0.6, 1.4)
            profile["N"] = _clamp_float(profile["N"] * ec_factor, 0.0, 140.0)
            profile["P"] = _clamp_float(profile["P"] * ec_factor, 5.0, 145.0)
            profile["K"] = _clamp_float(profile["K"] * ec_factor, 5.0, 205.0)
        except (TypeError, ValueError):
            pass

    soil_humidity = data_dict.get("soilHumidity")
    if soil_humidity is not None:
        try:
            h = _clamp_float(float(soil_humidity), 0.0, 100.0)
            # Dry soils tend to show lower nutrient availability.
            if h < 20:
                profile["N"] = _clamp_float(profile["N"] * 0.92, 0.0, 140.0)
                profile["P"] = _clamp_float(profile["P"] * 0.94, 5.0, 145.0)
                profile["K"] = _clamp_float(profile["K"] * 0.95, 5.0, 205.0)
        except (TypeError, ValueError):
            pass

    rainfall = 103.0
    if weather_context:
        try:
            precipitation_mm = float(weather_context.get("precipitation_mm") or 0.0)
            rain_expected = bool(weather_context.get("rain_expected_today"))
            rainfall = 100.0 + precipitation_mm * (8.0 if rain_expected else 4.0)
            rainfall = _clamp_float(rainfall, 20.0, 300.0)
        except (TypeError, ValueError):
            rainfall = 103.0

    crop_features = {
        "N": profile["N"],
        "P": profile["P"],
        "K": profile["K"],
        "temperature": _clamp_float(float(data_dict.get("temperature") or 25.0), 8.8, 43.7),
        "humidity": _clamp_float(float(data_dict.get("humidity") or 60.0), 14.0, 100.0),
        "ph": _clamp_float(float(profile["ph"]), 3.5, 9.9),
        "rainfall": rainfall,
    }
    return crop_features, ("derived_from_soil_type+ec+weather")


# JURY-FUNC: Orchestre la logique metier pour: is alertable rule.
def _is_alertable_rule(violation: dict) -> bool:
    return (violation.get("criticality") or "").lower() in ALERTABLE_CRITICALITIES


# JURY-FUNC: Orchestre la logique metier pour: alert identity.
def _alert_identity(parameter: str | None, issue: str | None) -> tuple[str, str]:
    """
    Normalize alert identity so the same unresolved problem is not re-created.
    For disease alerts, ignore dynamic symptom text (values vary every measure).
    """
    parameter_norm = (parameter or "").strip().lower()
    issue_norm = (issue or "").strip().lower()
    if parameter_norm in DISEASE_ALERT_PARAMETERS:
        return parameter_norm, "__disease_active__"
    return parameter_norm, issue_norm


# JURY-FUNC: Orchestre la logique metier pour: in cooldown.
def _in_cooldown(db, measurement: Measurement, key: tuple[str, str]) -> bool:
    parameter, issue = key
    parameter_norm = (parameter or "").strip().lower()
    issue_norm = (issue or "").strip().lower()
    latest_same_alert = (
        db.query(Alert)
        .filter(
            Alert.zone_id == measurement.zone_id,
            Alert.node_id == measurement.node_id,
            func.lower(func.coalesce(Alert.parameter, "")) == parameter_norm,
        )
    )
    if parameter_norm not in DISEASE_ALERT_PARAMETERS:
        latest_same_alert = latest_same_alert.filter(
            func.lower(func.coalesce(Alert.issue, "")) == issue_norm
        )

    latest_same_alert = latest_same_alert.order_by(Alert.created_at.desc()).first()
    if not latest_same_alert or not latest_same_alert.created_at:
        return False

    return datetime.utcnow() - latest_same_alert.created_at < timedelta(minutes=ALERT_COOLDOWN_MINUTES)


# JURY-FUNC: Orchestre la logique metier pour: compute resource optimization.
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


# JURY-FUNC: Transforme/formate les donnees pour: format resources for advice.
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


# JURY-FUNC: Controle le cycle d execution pour: run ai analysis.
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
        lat = None
        lng = None
        if farm and getattr(farm, "gps_lat", None) is not None and getattr(farm, "gps_lng", None) is not None:
            lat = farm.gps_lat
            lng = farm.gps_lng
        elif zone and getattr(zone, "gps_lat", None) is not None and getattr(zone, "gps_lng", None) is not None:
            lat = zone.gps_lat
            lng = zone.gps_lng

        if lat is not None and lng is not None:
            try:
                weather_context = get_weather_context_sync(lat, lng)
            except Exception as exc:
                logger.warning("Weather context failed for farm %s: %s", getattr(farm, "id", None), exc)

        culture_type = zone.culture_type if zone else None
        soil_type = None
        if zone and getattr(zone, "soil_type_override", None):
            soil_type = zone.soil_type_override
        elif farm:
            soil_type = farm.soil_type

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
            _alert_identity(violation.get("parameter"), violation.get("issue"))
            for violation in alertable_violations
        }
        active_disease_keys = {
            _alert_identity(risk.get("disease_name"), risk.get("symptoms"))
            for risk in disease_risks
        }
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
        now_utc = datetime.utcnow()
        unresolved_by_identity: dict[tuple[str, str], Alert] = {}
        for alert in sorted(
            unresolved_alerts,
            key=lambda a: a.created_at or datetime.min,
            reverse=True,
        ):
            identity = _alert_identity(alert.parameter, alert.issue)
            # Keep only the newest unresolved alert for each logical identity.
            if identity in unresolved_by_identity:
                alert.resolved_at = now_utc
                continue
            unresolved_by_identity[identity] = alert

        unresolved_keys = set(unresolved_by_identity.keys())
        for identity, alert in unresolved_by_identity.items():
            if identity not in active_alert_keys:
                alert.resolved_at = now_utc
                unresolved_keys.discard(identity)

        for violation in alertable_violations:
            raw_key = (violation.get("parameter"), violation.get("issue"))
            identity_key = _alert_identity(raw_key[0], raw_key[1])
            if identity_key in unresolved_keys:
                continue
            if _in_cooldown(db, measurement, identity_key):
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
            raw_key = (disease_risk.get("disease_name"), disease_risk.get("symptoms"))
            identity_key = _alert_identity(raw_key[0], raw_key[1])
            if identity_key in unresolved_keys:
                continue
            if _in_cooldown(db, measurement, identity_key):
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
        crop_features, crop_features_source = build_crop_features(
            data_dict=data_dict,
            soil_type=soil_type,
            weather_context=weather_context,
        )
        crop_prediction = ml_engine.predict_crop(crop_features)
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

        crop_advice = (
            f"source={crop_features_source}; "
            f"N={crop_features['N']:.1f},P={crop_features['P']:.1f},K={crop_features['K']:.1f},"
            f"ph={crop_features['ph']:.2f},rainfall={crop_features['rainfall']:.1f}"
        )
        db.add(
            Prediction(
                measurement_id=measurement_id,
                type="crop_recommendation",
                result=str(crop_prediction or "unknown"),
                confidence=None,
                advice=crop_advice[:500],
            )
        )
        db.commit()

        logger.info(
            "AI Analysis complete for measurement %s: status=%s score=%s crop=%s rule_alerts=%s disease_alerts=%s ml=%s",
            measurement_id,
            health_status,
            health_score,
            crop_prediction,
            len(alertable_violations),
            len(disease_risks),
            ml_prediction["ml_status"],
        )
    except Exception as exc:
        logger.error("AI Service Error: %s", exc, exc_info=True)
        db.rollback()
    finally:
        db.close()



