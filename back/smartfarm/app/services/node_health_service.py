from __future__ import annotations

import logging
import threading
import time
from datetime import datetime, timedelta

from sqlalchemy import func

from app.database import SessionLocal
from app.models import Alert, Measurement, Node

logger = logging.getLogger(__name__)

OFFLINE_TIMEOUT_MINUTES = 3
CHECK_INTERVAL_SECONDS = 30
OFFLINE_PARAMETER = "sensor_status"
OFFLINE_ISSUE = "Sensor offline"
OFFLINE_ACTION = "Verifier alimentation, reseau MQTT et redemarrer le capteur."

_monitor_thread: threading.Thread | None = None
_stop_event = threading.Event()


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
                if latest_measurement_id and not _has_active_offline_alert(db, node.node_id):
                    db.add(
                        Alert(
                            zone_id=node.zone_id,
                            node_id=node.node_id,
                            measurement_id=latest_measurement_id,
                            parameter=OFFLINE_PARAMETER,
                            issue=OFFLINE_ISSUE,
                            action=OFFLINE_ACTION,
                            criticality="high",
                        )
                    )
            else:
                if node.status == "error":
                    node.status = "active"
                _resolve_offline_alerts(db, node.node_id)

        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Node health monitor cycle failed")
    finally:
        db.close()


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


def start_node_health_monitor():
    global _monitor_thread
    if _monitor_thread and _monitor_thread.is_alive():
        return _monitor_thread

    _stop_event.clear()
    _monitor_thread = threading.Thread(target=_monitor_loop, name="node-health-monitor", daemon=True)
    _monitor_thread.start()
    return _monitor_thread


def stop_node_health_monitor():
    _stop_event.set()

