"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers
odes.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import os

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import and_, func
from datetime import datetime, timedelta, timezone

from app import database, models, schemas
from app.security import get_current_user
from app.routers.requests import maybe_auto_mark_extension_installed_on_node_create
from app.services.sensor_health_service import build_sensor_health, has_sensor_issue

router = APIRouter(tags=["Nodes"])
# Node is considered offline if no measurement received in this window.
# Kept configurable for demos via env var, default is realtime-friendly (5 min).
OFFLINE_TIMEOUT_MINUTES = int(os.getenv("NODE_ONLINE_TIMEOUT_MINUTES", "5"))


def _latest_measurements_by_node(db: Session, node_ids: list[str]) -> dict[str, models.Measurement]:
    if not node_ids:
        return {}

    latest_ts_subquery = (
        db.query(
            models.Measurement.node_id.label("node_id"),
            func.max(models.Measurement.timestamp).label("latest_ts"),
        )
        .filter(models.Measurement.node_id.in_(node_ids))
        .group_by(models.Measurement.node_id)
        .subquery()
    )

    measurements = (
        db.query(models.Measurement)
        .join(
            latest_ts_subquery,
            and_(
                models.Measurement.node_id == latest_ts_subquery.c.node_id,
                models.Measurement.timestamp == latest_ts_subquery.c.latest_ts,
            ),
        )
        .all()
    )

    latest_by_node: dict[str, models.Measurement] = {}
    for measurement in measurements:
        current = latest_by_node.get(measurement.node_id)
        if current is None or (measurement.timestamp, measurement.id) > (current.timestamp, current.id):
            latest_by_node[measurement.node_id] = measurement
    return latest_by_node


