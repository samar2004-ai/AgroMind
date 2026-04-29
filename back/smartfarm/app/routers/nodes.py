from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app import database, models, schemas
from app.security import get_current_user

router = APIRouter(tags=["Nodes"])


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
