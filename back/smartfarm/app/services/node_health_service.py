"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services
ode_health_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta

from sqlalchemy import func

from app.database import SessionLocal
from app.models import Alert, AuditLog, Farm, Measurement, Node, ServiceRequest, Zone

logger = logging.getLogger(__name__)

OFFLINE_TIMEOUT_MINUTES = 120
CHECK_INTERVAL_SECONDS = 30
OFFLINE_PARAMETER = "sensor_status"
OFFLINE_ISSUE = "Sensor offline"
OFFLINE_ACTION = "Verifier alimentation, reseau MQTT et redemarrer le capteur."
TECHNICAL_ALERT_KEYWORDS = {
    "offline",
    "hors ligne",
    "panne",
    "fault",
    "defaillant",
    "defaillante",
    "sensor",
    "capteur",
    "node",
    "noeud",
    "mqtt",
    "connexion",
    "network",
    "reseau",
}
AUTO_MAINTENANCE_ACTIVE_STATUSES = {
    "pending",
    "approved",
    "approved_waiting_installation",
    "mark_installed",
}

_monitor_thread: threading.Thread | None = None
_stop_event = threading.Event()


# JURY-FUNC: Orchestre la logique metier pour: latest measurement map.
def _latest_measurement_map(db) -> dict[str, tuple[datetime | None, int | None]]:
    rows = (
        db.query(
            Measurement.node_id,
            func.max(Measurement.timestamp).label("latest_ts"),
            func.max(Measurement.id).label("latest_id"),
        )
        .filter(Measurement.node_id != None)
        .group_by(Measurement.node_id)
        .all()
    )
    return {node_id: (latest_ts, latest_id) for node_id, latest_ts, latest_id in rows}


# JURY-FUNC: Orchestre la logique metier pour: has active offline alert.
def _has_active_offline_alert(db, node_id: str) -> bool:
    return (
        db.query(Alert)
        .filter(
            Alert.node_id == node_id,
            Alert.parameter == OFFLINE_PARAMETER,
            Alert.issue == OFFLINE_ISSUE,
            Alert.resolved_at == None,
        )
        .first()
        is not None
    )


# JURY-FUNC: Recupere les donnees pour: get active offline alert.
def _get_active_offline_alert(db, node_id: str) -> Alert | None:
    return (
        db.query(Alert)
        .filter(
            Alert.node_id == node_id,
            Alert.parameter == OFFLINE_PARAMETER,
            Alert.issue == OFFLINE_ISSUE,
            Alert.resolved_at == None,
        )
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .first()
    )


# JURY-FUNC: Orchestre la logique metier pour: resolve offline alerts.
def _resolve_offline_alerts(db, node_id: str) -> int:
    open_alerts = (
        db.query(Alert)
        .filter(
            Alert.node_id == node_id,
            Alert.parameter == OFFLINE_PARAMETER,
            Alert.issue == OFFLINE_ISSUE,
            Alert.resolved_at == None,
        )
        .all()
    )
    now = datetime.utcnow()
    for a in open_alerts:
        a.resolved_at = now
    return len(open_alerts)


# JURY-FUNC: Orchestre la logique metier pour: has open maintenance request for zone.
def _has_open_maintenance_request_for_zone(db, zone_id: int) -> bool:
    return (
        db.query(ServiceRequest)
        .filter(
            ServiceRequest.type == "maintenance_node",
            ServiceRequest.zone_id == zone_id,
            ServiceRequest.status.in_(list(AUTO_MAINTENANCE_ACTIVE_STATUSES)),
        )
        .first()
        is not None
    )


# JURY-FUNC: Orchestre la logique metier pour: has maintenance request for source alert.
def _has_maintenance_request_for_source_alert(db, *, zone_id: int, source_alert_id: int | None) -> bool:
    if source_alert_id is None:
        return False

    requests = (
        db.query(ServiceRequest)
        .filter(
            ServiceRequest.type == "maintenance_node",
            ServiceRequest.zone_id == zone_id,
        )
        .all()
    )
    for req in requests:
        payload_json = dict(req.payload_json or {})
        try:
            existing_source_id = payload_json.get("source_alert_id")
            if existing_source_id is not None and int(existing_source_id) == int(source_alert_id):
                return True
        except (TypeError, ValueError):
            continue
    return False


# JURY-FUNC: Orchestre la logique metier pour: is technical alert candidate.
def _is_technical_alert_candidate(alert: Alert) -> bool:
    text = " ".join(
        [
            str(alert.parameter or ""),
            str(alert.issue or ""),
            str(alert.action or ""),
        ]
    ).lower()
    return any(keyword in text for keyword in TECHNICAL_ALERT_KEYWORDS)


# JURY-FUNC: Orchestre la logique metier pour: find persistent technical alert.
def _find_persistent_technical_alert(
    db,
    *,
    node_public_id: str,
    cutoff: datetime,
) -> Alert | None:
    candidates = (
        db.query(Alert)
        .filter(
            Alert.node_id == node_public_id,
            Alert.resolved_at == None,
            Alert.created_at <= cutoff,
        )
        .order_by(Alert.created_at.asc())
        .all()
    )
    for alert in candidates:
        if _is_technical_alert_candidate(alert):
            return alert
    return None


