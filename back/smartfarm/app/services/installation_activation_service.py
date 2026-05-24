"""Automatic account activation after technical installation confirmation."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy.orm import Session

from app import models


INSTALLATION_WAITING_STATUS = "approved_waiting_installation"
ACTIVE_STATUS = "active"
AUTO_ACTIVATION_MARKER = "Installation confirmee automatiquement"


# JURY-FUNC: Orchestre la logique metier pour: append admin note.
def _append_admin_note(existing_note: str | None, addition: str) -> str:
    note = str(existing_note or "").strip()
    if AUTO_ACTIVATION_MARKER in note:
        return note
    return f"{note} | {addition}" if note else addition


# JURY-FUNC: Valide les preconditions/regles pour: farm telemetry ready.
def _farm_has_nodes_and_telemetry_for_all_zones(db: Session, farm_id: int) -> bool:
    zones = (
        db.query(models.Zone)
        .filter(
            models.Zone.farm_id == farm_id,
            models.Zone.is_active == True,  # noqa: E712
        )
        .all()
    )
    if not zones:
        return False

    for zone in zones:
        node_ids = [
            node.node_id
            for node in db.query(models.Node).filter(models.Node.zone_id == zone.id).all()
            if str(node.node_id or "").strip()
        ]
        if not node_ids:
            return False

        has_telemetry = (
            db.query(models.Measurement.id)
            .filter(
                models.Measurement.zone_id == zone.id,
                models.Measurement.node_id.in_(node_ids),
            )
            .first()
            is not None
        )
        if not has_telemetry:
            return False

    return True


# JURY-FUNC: Orchestre la logique metier pour: auto activate registration from telemetry.
def maybe_auto_activate_registration_on_telemetry(
    db: Session,
    *,
    zone_id: int,
    node_public_id: str | None = None,
) -> models.RegistrationRequest | None:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        return None

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        return None

    user = db.query(models.User).filter(models.User.id == farm.user_id).first()
    if not user:
        return None

    if str(user.account_status or "").lower() != INSTALLATION_WAITING_STATUS:
        return None

    registration = (
        db.query(models.RegistrationRequest)
        .filter(
            models.RegistrationRequest.created_user_id == user.id,
            models.RegistrationRequest.status == INSTALLATION_WAITING_STATUS,
        )
        .order_by(models.RegistrationRequest.id.desc())
        .first()
    )
    if not registration:
        return None

    if not _farm_has_nodes_and_telemetry_for_all_zones(db, farm.id):
        return None

    now = datetime.utcnow()
    node_part = f" via node {node_public_id}" if node_public_id else ""
    note = (
        f"{AUTO_ACTIVATION_MARKER}: donnees capteurs recues sur toutes les zones"
        f"{node_part}."
    )

    user.account_status = ACTIVE_STATUS
    user.installation_completed_at = now
    registration.status = ACTIVE_STATUS
    registration.installation_completed_at = now
    registration.reviewed_at = now
    registration.admin_note = _append_admin_note(registration.admin_note, note)
    return registration
