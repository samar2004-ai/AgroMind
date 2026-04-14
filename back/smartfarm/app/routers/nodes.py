from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app import models, schemas, database
from typing import List

router = APIRouter(tags=["Nodes"])


@router.get("/zone/{zone_id}")
def get_zone_nodes(zone_id: int, db: Session = Depends(database.get_db)):
    """Get all nodes for a specific zone"""
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    nodes = db.query(models.Node).filter(models.Node.zone_id == zone_id).all()
    return [schemas.NodeResponse.from_orm(node) for node in nodes]


@router.get("/{node_id}")
def get_node(node_id: str, db: Session = Depends(database.get_db)):
    """Get a specific node by node_id (e.g., ESP32_NODE_01)"""
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
    return schemas.NodeResponse.from_orm(node)


@router.post("")
def create_node(node_data: schemas.NodeCreate, db: Session = Depends(database.get_db)):
    """Create a new node for a zone"""
    # Verify zone exists
    zone = db.query(models.Zone).filter(models.Zone.id == node_data.zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    # Check if node_id already exists
    existing = db.query(models.Node).filter(models.Node.node_id == node_data.node_id).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Node with ID {node_data.node_id} already exists")
    
    try:
        new_node = models.Node(
            zone_id=node_data.zone_id,
            node_id=node_data.node_id,
            name=node_data.name or node_data.node_id,
            status="active"
        )
        db.add(new_node)
        db.commit()
        db.refresh(new_node)
        return {"status": "success", "node": schemas.NodeResponse.from_orm(new_node)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating node: {str(e)}")


@router.put("/{node_id}")
def update_node(node_id: str, node_data: schemas.NodeCreate, db: Session = Depends(database.get_db)):
    """Update a node"""
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
    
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
def update_node_status(node_id: str, status: str, battery_level: int = None, db: Session = Depends(database.get_db)):
    """Update node status and battery level"""
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
    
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
def delete_node(node_id: str, db: Session = Depends(database.get_db)):
    """Delete a node (cascades to measurements)"""
    node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
    
    try:
        db.delete(node)
        db.commit()
        return {"status": "success", "message": f"Node {node_id} deleted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting node: {str(e)}")