# JURY-FUNC: Cree une nouvelle ressource pour: create auto maintenance request.
def _create_auto_maintenance_request(
    db,
    *,
    node: Node,
    last_seen: datetime | None,
    reason: str,
    source_alert_id: int | None = None,
) -> ServiceRequest | None:
    if not node.zone_id:
        return None

    if _has_maintenance_request_for_source_alert(
        db,
        zone_id=node.zone_id,
        source_alert_id=source_alert_id,
    ):
        # Same incident already generated one request; do not spam.
        return None

    if _has_open_maintenance_request_for_zone(db, node.zone_id):
        return None

    zone = db.query(Zone).filter(Zone.id == node.zone_id).first()
    if not zone:
        return None

    farm = db.query(Farm).filter(Farm.id == zone.farm_id).first()
    if not farm or not farm.user_id:
        return None

    now = datetime.utcnow()
    node_label = (node.name or "").strip() or node.node_id
    zone_label = (zone.name or "").strip() or f"Zone {zone.id}"

    if reason == "technical_alert_persistent":
        description = (
            f"Systeme: anomalie technique persistante detectee sur le noeud "
            f"{node_label} depuis plus de {OFFLINE_TIMEOUT_MINUTES} minutes."
        )
        admin_note = "Demande creee automatiquement (anomalie technique persistante)."
    else:
        description = (
            f"Systeme: noeud {node_label} hors ligne depuis plus de "
            f"{OFFLINE_TIMEOUT_MINUTES} minutes."
        )
        admin_note = "Demande creee automatiquement (offline node)."

    payload_json = {
        "auto_generated": True,
        "auto_source": "node_health_monitor",
        "auto_reason": reason,
        "offline_timeout_minutes": OFFLINE_TIMEOUT_MINUTES,
        "detected_at": now.isoformat(),
        "selected_zone_name": zone_label,
        "source_alert_id": source_alert_id,
        "node_snapshot": {
            "node_db_id": node.id,
            "node_public_id": node.node_id,
            "node_name": node.name,
            "node_status": node.status,
            "last_seen_at": last_seen.isoformat() if last_seen else None,
            "zone_name": zone_label,
        },
    }

    req = ServiceRequest(
        type="maintenance_node",
        status="pending",
        farmer_id=farm.user_id,
        farm_id=farm.id,
        zone_id=zone.id,
        node_id=node.id,
        title=f"Demande maintenance auto - {zone_label}",
        description=description,
        priority="high",
        payload_json=payload_json,
        admin_note=admin_note,
    )
    db.add(req)
    db.flush()

    db.add(
        AuditLog(
            timestamp=now,
            actor_id=None,
            actor_role="system",
            action="auto_create_maintenance_request",
            entity_type="request",
            entity_id=req.id,
            before_json=None,
            after_json={
                "id": req.id,
                "type": req.type,
                "status": req.status,
                "zone_id": req.zone_id,
                "node_id": req.node_id,
                "title": req.title,
            },
            note=(
                f"Auto maintenance request for node {node.node_id} "
                f"(zone {zone_label}) after offline timeout."
            ),
        )
    )

    logger.warning(
        "Auto maintenance request created (request_id=%s, node=%s, zone=%s)",
        req.id,
        node.node_id,
        zone_label,
    )
    return req


# JURY-FUNC: Valide les preconditions/regles pour: check nodes once.
def _check_nodes_once():
    db = SessionLocal()
    try:
        now = datetime.utcnow()
        offline_cutoff = now - timedelta(minutes=OFFLINE_TIMEOUT_MINUTES)
        latest_map = _latest_measurement_map(db)
        nodes = db.query(Node).all()

        for node in nodes:
            latest_ts, latest_measurement_id = latest_map.get(node.node_id, (None, None))
            is_offline = latest_ts is None or latest_ts < offline_cutoff

            if is_offline:
                if node.status != "error":
                    node.status = "error"

                # Create a single unresolved offline alert per node
                active_offline_alert = _get_active_offline_alert(db, node.node_id)
                if latest_measurement_id and not active_offline_alert:
                    active_offline_alert = Alert(
                        zone_id=node.zone_id,
                        node_id=node.node_id,
                        measurement_id=latest_measurement_id,
                        parameter=OFFLINE_PARAMETER,
                        issue=OFFLINE_ISSUE,
                        action=OFFLINE_ACTION,
                        criticality="high",
                    )
                    db.add(active_offline_alert)
                    db.flush()
                if latest_measurement_id:
                    _create_auto_maintenance_request(
                        db,
                        node=node,
                        last_seen=latest_ts,
                        reason="node_offline_timeout",
                        source_alert_id=active_offline_alert.id if active_offline_alert else None,
                    )
            else:
                if node.status == "error":
                    node.status = "active"
                _resolve_offline_alerts(db, node.node_id)

                persistent_technical_alert = _find_persistent_technical_alert(
                    db,
                    node_public_id=node.node_id,
                    cutoff=offline_cutoff,
                )
                if persistent_technical_alert:
                    _create_auto_maintenance_request(
                        db,
                        node=node,
                        last_seen=latest_ts,
                        reason="technical_alert_persistent",
                        source_alert_id=persistent_technical_alert.id,
                    )

        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Node health monitor cycle failed")
    finally:
        db.close()


# JURY-FUNC: Orchestre la logique metier pour: monitor loop.
def _monitor_loop():
    logger.info(
        "Node health monitor started (timeout=%s min, interval=%ss)",
        OFFLINE_TIMEOUT_MINUTES,
        CHECK_INTERVAL_SECONDS,
    )
    while not _stop_event.is_set():
        _check_nodes_once()
        _stop_event.wait(CHECK_INTERVAL_SECONDS)
    logger.info("Node health monitor stopped")


# JURY-FUNC: Controle le cycle d execution pour: start node health monitor.
def start_node_health_monitor():
    global _monitor_thread
    if _monitor_thread and _monitor_thread.is_alive():
        return _monitor_thread

    _stop_event.clear()
    _monitor_thread = threading.Thread(target=_monitor_loop, name="node-health-monitor", daemon=True)
    _monitor_thread.start()
    return _monitor_thread


# JURY-FUNC: Controle le cycle d execution pour: stop node health monitor.
def stop_node_health_monitor():
    _stop_event.set()



