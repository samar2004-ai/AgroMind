from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user

router = APIRouter(tags=["Zones"])


def _get_zone_or_404(db: Session, zone_id: int) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    return zone


def _ensure_farm_access(current_user: models.User, farm: models.Farm):
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


def _ensure_zone_access(db: Session, current_user: models.User, zone: models.Zone):
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    _ensure_farm_access(current_user, farm)


@router.get("/farm/{farm_id}")
def get_farm_zones(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    _ensure_farm_access(current_user, farm)

    zones = db.query(models.Zone).filter(models.Zone.farm_id == farm_id).all()
    return zones


@router.get("/user/{user_id}")
def get_user_zones(
    user_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    if user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    farm_ids = [farm.id for farm in farms]

    if not farm_ids:
        return []

    zones = db.query(models.Zone).filter(models.Zone.farm_id.in_(farm_ids)).all()
    return zones


@router.get("/{zone_id}")
def get_zone(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)
    return zone


@router.post("")
def create_zone(
    zone_data: schemas.ZoneCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = db.query(models.Farm).filter(models.Farm.id == zone_data.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    _ensure_farm_access(current_user, farm)

    try:
        new_zone = models.Zone(
            farm_id=zone_data.farm_id,
            name=zone_data.name,
            culture_type=zone_data.culture_type,
            surface=zone_data.surface,
            gps_lat=zone_data.gps_lat,
            gps_lng=zone_data.gps_lng,
        )
        db.add(new_zone)
        db.commit()
        db.refresh(new_zone)
        return {"status": "success", "zone": new_zone}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating zone: {str(e)}")


@router.put("/{zone_id}")
def update_zone(
    zone_id: int,
    zone_data: schemas.ZoneCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)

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


@router.delete("/{zone_id}")
def delete_zone(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)

    try:
        db.delete(zone)
        db.commit()
        return {"status": "success", "message": "Zone deleted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting zone: {str(e)}")
