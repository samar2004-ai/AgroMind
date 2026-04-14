from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas, database
from typing import List

router = APIRouter(tags=["Zones"])

# ──────────────────────────────────────────────────────────
# Get zones for a farm (replaces get_user_zones)
# ──────────────────────────────────────────────────────────
@router.get("/farm/{farm_id}")
def get_farm_zones(farm_id: int, db: Session = Depends(database.get_db)):
    """Get all zones for a specific farm"""
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    
    zones = db.query(models.Zone).filter(models.Zone.farm_id == farm_id).all()
    return zones


# ──────────────────────────────────────────────────────────
# Get zones for a user (convenience - returns all their zones)
# ──────────────────────────────────────────────────────────
@router.get("/user/{user_id}")
def get_user_zones(user_id: int, db: Session = Depends(database.get_db)):
    """Get all zones for all farms owned by a user"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get farms for this user, then get all zones from those farms
    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    farm_ids = [farm.id for farm in farms]
    
    if not farm_ids:
        return []
    
    zones = db.query(models.Zone).filter(models.Zone.farm_id.in_(farm_ids)).all()
    return zones


# ──────────────────────────────────────────────────────────
# Get a specific zone
# ──────────────────────────────────────────────────────────
@router.get("/{zone_id}")
def get_zone(zone_id: int, db: Session = Depends(database.get_db)):
    """Get a specific zone with its nodes"""
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone


# ──────────────────────────────────────────────────────────
# Create a zone (updated for farm_id)
# ──────────────────────────────────────────────────────────
@router.post("")
def create_zone(zone_data: schemas.ZoneCreate, db: Session = Depends(database.get_db)):
    """Create a new zone for a farm"""
    # Verify farm exists
    farm = db.query(models.Farm).filter(models.Farm.id == zone_data.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    try:
        new_zone = models.Zone(
            farm_id=zone_data.farm_id,  # ← Now uses farm_id!
            name=zone_data.name,
            culture_type=zone_data.culture_type,
            surface=zone_data.surface,
            gps_lat=zone_data.gps_lat,
            gps_lng=zone_data.gps_lng
        )
        db.add(new_zone)
        db.commit()
        db.refresh(new_zone)
        return {"status": "success", "zone": new_zone}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating zone: {str(e)}")


# ──────────────────────────────────────────────────────────
# Update a zone
# ──────────────────────────────────────────────────────────
@router.put("/{zone_id}")
def update_zone(zone_id: int, zone_data: schemas.ZoneCreate, db: Session = Depends(database.get_db)):
    """Update a zone"""
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    try:
        zone.name = zone_data.name
        zone.culture_type = zone_data.culture_type
        zone.surface = zone_data.surface
        zone.gps_lat = zone_data.gps_lat
        zone.gps_lng = zone_data.gps_lng
        db.commit()
        db.refresh(zone)
        return {"status": "success", "zone": zone}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error updating zone: {str(e)}")


# ──────────────────────────────────────────────────────────
# Delete a zone
# ──────────────────────────────────────────────────────────
@router.delete("/{zone_id}")
def delete_zone(zone_id: int, db: Session = Depends(database.get_db)):
    """Delete a zone (cascades to nodes and measurements)"""
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    try:
        db.delete(zone)
        db.commit()
        return {"status": "success", "message": "Zone deleted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting zone: {str(e)}")