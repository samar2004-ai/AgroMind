"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/measurements.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime, timedelta, timezone
from threading import Thread
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, desc, func
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user, get_optional_user
from app.routers.requests import (
    maybe_auto_complete_extension_on_first_data,
    maybe_auto_complete_maintenance_on_data,
)
from app.services.ai_service import run_ai_analysis
from app.services.ai_rules import compute_health_score, evaluate_rules, get_contextual_thresholds
from app.services.installation_activation_service import maybe_auto_activate_registration_on_telemetry
from ai.inference.ai_models import ml_engine

router = APIRouter(tags=["Measurements"])
STALE_NODE_WINDOW_MINUTES = 5
FUTURE_DATA_TOLERANCE_MINUTES = 2
HISTORY_LIMIT_MAX = 5000


def _utc_iso(value: Optional[datetime]) -> Optional[str]:
    if not value:
        return None
    if value.tzinfo is None:
        return value.isoformat(timespec="seconds") + "Z"
    return value.astimezone(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds") + "Z"


def _utc_naive(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


# JURY: Recupere la zone cible; 404 si l'identifiant n'existe pas.
def _get_zone_or_404(db: Session, zone_id: int) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone


# JURY: Controle que la zone appartient bien a la ferme de l'utilisateur courant.
def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    zone = _get_zone_or_404(db, zone_id)
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


# JURY: Controle d'acces par noeud en derivant la zone associee.
def _ensure_node_access(db: Session, current_user: models.User, node_id: str):
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail=f"Node {node_id} not found")
    _ensure_zone_access(db, current_user, node.zone_id)


@router.get("/latest")
# JURY: Retourne la mesure la plus recente (zone specifique ou toutes zones du farmer).
def get_latest_measurement(
    zone_id: Optional[int] = Query(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    try:
        max_allowed_ts = datetime.utcnow() + timedelta(minutes=FUTURE_DATA_TOLERANCE_MINUTES)
        query = (
            db.query(models.Measurement)
            .filter(models.Measurement.timestamp <= max_allowed_ts)
            .order_by(desc(models.Measurement.timestamp))
        )

        if zone_id:
            _ensure_zone_access(db, current_user, zone_id)
            query = query.filter(models.Measurement.zone_id == zone_id)
        else:
            query = (
                query.join(models.Zone, models.Measurement.zone_id == models.Zone.id)
                .join(models.Farm, models.Zone.farm_id == models.Farm.id)
                .filter(models.Farm.user_id == current_user.id)
            )

        latest = query.first()

        if not latest:
            return {"message": "No measurements available yet"}

        return {
            "temperature": getattr(latest, "temp_air", 0),
            "humidity": getattr(latest, "hum_air", 0),
            "soilHumidity": getattr(latest, "hum_sol", 0),
            "soilTemperature": getattr(latest, "temp_sol", 0),
            "soilEC": getattr(latest, "ec_sol", 0),
            "light": getattr(latest, "light_lux", 0),
            "airQualityPPM": getattr(latest, "air_quality_ppm", 0),
            "gasPPM": getattr(latest, "air_gas_ppm", None),
            "mq135Raw": getattr(latest, "mq135_raw", None),
            "node_id": latest.node_id,
            "zone_id": latest.zone_id,
            "timestamp": _utc_iso(latest.timestamp),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching latest measurement: {str(e)}")


@router.get("/latest_all_nodes")
# JURY: Retourne la derniere mesure par noeud avec optimisation SQL (subquery max timestamp).
def get_latest_all_nodes(
    db: Session = Depends(database.get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    try:
        node_ids_query = None
        is_admin = bool(current_user and str(current_user.role or "").lower() == "admin")
        if current_user is None or is_admin:
            # Public access: return all nodes (ESP32 display, before login)
            node_ids_query = db.query(models.Node.node_id)
        else:
            node_ids_query = (
                db.query(models.Node)
                .join(models.Zone, models.Node.zone_id == models.Zone.id)
                .join(models.Farm, models.Zone.farm_id == models.Farm.id)
                .filter(models.Farm.user_id == current_user.id)
                .with_entities(models.Node.node_id)
            )

        node_ids = [row[0] for row in node_ids_query.all()]
        if not node_ids:
            return []

        node_meta_by_id = {
            node_id: {
                "zone_id": zone_id,
                "farm_id": farm_id,
                "zone_name": zone_name,
            }
            for node_id, zone_id, farm_id, zone_name in (
                db.query(
                    models.Node.node_id,
                    models.Node.zone_id,
                    models.Zone.farm_id,
                    models.Zone.name,
                )
                .join(models.Zone, models.Node.zone_id == models.Zone.id)
                .filter(models.Node.node_id.in_(node_ids))
                .all()
            )
        }

        # N+1 fix:
        # 1 query to get latest timestamp per node, 1 query to fetch corresponding measurements.
        max_allowed_ts = datetime.utcnow() + timedelta(minutes=FUTURE_DATA_TOLERANCE_MINUTES)
        latest_ts_subquery = (
            db.query(
                models.Measurement.node_id.label("node_id"),
                func.max(models.Measurement.timestamp).label("latest_timestamp"),
            )
            .filter(
                models.Measurement.node_id.in_(node_ids),
                models.Measurement.timestamp <= max_allowed_ts,
            )
            .group_by(models.Measurement.node_id)
            .subquery()
        )

        measurements = (
            db.query(models.Measurement)
            .join(
                latest_ts_subquery,
                and_(
                    models.Measurement.node_id == latest_ts_subquery.c.node_id,
                    models.Measurement.timestamp == latest_ts_subquery.c.latest_timestamp,
                ),
            )
            .all()
        )

        # Handle rare tie on same timestamp for a node by keeping the newest id.
        latest_by_node = {}
        for m in measurements:
            current = latest_by_node.get(m.node_id)
            if current is None or (m.timestamp, m.id) > (current.timestamp, current.id):
                latest_by_node[m.node_id] = m

        results = []
        stale_cutoff = datetime.utcnow() - timedelta(minutes=STALE_NODE_WINDOW_MINUTES)
        for node_id in node_ids:
            latest = latest_by_node.get(node_id)
            if latest:
                node_meta = node_meta_by_id.get(node_id, {})
                current_node_zone_id = node_meta.get("zone_id")
                if current_node_zone_id is not None and latest.zone_id != current_node_zone_id:
                    continue
                if latest.timestamp and latest.timestamp < stale_cutoff:
                    continue
                results.append(
                    {
                        "temperature": getattr(latest, "temp_air", 0),
                        "humidity": getattr(latest, "hum_air", 0),
                        "soilHumidity": getattr(latest, "hum_sol", 0),
                        "soilTemperature": getattr(latest, "temp_sol", 0),
                        "soilEC": getattr(latest, "ec_sol", 0),
                        "light": getattr(latest, "light_lux", 0),
                        "airQualityPPM": getattr(latest, "air_quality_ppm", 0),
                        "gasPPM": getattr(latest, "air_gas_ppm", None),
                        "mq135Raw": getattr(latest, "mq135_raw", None),
                        "node_id": node_id,
                        "farm_id": node_meta.get("farm_id"),
                        "zone_id": latest.zone_id,
                        "zone_name": node_meta.get("zone_name"),
                        "timestamp": _utc_iso(latest.timestamp),
                    }
                )
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching latest measurements: {str(e)}")


@router.get("/analysis/{zone_id}")
# JURY: Lance l'analyse IA d'une zone (rules + ML) et calcule un score de sante interpretable.
def analyze_zone(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """
    Analyze the current state of a zone using the AI Farmer models and Rule-Based Engine.
    """
    try:
        # AI test mode:
        # - Authenticated users keep access control
        # - Anonymous access is allowed for live demo/testing
        if current_user is not None:
            _ensure_zone_access(db, current_user, zone_id)

        # Get latest measurements for this zone (we can aggregate if multiple nodes exist)
        max_allowed_ts = datetime.utcnow() + timedelta(minutes=FUTURE_DATA_TOLERANCE_MINUTES)
        latest_measurements = (
            db.query(models.Measurement)
            .filter(
                models.Measurement.zone_id == zone_id,
                models.Measurement.timestamp <= max_allowed_ts,
            )
            .order_by(desc(models.Measurement.timestamp))
            .limit(10) # Get recent ones
            .all()
        )

        if not latest_measurements:
            return {"status": "no_data", "message": "No data available for analysis in this zone"}

        # Use the most recent one for simple analysis
        latest = latest_measurements[0]
        co2_ppm = getattr(latest, "air_quality_ppm", 0)
        gas_ppm = getattr(latest, "air_gas_ppm", None)
        air_ppm_for_rules = co2_ppm if co2_ppm is not None else gas_ppm
        fire_ppm_for_rules = gas_ppm if gas_ppm is not None else co2_ppm
        data_dict = {
            "temperature": getattr(latest, "temp_air", 0),
            "humidity": getattr(latest, "hum_air", 0),
            "soilHumidity": getattr(latest, "hum_sol", 0),
            "soilTemperature": getattr(latest, "temp_sol", 0),
            "soilEC": getattr(latest, "ec_sol", 0),
            "light": getattr(latest, "light_lux", 0),
            "ppm": air_ppm_for_rules,
            "co2PPM": co2_ppm,
            "gasPPM": gas_ppm,
            "firePPM": fire_ppm_for_rules,
            "mq135Raw": getattr(latest, "mq135_raw", None),
        }

        zone = _get_zone_or_404(db, zone_id)
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        culture_type = zone.culture_type
        soil_type = zone.soil_type_override or (farm.soil_type if farm else None)

        # 1. Rule-Based Engine (context-aware: culture + soil)
        rules_recommendations = evaluate_rules(
            data_dict,
            culture_type=culture_type,
            soil_type=soil_type,
        )
        thresholds = get_contextual_thresholds(culture_type=culture_type, soil_type=soil_type)

        # 2. Machine Learning Engine
        ml_prediction = ml_engine.predict_state(data_dict)
        health_score, health_status = compute_health_score(rules_recommendations, ml_prediction)

        return {
            "status": "success",
            "zone_id": zone_id,
            "zone_name": zone.name,
            "culture_type": culture_type,
            "soil_type": soil_type,
            "health_score": health_score,
            "zone_status": health_status,
            "data": data_dict,
            "ml_analysis": {
                "status": ml_prediction["ml_status"],
                "anomaly_detected": ml_prediction["anomaly_detected"],
                "confidence": ml_prediction.get("ml_confidence"),
            },
            "thresholds": thresholds,
            "rules_recommendations": rules_recommendations,
            "recommendations": rules_recommendations,
            "recommended_action": rules_recommendations[0]["action"] if rules_recommendations else "Aucune action requise"
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error analyzing zone: {str(e)}")


@router.get("/analysis/farm")
@router.get("/analysis-farm")
# JURY: Agrege l'etat global de la ferme a partir des analyses de zones.
def analyze_farm(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    Analyze the current global farm state by averaging latest values of each zone.
    """
    try:
        farms = db.query(models.Farm).filter(models.Farm.user_id == current_user.id).all()
        farm_ids = [farm.id for farm in farms]
        if not farm_ids:
            return {"status": "no_data", "message": "No farm available for this user"}

        zone_ids = [
            zone.id
            for zone in db.query(models.Zone).filter(models.Zone.farm_id.in_(farm_ids)).all()
        ]
        if not zone_ids:
            return {"status": "no_data", "message": "No zones available for this farm"}

        max_allowed_ts = datetime.utcnow() + timedelta(minutes=FUTURE_DATA_TOLERANCE_MINUTES)
        latest_ts_subquery = (
            db.query(
                models.Measurement.zone_id.label("zone_id"),
                func.max(models.Measurement.timestamp).label("latest_timestamp"),
            )
            .filter(
                models.Measurement.zone_id.in_(zone_ids),
                models.Measurement.timestamp <= max_allowed_ts,
            )
            .group_by(models.Measurement.zone_id)
            .subquery()
        )

        latest_measurements = (
            db.query(models.Measurement)
            .join(
                latest_ts_subquery,
                and_(
                    models.Measurement.zone_id == latest_ts_subquery.c.zone_id,
                    models.Measurement.timestamp == latest_ts_subquery.c.latest_timestamp,
                ),
            )
            .all()
        )

        if not latest_measurements:
            return {"status": "no_data", "message": "No measurement data available for farm analysis"}

        def _rules_ppm(measurement):
            return max(
                [
                    value
                    for value in (measurement.air_quality_ppm, getattr(measurement, "air_gas_ppm", None))
                    if value is not None
                ]
                or [0]
            )

        count = len(latest_measurements)
        avg_data = {
            "temperature": sum((m.temp_air or 0) for m in latest_measurements) / count,
            "humidity": sum((m.hum_air or 0) for m in latest_measurements) / count,
            "soilHumidity": sum((m.hum_sol or 0) for m in latest_measurements) / count,
            "soilTemperature": sum((m.temp_sol or 0) for m in latest_measurements) / count,
            "soilEC": sum((m.ec_sol or 0) for m in latest_measurements) / count,
            "light": sum((m.light_lux or 0) for m in latest_measurements) / count,
            "ppm": sum(_rules_ppm(m) for m in latest_measurements) / count,
            "co2PPM": sum((m.air_quality_ppm or 0) for m in latest_measurements) / count,
            "gasPPM": sum((m.air_gas_ppm or 0) for m in latest_measurements) / count,
        }

        zones_map = {z.id: z for z in db.query(models.Zone).filter(models.Zone.id.in_(zone_ids)).all()}
        farms_map = {f.id: f for f in farms}

        per_zone_scores = []
        per_zone_statuses = []
        per_zone_recommendations = []
        for m in latest_measurements:
            zone = zones_map.get(m.zone_id)
            farm = farms_map.get(zone.farm_id) if zone else None
            culture_type = zone.culture_type if zone else None
            soil_type = (zone.soil_type_override if zone and getattr(zone, "soil_type_override", None) else None) or (
                farm.soil_type if farm else None
            )
            zone_data = {
                "temperature": m.temp_air or 0,
                "humidity": m.hum_air or 0,
                "soilHumidity": m.hum_sol or 0,
                "soilTemperature": m.temp_sol or 0,
                "soilEC": m.ec_sol or 0,
                "light": m.light_lux or 0,
                "ppm": _rules_ppm(m),
                "co2PPM": m.air_quality_ppm or 0,
                "gasPPM": m.air_gas_ppm or 0,
            }
            zone_recs = evaluate_rules(zone_data, culture_type=culture_type, soil_type=soil_type)
            zone_ml = ml_engine.predict_state(zone_data)
            zone_score, zone_status = compute_health_score(zone_recs, zone_ml)
            per_zone_scores.append(zone_score)
            per_zone_statuses.append(zone_status)
            if zone_recs:
                per_zone_recommendations.append(zone_recs[0])

        health_score = int(round(sum(per_zone_scores) / len(per_zone_scores))) if per_zone_scores else 0
        if "CRITICAL" in per_zone_statuses:
            health_status = "CRITICAL"
        elif "WARNING" in per_zone_statuses:
            health_status = "WARNING"
        else:
            health_status = "NORMAL"

        ml_prediction = ml_engine.predict_state(avg_data)
        rules_recommendations = per_zone_recommendations

        primary_farm = farms[0] if farms else None
        return {
            "status": "success",
            "scope": "farm",
            "farm_id": primary_farm.id if primary_farm else None,
            "farm_name": primary_farm.farm_name if primary_farm else None,
            "zones_count": len(zone_ids),
            "health_score": health_score,
            "zone_status": health_status,
            "data": avg_data,
            "ml_analysis": {
                "status": ml_prediction["ml_status"],
                "anomaly_detected": ml_prediction["anomaly_detected"],
            },
            "rules_recommendations": rules_recommendations,
            "recommendations": rules_recommendations,
            "recommended_action": rules_recommendations[0]["action"] if rules_recommendations else "Aucune action requise",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error analyzing farm: {str(e)}")


@router.post("/")
# JURY: Ingestion capteur: enregistre la mesure, declenche IA/alertes et automatisations metier.
def create_measurement(
    measurement: schemas.MeasurementCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    try:
        _ensure_zone_access(db, current_user, measurement.zone_id)

        node = db.query(models.Node).filter(models.Node.node_id == measurement.node_id).first()
        if not node:
            raise HTTPException(status_code=404, detail=f"Node {measurement.node_id} not found")

        if node.zone_id != measurement.zone_id:
            raise HTTPException(status_code=400, detail="Node does not belong to provided zone")

        if (node.status or "").lower() != "active":
            node.status = "active"

        new_measurement = models.Measurement(
            temp_air=measurement.temperature,
            hum_air=measurement.humidity,
            hum_sol=measurement.soilHumidity,
            temp_sol=measurement.soilTemperature,
            ec_sol=measurement.soilEC,
            light_lux=measurement.light,
            air_quality_ppm=measurement.airQualityPPM if measurement.airQualityPPM is not None else measurement.airQuality,
            air_gas_ppm=measurement.gasPPM,
            mq135_raw=measurement.mq135Raw,
            zone_id=measurement.zone_id,
            node_id=measurement.node_id,
            timestamp=datetime.utcnow(),
        )
        db.add(new_measurement)
        db.flush()
        maybe_auto_complete_extension_on_first_data(
            db,
            node_public_id=measurement.node_id,
            zone_id=measurement.zone_id,
        )
        maybe_auto_complete_maintenance_on_data(
            db,
            node_public_id=measurement.node_id,
            zone_id=measurement.zone_id,
        )
        maybe_auto_activate_registration_on_telemetry(
            db,
            zone_id=measurement.zone_id,
            node_public_id=measurement.node_id,
        )
        db.commit()
        db.refresh(new_measurement)
        Thread(target=run_ai_analysis, args=(new_measurement.id,)).start()

        return {"status": "success", "measurement_id": new_measurement.id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating measurement: {str(e)}")


@router.get("/zone/{zone_id}")
# JURY: Historique des mesures d'une zone avec controle d'acces.
def get_zone_measurements(
    zone_id: int,
    limit: int = Query(500, ge=1, le=HISTORY_LIMIT_MAX),
    start: Optional[datetime] = Query(None, description="Date debut ISO optionnelle"),
    end: Optional[datetime] = Query(None, description="Date fin ISO optionnelle"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    try:
        _ensure_zone_access(db, current_user, zone_id)

        query = db.query(models.Measurement).filter(models.Measurement.zone_id == zone_id)
        start_dt = _utc_naive(start)
        end_dt = _utc_naive(end)
        if start_dt:
            query = query.filter(models.Measurement.timestamp >= start_dt)
        if end_dt:
            query = query.filter(models.Measurement.timestamp < end_dt)

        measurements = query.order_by(desc(models.Measurement.timestamp)).limit(limit).all()

        return [
            {
                "temperature": m.temp_air,
                "humidity": m.hum_air,
                "soilHumidity": m.hum_sol,
                "soilTemperature": m.temp_sol,
                "soilEC": m.ec_sol,
                "light": m.light_lux,
                "airQualityPPM": m.air_quality_ppm,
                "gasPPM": m.air_gas_ppm,
                "mq135Raw": m.mq135_raw,
                "node_id": m.node_id,
                "zone_id": m.zone_id,
                "timestamp": _utc_iso(m.timestamp),
            }
            for m in reversed(measurements)
        ]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching measurements: {str(e)}")


@router.get("/node/{node_id}")
# JURY: Historique des mesures d'un noeud avec controle d'acces.
def get_node_measurements(
    node_id: str,
    limit: int = Query(500, ge=1, le=HISTORY_LIMIT_MAX),
    start: Optional[datetime] = Query(None, description="Date debut ISO optionnelle"),
    end: Optional[datetime] = Query(None, description="Date fin ISO optionnelle"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    try:
        _ensure_node_access(db, current_user, node_id)

        query = db.query(models.Measurement).filter(models.Measurement.node_id == node_id)
        start_dt = _utc_naive(start)
        end_dt = _utc_naive(end)
        if start_dt:
            query = query.filter(models.Measurement.timestamp >= start_dt)
        if end_dt:
            query = query.filter(models.Measurement.timestamp < end_dt)

        measurements = query.order_by(desc(models.Measurement.timestamp)).limit(limit).all()

        return [
            {
                "temperature": m.temp_air,
                "humidity": m.hum_air,
                "soilHumidity": m.hum_sol,
                "soilTemperature": m.temp_sol,
                "soilEC": m.ec_sol,
                "light": m.light_lux,
                "airQualityPPM": m.air_quality_ppm,
                "gasPPM": m.air_gas_ppm,
                "mq135Raw": m.mq135_raw,
                "node_id": m.node_id,
                "zone_id": m.zone_id,
                "timestamp": _utc_iso(m.timestamp),
            }
            for m in reversed(measurements)
        ]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching node measurements: {str(e)}")


@router.get("/health")
# JURY: Endpoint technique de verification de disponibilite du module measurements.
def health_check(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    try:
        count = (
            db.query(models.Measurement)
            .join(models.Zone, models.Measurement.zone_id == models.Zone.id)
            .join(models.Farm, models.Zone.farm_id == models.Farm.id)
            .filter(models.Farm.user_id == current_user.id)
            .count()
        )

        return {
            "status": "ok",
            "measurement_count": count,
            "timestamp": _utc_iso(datetime.utcnow()),
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
            "timestamp": _utc_iso(datetime.utcnow()),
        }




