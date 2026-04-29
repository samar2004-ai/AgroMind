from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models


def _clean(value: str | None) -> str:
    return (value or "").strip()


def require_positive_surface(value: float | None, field_label_fr: str) -> float:
    if value is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_label_fr} est obligatoire.",
        )
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_label_fr} doit etre un nombre valide.",
        )
    if parsed <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_label_fr} doit etre superieure a 0.",
        )
    return parsed


def require_zone_name(name: str | None) -> str:
    clean = _clean(name)
    if len(clean) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Le nom de la zone est obligatoire (minimum 2 caracteres).",
        )
    return clean


def require_culture_type(culture_type: str | None) -> str:
    clean = _clean(culture_type)
    if not clean:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Le type de culture est obligatoire.",
        )
    return clean


def ensure_soil_override_justification(soil_override: str | None, reason: str | None):
    if _clean(soil_override) and len(_clean(reason)) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Une justification (minimum 10 caracteres) est obligatoire pour un type de sol specifique de zone.",
        )


def get_active_zones_query(db: Session, farm_id: int):
    return db.query(models.Zone).filter(
        models.Zone.farm_id == farm_id,
        models.Zone.is_active == True,  # noqa: E712
    )


def get_used_surface(db: Session, farm_id: int, exclude_zone_id: int | None = None) -> float:
    q = db.query(func.coalesce(func.sum(models.Zone.surface), 0.0)).filter(
        models.Zone.farm_id == farm_id,
        models.Zone.is_active == True,  # noqa: E712
    )
    if exclude_zone_id is not None:
        q = q.filter(models.Zone.id != exclude_zone_id)
    return float(q.scalar() or 0.0)


def ensure_zone_name_unique(
    db: Session,
    farm_id: int,
    zone_name: str,
    exclude_zone_id: Optional[int] = None,
):
    normalized = zone_name.strip().lower()
    q = db.query(models.Zone).filter(
        models.Zone.farm_id == farm_id,
        models.Zone.is_active == True,  # noqa: E712
        func.lower(func.trim(models.Zone.name)) == normalized,
    )
    if exclude_zone_id is not None:
        q = q.filter(models.Zone.id != exclude_zone_id)
    duplicate = q.first()
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"La zone '{zone_name}' existe deja dans cette ferme.",
        )


def ensure_culture_duplicate_rule(
    db: Session,
    farm_id: int,
    culture_type: str,
    justification: str | None,
    exclude_zone_id: Optional[int] = None,
):
    q = db.query(models.Zone).filter(
        models.Zone.farm_id == farm_id,
        models.Zone.is_active == True,  # noqa: E712
        func.lower(func.trim(models.Zone.culture_type)) == culture_type.strip().lower(),
    )
    if exclude_zone_id is not None:
        q = q.filter(models.Zone.id != exclude_zone_id)
    existing = q.first()
    if existing and len(_clean(justification)) < 10:
        zone_name = existing.name or f"Zone {existing.id}"
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Une zone {culture_type} existe deja ({zone_name}). Ajoutez une justification pour creer une deuxieme zone {culture_type}.",
        )


def ensure_farm_capacity_for_zone(
    db: Session,
    farm_id: int,
    requested_zone_surface: float,
    exclude_zone_id: Optional[int] = None,
):
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    total = require_positive_surface(farm.total_surface, "La surface totale de la ferme")
    used = get_used_surface(db, farm_id, exclude_zone_id=exclude_zone_id)
    if used + requested_zone_surface > total + 1e-9:
        remaining = max(total - used, 0.0)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Surface insuffisante. Surface restante: {remaining:.2f}m², surface demandee: {requested_zone_surface:.2f}m².",
        )


def ensure_total_surface_can_shrink(db: Session, farm_id: int, new_total_surface: float):
    used = get_used_surface(db, farm_id)
    if used > new_total_surface + 1e-9:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Surface totale insuffisante. Vos zones occupent {used:.2f}m², vous ne pouvez pas descendre sous {used:.2f}m².",
        )


def serialize_zone(zone: models.Zone) -> dict:
    return {
        "id": zone.id,
        "farm_id": zone.farm_id,
        "name": zone.name,
        "culture_type": zone.culture_type,
        "culture_justification": zone.culture_justification,
        "surface": zone.surface,
        "soil_type_override": zone.soil_type_override,
        "is_active": zone.is_active,
        "deleted_at": zone.deleted_at.isoformat() if zone.deleted_at else None,
    }


def serialize_farm(farm: models.Farm) -> dict:
    return {
        "id": farm.id,
        "farm_name": farm.farm_name,
        "location": farm.location,
        "soil_type": farm.soil_type,
        "total_surface": farm.total_surface,
    }


def create_change_log(
    db: Session,
    farm_id: int,
    user_id: int,
    action: str,
    entity_type: str,
    entity_id: int | None,
    before_json: dict | None,
    after_json: dict | None,
    reason: str | None = None,
):
    log = models.FarmChangeLog(
        farm_id=farm_id,
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before_json=before_json,
        after_json=after_json,
        reason=reason,
        created_at=datetime.utcnow(),
    )
    db.add(log)
