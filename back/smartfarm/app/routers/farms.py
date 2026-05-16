"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/farms.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, desc
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user
from app.services.farm_rules import (
    require_positive_surface,
    ensure_total_surface_can_shrink,
    get_used_surface,
    create_change_log,
    serialize_farm,
)

router = APIRouter(tags=["Farms"])


# JURY-FUNC: Recupere les donnees pour: get farm or 404.
def _get_farm_or_404(db: Session, farm_id: int) -> models.Farm:
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    return farm


# JURY-FUNC: Valide les preconditions/regles pour: ensure farm access.
def _ensure_farm_access(current_user: models.User, farm: models.Farm):
    if (current_user.role or "").lower() == "admin":
        return
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")


@router.get("/user/{user_id}")
# JURY-FUNC: Recupere les donnees pour: get user farms.
def get_user_farms(
    user_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    if user_id != current_user.id and (current_user.role or "").lower() != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")
    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    return [schemas.FarmResponse.from_orm(farm) for farm in farms]


@router.get("/{farm_id}")
# JURY-FUNC: Recupere les donnees pour: get farm.
def get_farm(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    return schemas.FarmResponse.from_orm(farm)


@router.get("/{farm_id}/capacity")
# JURY-FUNC: Recupere les donnees pour: get farm capacity.
def get_farm_capacity(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    total_surface = float(farm.total_surface or 0.0)
    used_surface = get_used_surface(db, farm_id)
    remaining_surface = total_surface - used_surface
    zones_count = (
        db.query(models.Zone)
        .filter(models.Zone.farm_id == farm_id, models.Zone.is_active == True)  # noqa: E712
        .count()
    )
    return {
        "total_surface": total_surface,
        "used_surface": round(used_surface, 2),
        "remaining_surface": round(remaining_surface, 2),
        "zones_count": zones_count,
    }


@router.post("/{farm_id}/zones/validate-change")
# JURY-FUNC: Valide les preconditions/regles pour: validate zone change.
def validate_zone_change(
    farm_id: int,
    request: schemas.ZoneValidateChangeRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)

    errors = []
    used_before = get_used_surface(db, farm_id)
    total = float(farm.total_surface or 0.0)
    remaining_before = total - used_before
    remaining_after = remaining_before
    affected = []

    action = (request.action or "").upper()
    payload = request.payload or {}

    if action == "ADD":
        surface = payload.get("surface")
        try:
            surface = require_positive_surface(surface, "Surface zone")
            remaining_after = remaining_before - surface
        except HTTPException as exc:
            errors.append(exc.detail)
    elif action == "UPDATE":
        if not request.zone_id:
            errors.append("zone_id est obligatoire pour UPDATE.")
        else:
            zone = db.query(models.Zone).filter(models.Zone.id == request.zone_id, models.Zone.is_active == True).first()  # noqa: E712
            if not zone:
                errors.append("Zone introuvable.")
            else:
                try:
                    new_surface = require_positive_surface(payload.get("surface", zone.surface), "Surface zone")
                    used_without = get_used_surface(db, farm_id, exclude_zone_id=zone.id)
                    remaining_after = total - (used_without + new_surface)
                    affected.append(zone.name or f"Zone {zone.id}")
                except HTTPException as exc:
                    errors.append(exc.detail)
    elif action == "DELETE":
        if not request.zone_id:
            errors.append("zone_id est obligatoire pour DELETE.")
        else:
            zone = db.query(models.Zone).filter(models.Zone.id == request.zone_id, models.Zone.is_active == True).first()  # noqa: E712
            if not zone:
                errors.append("Zone introuvable.")
            else:
                remaining_after = remaining_before + float(zone.surface or 0.0)
                affected.append(zone.name or f"Zone {zone.id}")
    else:
        errors.append("Action invalide. Utilisez ADD, UPDATE ou DELETE.")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "impact": {
            "remaining_before": round(remaining_before, 2),
            "remaining_after": round(remaining_after, 2),
            "affected_zones": affected,
        },
    }


@router.get("/{farm_id}/audit-logs")
# JURY-FUNC: Recupere les donnees pour: get farm audit logs.
def get_farm_audit_logs(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    logs = (
        db.query(models.FarmChangeLog)
        .filter(models.FarmChangeLog.farm_id == farm_id)
        .order_by(desc(models.FarmChangeLog.created_at))
        .all()
    )
    return [
        {
            "id": log.id,
            "farm_id": log.farm_id,
            "user_id": log.user_id,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "before_json": log.before_json,
            "after_json": log.after_json,
            "reason": log.reason,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log in logs
    ]


@router.post("")
# JURY-FUNC: Cree une nouvelle ressource pour: create farm.
def create_farm(
    farm_data: schemas.FarmCreate,
    user_id: int | None = None,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_user_id = current_user.id
    if user_id is not None and user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces refuse.")
    user = db.query(models.User).filter(models.User.id == target_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable.")
    try:
        total_surface = require_positive_surface(farm_data.total_surface, "Surface totale de la ferme")
        new_farm = models.Farm(
            user_id=target_user_id,
            farm_name=farm_data.farm_name,
            location=farm_data.location,
            soil_type=farm_data.soil_type,
            total_surface=total_surface,
        )
        db.add(new_farm)
        db.commit()
        db.refresh(new_farm)
        return {"status": "success", "farm": schemas.FarmResponse.from_orm(new_farm)}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la creation de la ferme: {str(e)}")


@router.put("/{farm_id}")
# JURY-FUNC: Met a jour les donnees pour: update farm.
def update_farm(
    farm_id: int,
    farm_data: schemas.FarmCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    before = serialize_farm(farm)
    try:
        # Localization is immutable after farm creation (business decision).
        # The client can still send location in payload, but it must stay identical.
        incoming_location = farm_data.location if farm_data.location is not None else None
        current_location = farm.location if farm.location is not None else None
        if incoming_location != current_location:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="La localisation de la ferme est verrouillee et ne peut pas etre modifiee.",
            )

        total_surface = require_positive_surface(farm_data.total_surface, "Surface totale de la ferme")
        if float(farm.total_surface or 0.0) != total_surface:
            ensure_total_surface_can_shrink(db, farm.id, total_surface)

        farm.farm_name = farm_data.farm_name
        farm.location = farm_data.location
        farm.soil_type = farm_data.soil_type
        farm.total_surface = total_surface

        after = serialize_farm(farm)
        create_change_log(
            db=db,
            farm_id=farm.id,
            user_id=current_user.id,
            action="UPDATE_FARM",
            entity_type="farm",
            entity_id=farm.id,
            before_json=before,
            after_json=after,
            reason="Mise a jour des informations de la ferme",
        )
        db.commit()
        db.refresh(farm)
        return {"status": "success", "farm": schemas.FarmResponse.from_orm(farm)}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise a jour de la ferme: {str(e)}")


@router.delete("/{farm_id}")
# JURY-FUNC: Supprime ou nettoie les donnees pour: delete farm.
def delete_farm(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    try:
        db.delete(farm)
        db.commit()
        return {"status": "success", "message": "Ferme supprimee"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la suppression de la ferme: {str(e)}")



