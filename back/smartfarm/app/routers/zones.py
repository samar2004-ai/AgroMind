"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/zones.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user
from app.services.farm_rules import (
    create_change_log,
    ensure_culture_duplicate_rule,
    ensure_farm_capacity_for_zone,
    ensure_soil_override_justification,
    ensure_zone_name_unique,
    require_culture_type,
    require_positive_surface,
    require_zone_name,
    serialize_zone,
)

router = APIRouter(tags=["Zones"])
CULTURES_KEY = "global_cultures"


# JURY-FUNC: Recupere les donnees pour: get zone or 404.
def _get_zone_or_404(db: Session, zone_id: int) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id, models.Zone.is_active == True).first()  # noqa: E712
    if not zone:
        raise HTTPException(status_code=404, detail="Zone introuvable.")
    return zone


# JURY-FUNC: Valide les preconditions/regles pour: ensure farm access.
def _ensure_farm_access(current_user: models.User, farm: models.Farm):
    if (current_user.role or "").lower() == "admin":
        return
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")


# JURY-FUNC: Valide les preconditions/regles pour: ensure zone access.
def _ensure_zone_access(db: Session, current_user: models.User, zone: models.Zone):
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    _ensure_farm_access(current_user, farm)


# JURY-FUNC: Valide les preconditions/regles pour: ensure culture allowed by global settings.
def _ensure_allowed_culture(db: Session, culture_type: str) -> None:
    raw = str(culture_type or "").strip().lower().replace("-", "_").replace(" ", "_")
    while "__" in raw:
        raw = raw.replace("__", "_")
    normalized = "".join(ch for ch in raw if ch.isalnum() or ch == "_").strip("_")
    if not normalized:
        raise HTTPException(status_code=422, detail="Type de culture invalide.")

    setting = db.query(models.SystemSetting).filter(models.SystemSetting.key == CULTURES_KEY).first()
    if not setting or not str(setting.value or "").strip():
        return

    allowed = {
        str(item).strip().lower()
        for item in str(setting.value).split(",")
        if str(item).strip()
    }
    if normalized not in allowed:
        raise HTTPException(status_code=422, detail="Type de culture non autorise. Contactez l administrateur.")


