from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from datetime import datetime, timedelta

from app import database, models, schemas
from app.security import get_current_user
from app.routers.requests import maybe_auto_mark_extension_installed_on_node_create

router = APIRouter(tags=["Nodes"])
OFFLINE_TIMEOUT_MINUTES = 3


def _get_node_or_404(db: Session, node_id: str) -> models.Node:
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
    return node


def _get_zone_or_404(db: Session, zone_id: int) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone


def _ensure_zone_access(db: Session, current_user: models.User, zone: models.Zone):
    if (current_user.role or "").lower() == "admin":
        return
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


@router.get("")
def get_all_nodes(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    nodes = (
        db.query(models.Node)
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
        .filter(models.Farm.user_id == current_user.id)
        .all()
    )

    return [schemas.NodeResponse.from_orm(node) for node in nodes]


@router.get("/health-summary", response_model=schemas.NodeHealthSummaryResponse)
def get_node_health_summary(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    is_admin = (current_user.role or "").lower() == "admin"

    nodes_query = (
        db.query(models.Node, models.Zone.farm_id.label("farm_id"))
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
    )
    if not is_admin:
        nodes_query = nodes_query.filter(models.Farm.user_id == current_user.id)

    node_rows = nodes_query.all()
    nodes = [row[0] for row in node_rows]
    node_farm_map = {row[0].node_id: row[1] for row in node_rows}

    node_ids = [n.node_id for n in nodes]
    latest_map = {}
    if node_ids:
        rows = (
            db.query(
                models.Measurement.node_id,
                func.max(models.Measurement.timestamp).label("latest_ts"),
            )
            .filter(models.Measurement.node_id.in_(node_ids))
            .group_by(models.Measurement.node_id)
            .all()
        )
        latest_map = {node_id: latest_ts for node_id, latest_ts in rows}

    cutoff = datetime.utcnow() - timedelta(minutes=OFFLINE_TIMEOUT_MINUTES)
    items = []
    online = 0
    offline = 0
    active = 0
    error = 0
    technical_issues = 0

    for n in nodes:
        farm_id = node_farm_map.get(n.node_id)
        last_seen = latest_map.get(n.node_id)
        is_online = bool(last_seen and last_seen >= cutoff)
        if is_online:
            online += 1
        else:
            offline += 1
        status_value = (n.status or "").lower()
        if status_value == "active":
            active += 1
        if status_value == "error":
            error += 1
        if (not is_online) or status_value in {"error", "inactive"}:
            technical_issues += 1

        items.append(
            schemas.NodeHealthItem(
                node_db_id=n.id,
                node_id=n.node_id,
                zone_id=n.zone_id,
                farm_id=farm_id,
                name=n.name,
                status=n.status,
                last_seen=last_seen,
                is_online=is_online,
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


@router.get("/zone/{zone_id}")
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
def create_node(
    node_data: schemas.NodeCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, node_data.zone_id)
    _ensure_zone_access(db, current_user, zone)

    existing = db.query(models.Node).filter(models.Node.node_id == node_data.node_id).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Node with ID {node_data.node_id} already exists")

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
        raise HTTPException(status_code=500, detail=f"Error creating node: {str(e)}")


@router.put("/{node_id}")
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
        raise HTTPException(status_code=500, detail=f"Error updating node: {str(e)}")


@router.patch("/{node_id}/status")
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
        raise HTTPException(status_code=500, detail=f"Error updating node status: {str(e)}")


@router.delete("/{node_id}")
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
        return {"status": "success", "message": f"Node {node_id} deleted"}
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Suppression impossible: ce noeud contient un historique de mesures. Desactivez-le au lieu de le supprimer.",
        )
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting node: {str(e)}")