# JURY-FUNC: Valide les preconditions/regles pour: ensure admin.
def _ensure_admin(current_user: models.User):
    if (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces administrateur requis.")


# JURY-FUNC: Recupere les donnees pour: get node or 404.
def _get_node_or_404(db: Session, node_id: str) -> models.Node:
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Noeud introuvable.")
    return node


# JURY-FUNC: Recupere les donnees pour: get zone or 404.
def _get_zone_or_404(db: Session, zone_id: int) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone introuvable.")
    return zone


# JURY-FUNC: Valide les preconditions/regles pour: ensure zone access.
def _ensure_zone_access(db: Session, current_user: models.User, zone: models.Zone):
    if (current_user.role or "").lower() == "admin":
        return
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")


@router.get("")
# JURY-FUNC: Recupere les donnees pour: get all nodes.
def get_all_nodes(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = (
        db.query(
            models.Node,
            models.Zone.name.label("zone_name"),
            models.Zone.farm_id.label("farm_id"),
            models.Farm.farm_name.label("farm_name"),
            models.User.id.label("farmer_id"),
            models.User.first_name.label("farmer_first_name"),
            models.User.last_name.label("farmer_last_name"),
            models.User.email.label("farmer_email"),
            models.User.phone.label("farmer_phone"),
        )
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
        .join(models.User, models.Farm.user_id == models.User.id)
    )
    if (current_user.role or "").lower() != "admin":
        query = query.filter(models.Farm.user_id == current_user.id)
    rows = query.all()

    payload = []
    for row in rows:
        node = row[0]
        zone_name = row[1]
        farm_id = row[2]
        farm_name = row[3]
        farmer_id = row[4]
        farmer_first_name = row[5]
        farmer_last_name = row[6]
        farmer_email = row[7]
        farmer_phone = row[8]
        farmer_name = f"{(farmer_first_name or '').strip()} {(farmer_last_name or '').strip()}".strip()
        if not farmer_name:
            farmer_name = farmer_email or (f"Farmer #{farmer_id}" if farmer_id else None)

        payload.append(
            schemas.NodeResponse(
                id=node.id,
                zone_id=node.zone_id,
                zone_name=zone_name,
                farm_id=farm_id,
                farm_name=farm_name,
                farmer_id=farmer_id,
                farmer_name=farmer_name,
                farmer_email=farmer_email,
                farmer_phone=farmer_phone,
                node_id=node.node_id,
                name=node.name,
                status=node.status,
                battery_level=node.battery_level,
            )
        )
    return payload


@router.get("/health-summary", response_model=schemas.NodeHealthSummaryResponse)
# JURY-FUNC: Recupere les donnees pour: get node health summary.
def get_node_health_summary(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    is_admin = (current_user.role or "").lower() == "admin"

    nodes_query = (
        db.query(
            models.Node,
            models.Zone.farm_id.label("farm_id"),
            models.Zone.name.label("zone_name"),
            models.Farm.farm_name.label("farm_name"),
            models.User.id.label("farmer_id"),
            models.User.first_name.label("farmer_first_name"),
            models.User.last_name.label("farmer_last_name"),
            models.User.email.label("farmer_email"),
        )
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
        .join(models.User, models.Farm.user_id == models.User.id)
    )
    if not is_admin:
        nodes_query = nodes_query.filter(models.Farm.user_id == current_user.id)

    node_rows = nodes_query.all()
    nodes = [row[0] for row in node_rows]
    node_meta_map = {}
    for row in node_rows:
        node = row[0]
        farm_id = row[1]
        zone_name = row[2]
        farm_name = row[3]
        farmer_id = row[4]
        farmer_first_name = row[5]
        farmer_last_name = row[6]
        farmer_email = row[7]

        farmer_name = f"{(farmer_first_name or '').strip()} {(farmer_last_name or '').strip()}".strip()
        if not farmer_name:
            farmer_name = farmer_email or (f"Farmer #{farmer_id}" if farmer_id else None)

        node_meta_map[node.node_id] = {
            "farm_id": farm_id,
            "zone_name": zone_name,
            "farm_name": farm_name,
            "farmer_id": farmer_id,
            "farmer_name": farmer_name,
        }

    node_ids = [n.node_id for n in nodes]
    latest_measurements = _latest_measurements_by_node(db, node_ids)
    latest_map = {node_id: measurement.timestamp for node_id, measurement in latest_measurements.items()}

    cutoff = datetime.utcnow() - timedelta(minutes=OFFLINE_TIMEOUT_MINUTES)
    items = []
    online = 0
    offline = 0
    active = 0
    error = 0
    technical_issues = 0

    for n in nodes:
        meta = node_meta_map.get(n.node_id, {})
        farm_id = meta.get("farm_id")
        latest_measurement = latest_measurements.get(n.node_id)
        last_seen = latest_map.get(n.node_id)
        is_online = bool(last_seen and last_seen >= cutoff)
        sensor_health = build_sensor_health(latest_measurement, is_online=is_online)
        has_sensor_problem = has_sensor_issue(sensor_health)
        if is_online:
            online += 1
        else:
            offline += 1
        status_value = (n.status or "").lower()
        if status_value == "active":
            active += 1
        if status_value == "error":
            error += 1
        if (not is_online) or status_value in {"error", "inactive"} or has_sensor_problem:
            technical_issues += 1

        items.append(
            schemas.NodeHealthItem(
                node_db_id=n.id,
                node_id=n.node_id,
                zone_id=n.zone_id,
                zone_name=meta.get("zone_name"),
                farm_id=farm_id,
                farm_name=meta.get("farm_name"),
                farmer_id=meta.get("farmer_id"),
                farmer_name=meta.get("farmer_name"),
                name=n.name,
                status=n.status,
                last_seen=last_seen,
                is_online=is_online,
                sensor_health=sensor_health,
            )
        )

    if is_admin:
        total_farms = db.query(models.Farm).count()
        total_zones = (
            db.query(models.Zone)
            .filter(models.Zone.is_active == True)  # noqa: E712
            .count()
        )
    else:
        total_farms = db.query(models.Farm).filter(models.Farm.user_id == current_user.id).count()
        total_zones = (
            db.query(models.Zone)
            .join(models.Farm, models.Zone.farm_id == models.Farm.id)
            .filter(
                models.Farm.user_id == current_user.id,
                models.Zone.is_active == True,  # noqa: E712
            )
            .count()
        )

    return schemas.NodeHealthSummaryResponse(
        total_farms=total_farms,
        total_zones=total_zones,
        total_nodes=len(nodes),
        online_nodes=online,
        offline_nodes=offline,
        active_nodes=active,
        error_nodes=error,
        technical_issues=technical_issues,
        items=items,
    )


# JURY-FUNC: Orchestre la logique metier pour: iso.
def _iso(value):
    if not value:
        return None
    if value.tzinfo is None:
        return value.isoformat(timespec="seconds") + "Z"
    return value.astimezone(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds") + "Z"


@router.get("/admin/overview")
# JURY-FUNC: Recupere les donnees pour: get admin overview.
def get_admin_overview(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_admin(current_user)

    total_farmers = (
        db.query(func.count(models.User.id))
        .filter(
            func.lower(func.coalesce(models.User.role, "")) == "farmer",
            func.lower(func.coalesce(models.User.account_status, "active")) == "active",
            models.User.installation_completed_at.isnot(None),
        )
        .scalar()
        or 0
    )
    total_zones = (
        db.query(func.count(models.Zone.id))
        .filter(models.Zone.is_active == True)  # noqa: E712
        .scalar()
        or 0
    )
    pending_requests = (
        db.query(func.count(models.ServiceRequest.id))
        .filter(models.ServiceRequest.status == "pending")
        .scalar()
        or 0
    )

    farm_rows = (
        db.query(models.Farm, models.User)
        .join(models.User, models.Farm.user_id == models.User.id)
        .filter(
            func.lower(func.coalesce(models.User.role, "")) == "farmer",
            func.lower(func.coalesce(models.User.account_status, "active")) == "active",
            models.User.installation_completed_at.isnot(None),
        )
        .all()
    )
    farms_map = {}
    for farm, farmer in farm_rows:
        farmer_name = f"{(farmer.first_name or '').strip()} {(farmer.last_name or '').strip()}".strip()
        if not farmer_name:
            farmer_name = farmer.email or f"Farmer #{farmer.id}"

        farms_map[farm.id] = {
            "farm_id": farm.id,
            "farm_name": farm.farm_name or f"Farm #{farm.id}",
            "farmer_id": farmer.id,
            "farmer_name": farmer_name,
            "gps_lat": farm.gps_lat,
            "gps_lng": farm.gps_lng,
            "location": farm.location,
            "nodes_total": 0,
            "nodes_online": 0,
            "nodes_offline": 0,
            "installed_active_nodes": 0,
            "has_measurements_any": False,
            "technical_issues": 0,
            "critical_alerts": 0,
            "medium_alerts": 0,
            "status": "no_data",
            "status_color": "#9CA3AF",
        }

    zone_coord_rows = (
        db.query(
            models.Zone.farm_id,
            func.avg(models.Zone.gps_lat).label("avg_lat"),
            func.avg(models.Zone.gps_lng).label("avg_lng"),
        )
        .filter(
            models.Zone.is_active == True,  # noqa: E712
            models.Zone.gps_lat != None,  # noqa: E711
            models.Zone.gps_lng != None,  # noqa: E711
        )
        .group_by(models.Zone.farm_id)
        .all()
    )
    zone_coords_by_farm = {
        farm_id: (float(avg_lat), float(avg_lng))
        for farm_id, avg_lat, avg_lng in zone_coord_rows
        if avg_lat is not None and avg_lng is not None
    }
    for farm_id, farm_entry in farms_map.items():
        if farm_entry["gps_lat"] is None or farm_entry["gps_lng"] is None:
            fallback = zone_coords_by_farm.get(farm_id)
            if fallback:
                farm_entry["gps_lat"], farm_entry["gps_lng"] = fallback

    eligible_farm_ids = list(farms_map.keys())
    node_rows = (
        db.query(
            models.Node.node_id,
            models.Node.status,
            models.Zone.farm_id,
        )
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .filter(models.Zone.farm_id.in_(eligible_farm_ids))
        .all()
    ) if eligible_farm_ids else []
    node_ids = [row[0] for row in node_rows]

    latest_measurements = _latest_measurements_by_node(db, node_ids)
    latest_map = {node_id: measurement.timestamp for node_id, measurement in latest_measurements.items()}

    cutoff = datetime.utcnow() - timedelta(minutes=OFFLINE_TIMEOUT_MINUTES)
    online_nodes = 0
    offline_nodes = 0
    technical_issues = 0
    healthy_nodes = 0

    for node_id, node_status, farm_id in node_rows:
        status_value = (node_status or "").lower()
        latest_measurement = latest_measurements.get(node_id)
        last_seen = latest_map.get(node_id)
        is_online = bool(last_seen and last_seen >= cutoff)
        sensor_health = build_sensor_health(latest_measurement, is_online=is_online)
        has_sensor_problem = has_sensor_issue(sensor_health)

        if is_online:
            online_nodes += 1
        else:
            offline_nodes += 1

        has_technical_issue = (not is_online) or status_value in {"error", "inactive"} or has_sensor_problem
        if has_technical_issue:
            technical_issues += 1
        else:
            healthy_nodes += 1

        farm_entry = farms_map.get(farm_id)
        if not farm_entry:
            continue
        farm_entry["nodes_total"] += 1
        if is_online:
            farm_entry["nodes_online"] += 1
        else:
            farm_entry["nodes_offline"] += 1
        if status_value == "active":
            farm_entry["installed_active_nodes"] += 1
        if last_seen is not None:
            farm_entry["has_measurements_any"] = True
        if has_technical_issue:
            farm_entry["technical_issues"] += 1

    technical_alert_rows = (
        db.query(
            models.Zone.farm_id,
            func.count(models.Alert.id),
        )
        .join(models.Zone, models.Alert.zone_id == models.Zone.id)
        .filter(
            models.Alert.resolved_at == None,  # noqa: E711
            models.Alert.parameter == "sensor_status",
        )
        .group_by(models.Zone.farm_id)
        .all()
    )

    total_technical_alerts = 0
    for farm_id, count in technical_alert_rows:
        farm_entry = farms_map.get(farm_id)
        safe_count = int(count or 0)
        total_technical_alerts += safe_count
        if farm_entry:
            farm_entry["critical_alerts"] += safe_count

    farms_list = []
    visible_online_nodes = 0
    visible_offline_nodes = 0
    visible_technical_issues = 0
    visible_healthy_nodes = 0
    visible_total_nodes = 0
    for farm_entry in farms_map.values():
        # Keep dashboard/map dynamic but reliable:
        # - hide farms with no node at all
        # - hide farms that never sent any measurement yet
        # - keep farms visible even if all nodes are currently offline/error
        if farm_entry["nodes_total"] <= 0 or not farm_entry["has_measurements_any"]:
            continue
        if farm_entry["nodes_total"] == 0:
            farm_entry["status"] = "no_data"
            farm_entry["status_color"] = "#9CA3AF"
        elif farm_entry["nodes_offline"] > 0 or farm_entry["critical_alerts"] > 0 or farm_entry["technical_issues"] > 0:
            farm_entry["status"] = "critical"
            farm_entry["status_color"] = "#F87171"
        else:
            farm_entry["status"] = "normal"
            farm_entry["status_color"] = "#4ADE80"
        farms_list.append(farm_entry)
        visible_total_nodes += int(farm_entry["nodes_total"] or 0)
        visible_online_nodes += int(farm_entry["nodes_online"] or 0)
        visible_offline_nodes += int(farm_entry["nodes_offline"] or 0)
        visible_technical_issues += int(farm_entry["technical_issues"] or 0)
        visible_healthy_nodes += max(
            int(farm_entry["nodes_total"] or 0) - int(farm_entry["technical_issues"] or 0),
            0,
        )

    total_nodes = visible_total_nodes
    online_nodes = visible_online_nodes
    offline_nodes = visible_offline_nodes
    technical_issues = visible_technical_issues
    healthy_nodes = visible_healthy_nodes
    system_health_score = int(round((healthy_nodes / total_nodes) * 100)) if total_nodes > 0 else 100
    if system_health_score >= 80:
        system_health_label = "Bon"
    elif system_health_score >= 50:
        system_health_label = "Moyen"
    else:
        system_health_label = "Critique"

    notifications = []
    alert_notifications = (
        db.query(models.Alert, models.Zone, models.Farm)
        .join(models.Zone, models.Alert.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
        .filter(
            models.Alert.resolved_at == None,  # noqa: E711
            models.Alert.parameter == "sensor_status",
        )
        .order_by(models.Alert.created_at.desc())
        .limit(6)
        .all()
    )
    for alert, zone, farm in alert_notifications:
        notifications.append(
            {
                "type": "technical_alert",
                "level": "critical",
                "title": "Alerte technique",
                "message": f"{farm.farm_name or f'Farm #{farm.id}'} - {zone.name or f'Zone {zone.id}'}: {alert.issue}",
                "created_at": _iso(alert.created_at),
            }
        )

    request_notifications = (
        db.query(models.ServiceRequest, models.User, models.Farm)
        .join(models.User, models.ServiceRequest.farmer_id == models.User.id)
        .outerjoin(models.Farm, models.ServiceRequest.farm_id == models.Farm.id)
        .filter(models.ServiceRequest.status == "pending")
        .order_by(models.ServiceRequest.created_at.desc())
        .limit(6)
        .all()
    )
    for req, farmer, farm in request_notifications:
        farmer_name = f"{(farmer.first_name or '').strip()} {(farmer.last_name or '').strip()}".strip()
        if not farmer_name:
            farmer_name = farmer.email or f"Farmer #{farmer.id}"
        notifications.append(
            {
                "type": "pending_request",
                "level": "info",
                "title": "Nouvelle demande en attente",
                "message": f"{req.title} - {farmer_name}",
                "created_at": _iso(req.created_at),
                "farm_name": farm.farm_name if farm else None,
            }
        )

    notifications.sort(key=lambda item: item.get("created_at") or "", reverse=True)

    return {
        "kpis": {
            "total_farmers": int(total_farmers),
            "total_farms": len(farms_list),
            "total_zones": int(total_zones),
            "total_installed_nodes": int(total_nodes),
            "active_nodes": int(online_nodes),
            "nodes_online": int(online_nodes),
            "nodes_offline": int(offline_nodes),
            "technical_issues": int(technical_issues),
            "technical_alerts": int(total_technical_alerts),
            "pending_requests": int(pending_requests),
            "system_health_score": int(system_health_score),
            "system_health_label": system_health_label,
        },
        "farms_map": farms_list,
        "recent_notifications": notifications[:10],
    }


@router.get("/zone/{zone_id}")
# JURY-FUNC: Recupere les donnees pour: get zone nodes.
def get_zone_nodes(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)

    nodes = db.query(models.Node).filter(models.Node.zone_id == zone_id).all()
    return [schemas.NodeResponse.from_orm(node) for node in nodes]


@router.get("/{node_id}")
# JURY-FUNC: Recupere les donnees pour: get node.
def get_node(
    node_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    node = _get_node_or_404(db, node_id)
    zone = _get_zone_or_404(db, node.zone_id)
    _ensure_zone_access(db, current_user, zone)
    return schemas.NodeResponse.from_orm(node)


@router.post("")
# JURY-FUNC: Cree une nouvelle ressource pour: create node.
def create_node(
    node_data: schemas.NodeCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, node_data.zone_id)
    _ensure_zone_access(db, current_user, zone)

    existing = db.query(models.Node).filter(models.Node.node_id == node_data.node_id).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Un noeud avec l ID {node_data.node_id} existe deja.")

    try:
        new_node = models.Node(
            zone_id=node_data.zone_id,
            node_id=node_data.node_id,
            name=node_data.name or node_data.node_id,
            status="active",
        )
        db.add(new_node)
        db.flush()
        maybe_auto_mark_extension_installed_on_node_create(
            db,
            node=new_node,
            actor=current_user,
        )
        db.commit()
        db.refresh(new_node)
        return {"status": "success", "node": schemas.NodeResponse.from_orm(new_node)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la creation du noeud: {str(e)}")


@router.put("/{node_id}")
# JURY-FUNC: Met a jour les donnees pour: update node.
def update_node(
    node_id: str,
    node_data: schemas.NodeCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    node = _get_node_or_404(db, node_id)
    zone = _get_zone_or_404(db, node.zone_id)
    _ensure_zone_access(db, current_user, zone)

    try:
        if node_data.name:
            node.name = node_data.name
        db.commit()
        db.refresh(node)
        return {"status": "success", "node": schemas.NodeResponse.from_orm(node)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise a jour du noeud: {str(e)}")


@router.patch("/{node_id}/status")
# JURY-FUNC: Met a jour les donnees pour: update node status.
def update_node_status(
    node_id: str,
    status: str,
    battery_level: int = None,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    node = _get_node_or_404(db, node_id)
    zone = _get_zone_or_404(db, node.zone_id)
    _ensure_zone_access(db, current_user, zone)

    try:
        if status in ["active", "inactive", "sleeping", "error"]:
            node.status = status
        if battery_level is not None:
            node.battery_level = battery_level
        db.commit()
        db.refresh(node)
        return {"status": "success", "node": schemas.NodeResponse.from_orm(node)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise a jour du statut du noeud: {str(e)}")


@router.delete("/{node_id}")
# JURY-FUNC: Supprime ou nettoie les donnees pour: delete node.
def delete_node(
    node_id: str,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    node = _get_node_or_404(db, node_id)
    zone = _get_zone_or_404(db, node.zone_id)
    _ensure_zone_access(db, current_user, zone)

    try:
        db.delete(node)
        db.commit()
        return {"status": "success", "message": f"Noeud {node_id} supprime"}
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Suppression impossible: ce noeud contient un historique de mesures. Desactivez-le au lieu de le supprimer.",
        )
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la suppression du noeud: {str(e)}")