@router.get("/farm/{farm_id}")
# JURY-FUNC: Recupere les donnees pour: get farm zones.
def get_farm_zones(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    _ensure_farm_access(current_user, farm)
    return db.query(models.Zone).filter(models.Zone.farm_id == farm_id, models.Zone.is_active == True).all()  # noqa: E712


@router.get("/user/{user_id}")
# JURY-FUNC: Recupere les donnees pour: get user zones.
def get_user_zones(
    user_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    if user_id != current_user.id and (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")
    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    farm_ids = [farm.id for farm in farms]
    if not farm_ids:
        return []
    return db.query(models.Zone).filter(models.Zone.farm_id.in_(farm_ids), models.Zone.is_active == True).all()  # noqa: E712


@router.get("/{zone_id}")
# JURY-FUNC: Recupere les donnees pour: get zone.
def get_zone(
    zone_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)
    return zone


@router.post("")
# JURY-FUNC: Cree une nouvelle ressource pour: create zone.
def create_zone(
    zone_data: schemas.ZoneCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = db.query(models.Farm).filter(models.Farm.id == zone_data.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    _ensure_farm_access(current_user, farm)
    try:
        zone_name = require_zone_name(zone_data.name)
        culture = require_culture_type(zone_data.culture_type)
        _ensure_allowed_culture(db, culture)
        zone_surface = require_positive_surface(zone_data.surface, "Surface de la zone")
        ensure_zone_name_unique(db, zone_data.farm_id, zone_name)
        ensure_culture_duplicate_rule(
            db,
            farm_id=zone_data.farm_id,
            culture_type=culture,
            justification=zone_data.culture_justification,
        )
        ensure_soil_override_justification(zone_data.soil_type_override, zone_data.reason)
        ensure_farm_capacity_for_zone(db, zone_data.farm_id, zone_surface)

        new_zone = models.Zone(
            farm_id=zone_data.farm_id,
            name=zone_name,
            culture_type=culture,
            culture_justification=zone_data.culture_justification,
            surface=zone_surface,
            soil_type_override=zone_data.soil_type_override,
            gps_lat=zone_data.gps_lat,
            gps_lng=zone_data.gps_lng,
            is_active=True,
            deleted_at=None,
        )
        db.add(new_zone)
        db.flush()
        create_change_log(
            db=db,
            farm_id=new_zone.farm_id,
            user_id=current_user.id,
            action="CREATE_ZONE",
            entity_type="zone",
            entity_id=new_zone.id,
            before_json=None,
            after_json=serialize_zone(new_zone),
            reason=zone_data.reason or zone_data.culture_justification,
        )
        db.commit()
        db.refresh(new_zone)
        return {"status": "success", "zone": new_zone}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la creation de la zone: {str(e)}")


@router.put("/{zone_id}")
# JURY-FUNC: Met a jour les donnees pour: update zone.
def update_zone(
    zone_id: int,
    zone_data: schemas.ZoneCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)
    before = serialize_zone(zone)

    try:
        zone_name = require_zone_name(zone_data.name)
        culture = require_culture_type(zone_data.culture_type)
        _ensure_allowed_culture(db, culture)
        zone_surface = require_positive_surface(zone_data.surface, "Surface de la zone")
        ensure_zone_name_unique(db, zone.farm_id, zone_name, exclude_zone_id=zone.id)
        ensure_culture_duplicate_rule(
            db,
            farm_id=zone.farm_id,
            culture_type=culture,
            justification=zone_data.culture_justification,
            exclude_zone_id=zone.id,
        )
        ensure_soil_override_justification(zone_data.soil_type_override, zone_data.reason)
        ensure_farm_capacity_for_zone(
            db,
            farm_id=zone.farm_id,
            requested_zone_surface=zone_surface,
            exclude_zone_id=zone.id,
        )

        zone.name = zone_name
        zone.culture_type = culture
        zone.culture_justification = zone_data.culture_justification
        zone.surface = zone_surface
        zone.soil_type_override = zone_data.soil_type_override
        zone.gps_lat = zone_data.gps_lat
        zone.gps_lng = zone_data.gps_lng

        create_change_log(
            db=db,
            farm_id=zone.farm_id,
            user_id=current_user.id,
            action="UPDATE_ZONE",
            entity_type="zone",
            entity_id=zone.id,
            before_json=before,
            after_json=serialize_zone(zone),
            reason=zone_data.reason or zone_data.culture_justification,
        )
        db.commit()
        db.refresh(zone)
        return {"status": "success", "zone": zone}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise a jour de la zone: {str(e)}")


@router.delete("/{zone_id}")
# JURY-FUNC: Supprime ou nettoie les donnees pour: delete zone.
def delete_zone(
    zone_id: int,
    reason: str | None = None,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone = _get_zone_or_404(db, zone_id)
    _ensure_zone_access(db, current_user, zone)
    before = serialize_zone(zone)
    try:
        active_node_count = (
            db.query(models.Node)
            .filter(models.Node.zone_id == zone.id, models.Node.status == "active")
            .count()
        )
        if active_node_count > 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Suppression impossible: des noeuds actifs sont encore lies a cette zone.",
            )

        zone.is_active = False
        zone.deleted_at = datetime.utcnow()

        create_change_log(
            db=db,
            farm_id=zone.farm_id,
            user_id=current_user.id,
            action="DELETE_ZONE",
            entity_type="zone",
            entity_id=zone.id,
            before_json=before,
            after_json=serialize_zone(zone),
            reason=reason or "Suppression logique de la zone",
        )
        db.commit()
        db.refresh(zone)
        return {"status": "success", "message": "Zone desactivee avec succes"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la suppression de la zone: {str(e)}")



