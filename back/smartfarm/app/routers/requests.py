from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user

router = APIRouter(prefix="/api/requests", tags=["Requests"])
admin_router = APIRouter(prefix="/api/admin/requests", tags=["Admin Requests"])

VALID_TYPES = {"maintenance_node", "extension_zone", "modification_zone", "reduction_zone"}
VALID_STATUSES = {
    "pending",
    "approved",
    "approved_waiting_installation",
    "mark_installed",
    "completed",
    "rejected",
    "cancelled",
}
VALID_PRIORITIES = {"low", "medium", "high"}
TYPE_DEFAULT_PRIORITY = {
    "maintenance_node": "high",
    "extension_zone": "medium",
    "modification_zone": "medium",
    "reduction_zone": "low",
}

ALLOWED_TRANSITIONS = {
    "pending": {"approved", "rejected", "cancelled"},
    # Legacy support for old rows that may already be in ask_info.
    "ask_info": {"pending", "rejected", "cancelled"},
    "approved": {"completed", "approved_waiting_installation", "cancelled"},
    "approved_waiting_installation": {"mark_installed", "cancelled"},
    "mark_installed": {"completed", "cancelled"},
    "completed": set(),
    "rejected": set(),
    "cancelled": set(),
}


def _as_request_payload(req: models.ServiceRequest) -> dict:
    return {
        "id": req.id,
        "type": req.type,
        "status": req.status,
        "farmer_id": req.farmer_id,
        "farm_id": req.farm_id,
        "zone_id": req.zone_id,
        "node_id": req.node_id,
        "title": req.title,
        "description": req.description,
        "priority": req.priority,
        "payload_json": req.payload_json,
        "admin_note": req.admin_note,
        "created_at": req.created_at.isoformat() if req.created_at else None,
        "updated_at": req.updated_at.isoformat() if req.updated_at else None,
        "closed_at": req.closed_at.isoformat() if req.closed_at else None,
    }


def _log_action(
    db: Session,
    *,
    actor: models.User | None,
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: int | None,
    before_json: dict | None,
    after_json: dict | None,
    note: str | None = None,
):
    log = models.AuditLog(
        timestamp=datetime.utcnow(),
        actor_id=actor.id if actor else None,
        actor_role=actor_role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before_json=before_json,
        after_json=after_json,
        note=note,
    )
    db.add(log)


def _ensure_admin(user: models.User):
    if (user.role or "").lower() != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")


def _ensure_farmer(user: models.User):
    if (user.role or "").lower() != "farmer":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Farmer access required.")


def _find_request_or_404(db: Session, request_id: int) -> models.ServiceRequest:
    req = db.query(models.ServiceRequest).filter(models.ServiceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found.")
    return req


def _ensure_farmer_owns_target(
    db: Session, farmer: models.User, farm_id: int | None, zone_id: int | None, node_id: int | None
):
    if farm_id is not None:
        farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found.")
        if farm.user_id != farmer.id:
            raise HTTPException(status_code=403, detail="Farm access denied.")

    if zone_id is not None:
        zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        if not farm or farm.user_id != farmer.id:
            raise HTTPException(status_code=403, detail="Zone access denied.")

    if node_id is not None:
        node = db.query(models.Node).filter(models.Node.id == node_id).first()
        if not node:
            raise HTTPException(status_code=404, detail="Node not found.")
        zone = db.query(models.Zone).filter(models.Zone.id == node.zone_id).first()
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first() if zone else None
        if not farm or farm.user_id != farmer.id:
            raise HTTPException(status_code=403, detail="Node access denied.")


def _serialize_zone(zone: models.Zone) -> dict:
    return {
        "id": zone.id,
        "name": zone.name,
        "culture_type": zone.culture_type,
        "surface": zone.surface,
        "soil_type_override": zone.soil_type_override,
        "gps_lat": zone.gps_lat,
        "gps_lng": zone.gps_lng,
        "is_active": zone.is_active,
    }


def _prepare_request_data(
    db: Session,
    *,
    req_type: str,
    payload: schemas.ServiceRequestCreate,
    current_user: models.User,
):
    farm_id = payload.farm_id
    zone_id = payload.zone_id
    node_id = payload.node_id
    payload_json = dict(payload.payload_json or {})
    payload_json["contact_phone"] = current_user.phone
    payload_json["contact_email"] = current_user.email

    if req_type == "maintenance_node":
        if node_id is None and zone_id is None:
            raise HTTPException(status_code=400, detail="zone_id or node_id required for maintenance request.")

        if node_id is not None:
            node = db.query(models.Node).filter(models.Node.id == node_id).first()
            if not node:
                raise HTTPException(status_code=404, detail="Node not found.")

            zone = db.query(models.Zone).filter(models.Zone.id == node.zone_id).first()
            if not zone:
                raise HTTPException(status_code=404, detail="Zone not found for node.")
            farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
            if not farm or farm.user_id != current_user.id:
                raise HTTPException(status_code=403, detail="Node access denied.")

            zone_id = zone.id
            farm_id = farm.id
            payload_json["node_snapshot"] = {
                "node_db_id": node.id,
                "node_public_id": node.node_id,
                "node_name": node.name,
                "node_status": node.status,
                "zone_name": zone.name,
            }
            return farm_id, zone_id, node.id, payload_json

        zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        if not farm or farm.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Zone access denied.")

        farm_id = farm.id
        payload_json["zone_snapshot"] = _serialize_zone(zone)

        fallback_node = (
            db.query(models.Node)
            .filter(models.Node.zone_id == zone.id)
            .order_by(models.Node.id.asc())
            .first()
        )
        if fallback_node:
            node_id = fallback_node.id
            payload_json["node_snapshot"] = {
                "node_db_id": fallback_node.id,
                "node_public_id": fallback_node.node_id,
                "node_name": fallback_node.name,
                "node_status": fallback_node.status,
                "zone_name": zone.name,
            }

        return farm_id, zone.id, node_id, payload_json

    if req_type == "extension_zone":
        requested_zone_name = str(payload_json.get("requested_zone_name") or "").strip()
        culture_type = str(payload_json.get("culture_type") or "").strip()
        soil_type = str(payload_json.get("soil_type") or "").strip()
        requested_surface = payload_json.get("requested_surface")

        try:
            requested_surface = float(requested_surface)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="requested_surface must be numeric.")
        if requested_surface <= 0:
            raise HTTPException(status_code=400, detail="requested_surface must be > 0.")
        if not requested_zone_name or not culture_type:
            raise HTTPException(status_code=400, detail="requested_zone_name and culture_type are required.")

        if farm_id is None:
            farm = db.query(models.Farm).filter(models.Farm.user_id == current_user.id).first()
            if not farm:
                raise HTTPException(status_code=400, detail="Farmer has no farm.")
            farm_id = farm.id
        payload_json["requested_surface"] = requested_surface
        payload_json["requested_zone_name"] = requested_zone_name
        payload_json["culture_type"] = culture_type
        payload_json["soil_type"] = soil_type
        return farm_id, zone_id, node_id, payload_json

    if req_type == "modification_zone":
        if zone_id is None:
            raise HTTPException(status_code=400, detail="zone_id required for modification.")
        zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        if not farm or farm.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Zone access denied.")

        desired_changes = payload_json.get("desired_changes")
        if not isinstance(desired_changes, dict) or not desired_changes:
            raise HTTPException(status_code=400, detail="desired_changes must be a non-empty object.")

        farm_id = farm.id
        payload_json["current_zone"] = _serialize_zone(zone)
        return farm_id, zone_id, node_id, payload_json

    if req_type == "reduction_zone":
        if zone_id is None:
            raise HTTPException(status_code=400, detail="zone_id required for reduction request.")
        zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        if not farm or farm.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Zone access denied.")

        action_mode = str(payload_json.get("action_mode") or "").strip().lower()
        if action_mode not in {"reduce", "remove"}:
            raise HTTPException(status_code=400, detail="action_mode must be 'reduce' or 'remove'.")

        if action_mode == "reduce":
            new_surface = payload_json.get("new_surface")
            try:
                new_surface = float(new_surface)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="new_surface must be numeric for reduce mode.")
            if new_surface <= 0:
                raise HTTPException(status_code=400, detail="new_surface must be > 0 for reduce mode.")
            current_surface = None
            if zone.surface is not None:
                try:
                    current_surface = float(zone.surface)
                except (TypeError, ValueError):
                    current_surface = None
            if current_surface is not None and new_surface >= current_surface:
                raise HTTPException(
                    status_code=400,
                    detail=f"new_surface must be lower than current zone surface ({current_surface} ha).",
                )
            payload_json["new_surface"] = new_surface

        farm_id = farm.id
        payload_json["current_zone"] = _serialize_zone(zone)
        payload_json["action_mode"] = action_mode
        return farm_id, zone_id, node_id, payload_json

    raise HTTPException(status_code=400, detail="Unsupported request type.")


def _parse_positive_float(value, field_name: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"{field_name} must be numeric.")
    if parsed <= 0:
        raise HTTPException(status_code=400, detail=f"{field_name} must be > 0.")
    return parsed


def _apply_approved_request_effects(
    db: Session,
    req: models.ServiceRequest,
    current_user: models.User | None,
):
    if req.type == "maintenance_node":
        return

    payload_json = dict(req.payload_json or {})
    if payload_json.get("applied_at"):
        return

    if req.type == "extension_zone":
        farm = db.query(models.Farm).filter(models.Farm.id == req.farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found for extension request.")

        zone_name = str(payload_json.get("requested_zone_name") or "").strip()
        culture_type = str(payload_json.get("culture_type") or "").strip()
        soil_type = str(payload_json.get("soil_type") or "").strip() or None
        requested_surface = _parse_positive_float(payload_json.get("requested_surface"), "requested_surface")
        if not zone_name or not culture_type:
            raise HTTPException(status_code=400, detail="requested_zone_name and culture_type are required.")

        provisioned_zone_id = payload_json.get("provisioned_zone_id")
        provisioned_zone = None
        if provisioned_zone_id is not None:
            provisioned_zone = (
                db.query(models.Zone)
                .filter(models.Zone.id == int(provisioned_zone_id), models.Zone.farm_id == farm.id)
                .first()
            )
            if not provisioned_zone:
                raise HTTPException(status_code=422, detail="Provisioned zone not found for extension request.")

        duplicate_query = (
            db.query(models.Zone)
            .filter(
                models.Zone.farm_id == farm.id,
                models.Zone.is_active == True,  # noqa: E712
                func.lower(func.trim(models.Zone.name)) == zone_name.lower(),
            )
        )
        if provisioned_zone:
            duplicate_query = duplicate_query.filter(models.Zone.id != provisioned_zone.id)
        duplicate = duplicate_query.first()
        if duplicate:
            raise HTTPException(status_code=422, detail=f"Zone '{zone_name}' already exists.")

        previous_total_surface = float(farm.total_surface or 0.0)
        farm.total_surface = previous_total_surface + requested_surface

        if provisioned_zone:
            provisioned_zone.name = zone_name
            provisioned_zone.culture_type = culture_type
            provisioned_zone.surface = requested_surface
            provisioned_zone.soil_type_override = soil_type
            provisioned_zone.is_active = True
            provisioned_zone.deleted_at = None
            target_zone = provisioned_zone
            payload_json["applied_result"] = "provisioned_zone_activated"
        else:
            new_zone = models.Zone(
                farm_id=farm.id,
                name=zone_name,
                culture_type=culture_type,
                surface=requested_surface,
                soil_type_override=soil_type,
                gps_lat=None,
                gps_lng=None,
                is_active=True,
                deleted_at=None,
            )
            db.add(new_zone)
            db.flush()
            target_zone = new_zone
            payload_json["applied_result"] = "zone_created"

        req.zone_id = target_zone.id
        payload_json["applied_zone_id"] = target_zone.id
        payload_json["applied_zone_name"] = target_zone.name
        payload_json["farm_total_surface_before"] = previous_total_surface
        payload_json["farm_total_surface_after"] = float(farm.total_surface or 0.0)

    elif req.type == "modification_zone":
        if req.zone_id is None:
            raise HTTPException(status_code=400, detail="zone_id required for modification request.")
        zone = (
            db.query(models.Zone)
            .filter(models.Zone.id == req.zone_id, models.Zone.is_active == True)  # noqa: E712
            .first()
        )
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        desired_changes = payload_json.get("desired_changes")
        if not isinstance(desired_changes, dict) or not desired_changes:
            raise HTTPException(status_code=400, detail="desired_changes must be a non-empty object.")

        if "surface" in desired_changes:
            new_surface = _parse_positive_float(desired_changes.get("surface"), "surface")
            farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
            total_surface = float(farm.total_surface or 0) if farm else 0.0
            used_except_current = float(
                db.query(func.coalesce(func.sum(models.Zone.surface), 0.0))
                .filter(
                    models.Zone.farm_id == zone.farm_id,
                    models.Zone.is_active == True,  # noqa: E712
                    models.Zone.id != zone.id,
                )
                .scalar()
                or 0.0
            )
            if total_surface > 0 and (used_except_current + new_surface) > (total_surface + 1e-9):
                remaining = max(total_surface - used_except_current, 0.0)
                raise HTTPException(
                    status_code=422,
                    detail=f"Insufficient farm surface for update. Remaining: {remaining:.2f} ha.",
                )
            zone.surface = new_surface

        if "name" in desired_changes:
            new_name = str(desired_changes.get("name") or "").strip()
            if not new_name:
                raise HTTPException(status_code=400, detail="name must not be empty.")
            duplicate = (
                db.query(models.Zone)
                .filter(
                    models.Zone.farm_id == zone.farm_id,
                    models.Zone.is_active == True,  # noqa: E712
                    models.Zone.id != zone.id,
                    func.lower(func.trim(models.Zone.name)) == new_name.lower(),
                )
                .first()
            )
            if duplicate:
                raise HTTPException(status_code=422, detail=f"Zone '{new_name}' already exists.")
            zone.name = new_name

        if "culture_type" in desired_changes:
            new_culture = str(desired_changes.get("culture_type") or "").strip()
            if not new_culture:
                raise HTTPException(status_code=400, detail="culture_type must not be empty.")
            zone.culture_type = new_culture

        if "soil_type_override" in desired_changes:
            soil_override = desired_changes.get("soil_type_override")
            zone.soil_type_override = str(soil_override).strip() if soil_override is not None else None

        payload_json["applied_result"] = "zone_updated"
        payload_json["applied_zone_id"] = zone.id
        payload_json["applied_zone_name"] = zone.name
        payload_json["applied_zone_after"] = _serialize_zone(zone)

    elif req.type == "reduction_zone":
        if req.zone_id is None:
            raise HTTPException(status_code=400, detail="zone_id required for reduction request.")
        zone = (
            db.query(models.Zone)
            .filter(models.Zone.id == req.zone_id, models.Zone.is_active == True)  # noqa: E712
            .first()
        )
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")

        action_mode = str(payload_json.get("action_mode") or "").strip().lower()
        if action_mode not in {"reduce", "remove"}:
            raise HTTPException(status_code=400, detail="action_mode must be 'reduce' or 'remove'.")

        if action_mode == "reduce":
            new_surface = _parse_positive_float(payload_json.get("new_surface"), "new_surface")
            current_surface = float(zone.surface or 0)
            if current_surface > 0 and new_surface >= current_surface:
                raise HTTPException(
                    status_code=422,
                    detail=f"new_surface must be lower than current zone surface ({current_surface} ha).",
                )
            zone.surface = new_surface
            payload_json["applied_result"] = "zone_reduced"
        else:
            active_node_count = (
                db.query(models.Node)
                .filter(models.Node.zone_id == zone.id, models.Node.status == "active")
                .count()
            )
            if active_node_count > 0:
                raise HTTPException(
                    status_code=422,
                    detail="Cannot remove zone while active nodes are still attached.",
                )
            zone.is_active = False
            zone.deleted_at = datetime.utcnow()
            payload_json["applied_result"] = "zone_removed"

        payload_json["applied_zone_id"] = zone.id
        payload_json["applied_zone_name"] = zone.name
        payload_json["applied_zone_after"] = _serialize_zone(zone)

    else:
        return

    payload_json["applied_at"] = datetime.utcnow().isoformat()
    payload_json["applied_by_admin_id"] = current_user.id if current_user else None
    payload_json["applied_by_role"] = (current_user.role or "admin") if current_user else "system"
    req.payload_json = payload_json


def _provision_extension_zone_for_installation(db: Session, req: models.ServiceRequest):
    if req.type != "extension_zone":
        return

    payload_json = dict(req.payload_json or {})
    if payload_json.get("provisioned_zone_id"):
        return

    farm = db.query(models.Farm).filter(models.Farm.id == req.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found for extension request.")

    zone_name = str(payload_json.get("requested_zone_name") or "").strip()
    culture_type = str(payload_json.get("culture_type") or "").strip()
    soil_type = str(payload_json.get("soil_type") or "").strip() or None
    requested_surface = _parse_positive_float(payload_json.get("requested_surface"), "requested_surface")
    if not zone_name or not culture_type:
        raise HTTPException(status_code=400, detail="requested_zone_name and culture_type are required.")

    duplicate = (
        db.query(models.Zone)
        .filter(
            models.Zone.farm_id == farm.id,
            models.Zone.is_active == True,  # noqa: E712
            func.lower(func.trim(models.Zone.name)) == zone_name.lower(),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=422, detail=f"Zone '{zone_name}' already exists.")

    provisioned_zone = models.Zone(
        farm_id=farm.id,
        name=zone_name,
        culture_type=culture_type,
        surface=requested_surface,
        soil_type_override=soil_type,
        gps_lat=None,
        gps_lng=None,
        is_active=False,
        deleted_at=None,
    )
    db.add(provisioned_zone)
    db.flush()

    req.zone_id = provisioned_zone.id
    payload_json["provisioned_zone_id"] = provisioned_zone.id
    payload_json["provisioned_zone_name"] = provisioned_zone.name
    payload_json["provisioned_at"] = datetime.utcnow().isoformat()
    req.payload_json = payload_json


def _cleanup_provisioned_extension_zone_for_cancel_or_reject(db: Session, req: models.ServiceRequest):
    if req.type != "extension_zone":
        return

    payload_json = dict(req.payload_json or {})
    if payload_json.get("applied_at"):
        return

    provisioned_zone_id_raw = payload_json.get("provisioned_zone_id")
    if provisioned_zone_id_raw is None:
        return
    try:
        provisioned_zone_id = int(provisioned_zone_id_raw)
    except (TypeError, ValueError):
        return

    zone = db.query(models.Zone).filter(models.Zone.id == provisioned_zone_id).first()
    if not zone:
        if req.zone_id == provisioned_zone_id:
            req.zone_id = None
        return

    if req.farm_id and zone.farm_id != req.farm_id:
        return

    node_count = db.query(models.Node).filter(models.Node.zone_id == zone.id).count()
    measurement_count = db.query(models.Measurement).filter(models.Measurement.zone_id == zone.id).count()
    if node_count > 0 or measurement_count > 0:
        return

    db.delete(zone)
    db.flush()

    if req.zone_id == provisioned_zone_id:
        req.zone_id = None

    payload_json["provisioned_zone_deleted_at"] = datetime.utcnow().isoformat()
    req.payload_json = payload_json


def _ensure_extension_installation_ready_for_complete(db: Session, req: models.ServiceRequest):
    if req.type != "extension_zone":
        return

    payload_json = dict(req.payload_json or {})
    provisioned_zone_id_raw = payload_json.get("provisioned_zone_id")
    installed_node_db_id_raw = payload_json.get("installed_node_db_id")
    installed_node_public_id = str(payload_json.get("installed_node_public_id") or "").strip()

    target_zone_id = req.zone_id
    if target_zone_id is None and provisioned_zone_id_raw is not None:
        try:
            target_zone_id = int(provisioned_zone_id_raw)
        except (TypeError, ValueError):
            target_zone_id = None
    if target_zone_id is None:
        raise HTTPException(status_code=422, detail="Extension request is missing target zone for completion.")

    installed_node = None
    if installed_node_db_id_raw is not None:
        try:
            installed_node_db_id = int(installed_node_db_id_raw)
            installed_node = db.query(models.Node).filter(models.Node.id == installed_node_db_id).first()
        except (TypeError, ValueError):
            installed_node = None

    if not installed_node and installed_node_public_id:
        installed_node = db.query(models.Node).filter(models.Node.node_id == installed_node_public_id).first()

    if not installed_node:
        installed_node = (
            db.query(models.Node)
            .filter(models.Node.zone_id == target_zone_id)
            .order_by(models.Node.id.desc())
            .first()
        )

    if not installed_node:
        raise HTTPException(status_code=422, detail="Installation not confirmed: no node linked to this extension zone.")
    if installed_node.zone_id != target_zone_id:
        raise HTTPException(
            status_code=422,
            detail="Installation not confirmed: installed node is not linked to the target extension zone.",
        )

    payload_json["installed_node_db_id"] = installed_node.id
    payload_json["installed_node_public_id"] = installed_node.node_id
    payload_json["installation_validated_at"] = datetime.utcnow().isoformat()
    req.payload_json = payload_json


def _find_extension_request_for_zone(
    db: Session,
    *,
    zone_id: int,
    statuses: set[str],
) -> models.ServiceRequest | None:
    candidates = (
        db.query(models.ServiceRequest)
        .filter(
            models.ServiceRequest.type == "extension_zone",
            models.ServiceRequest.status.in_(list(statuses)),
        )
        .order_by(models.ServiceRequest.updated_at.desc(), models.ServiceRequest.id.desc())
        .all()
    )
    for req in candidates:
        payload_json = dict(req.payload_json or {})
        provisioned_zone_id = payload_json.get("provisioned_zone_id")
        try:
            provisioned_zone_id = int(provisioned_zone_id) if provisioned_zone_id is not None else None
        except (TypeError, ValueError):
            provisioned_zone_id = None
        if req.zone_id == zone_id or provisioned_zone_id == zone_id:
            return req
    return None


def maybe_auto_mark_extension_installed_on_node_create(
    db: Session,
    *,
    node: models.Node,
    actor: models.User | None = None,
) -> models.ServiceRequest | None:
    req = _find_extension_request_for_zone(
        db,
        zone_id=node.zone_id,
        statuses={"approved_waiting_installation"},
    )
    if not req:
        return None

    before_payload = _as_request_payload(req)
    payload_json = dict(req.payload_json or {})
    payload_json["installed_node_db_id"] = node.id
    payload_json["installed_node_public_id"] = node.node_id
    payload_json["installed_at"] = datetime.utcnow().isoformat()
    req.payload_json = payload_json
    req.status = "mark_installed"
    after_payload = _as_request_payload(req)

    _log_action(
        db,
        actor=actor,
        actor_role=(actor.role or "admin") if actor else "system",
        action="auto_mark_installed",
        entity_type="request",
        entity_id=req.id,
        before_json=before_payload,
        after_json=after_payload,
        note=f"Auto mark_installed after node provisioning ({node.node_id}).",
    )
    return req


def maybe_auto_complete_extension_on_first_data(
    db: Session,
    *,
    node_public_id: str,
    zone_id: int,
) -> models.ServiceRequest | None:
    node = (
        db.query(models.Node)
        .filter(models.Node.node_id == node_public_id, models.Node.zone_id == zone_id)
        .first()
    )
    if not node:
        return None

    measurement_count = db.query(models.Measurement).filter(models.Measurement.node_id == node_public_id).count()
    if measurement_count != 1:
        return None

    req = _find_extension_request_for_zone(
        db,
        zone_id=zone_id,
        statuses={"approved_waiting_installation", "mark_installed"},
    )
    if not req:
        return None

    before_payload = _as_request_payload(req)
    payload_json = dict(req.payload_json or {})

    installed_node_public_id = str(payload_json.get("installed_node_public_id") or "").strip()
    if installed_node_public_id and installed_node_public_id != node_public_id:
        return None

    payload_json["installed_node_db_id"] = node.id
    payload_json["installed_node_public_id"] = node.node_id
    payload_json["installed_at"] = payload_json.get("installed_at") or datetime.utcnow().isoformat()
    payload_json["first_data_received_at"] = datetime.utcnow().isoformat()
    req.payload_json = payload_json
    req.status = "mark_installed"

    _apply_approved_request_effects(db, req, None)
    req.status = "completed"
    req.closed_at = datetime.utcnow()
    after_payload = _as_request_payload(req)

    _log_action(
        db,
        actor=None,
        actor_role="system",
        action="auto_complete_on_first_data",
        entity_type="request",
        entity_id=req.id,
        before_json=before_payload,
        after_json=after_payload,
        note=f"Auto completed after first telemetry from node {node_public_id}.",
    )
    return req


@router.post("", response_model=schemas.ServiceRequestResponse)
def create_request(
    payload: schemas.ServiceRequestCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_farmer(current_user)

    req_type = (payload.type or "").strip().lower()
    if req_type not in VALID_TYPES:
        raise HTTPException(status_code=400, detail="Invalid request type.")

    priority = TYPE_DEFAULT_PRIORITY.get(req_type, "medium")
    if priority not in VALID_PRIORITIES:
        raise HTTPException(status_code=400, detail="Invalid request priority.")

    _ensure_farmer_owns_target(db, current_user, payload.farm_id, payload.zone_id, payload.node_id)
    farm_id, zone_id, node_id, payload_json = _prepare_request_data(
        db,
        req_type=req_type,
        payload=payload,
        current_user=current_user,
    )

    req = models.ServiceRequest(
        type=req_type,
        status="pending",
        farmer_id=current_user.id,
        farm_id=farm_id,
        zone_id=zone_id,
        node_id=node_id,
        title=payload.title.strip(),
        description=payload.description,
        priority=priority,
        payload_json=payload_json,
    )
    db.add(req)
    db.flush()

    after_payload = _as_request_payload(req)
    _log_action(
        db,
        actor=current_user,
        actor_role=current_user.role or "farmer",
        action="create_request",
        entity_type="request",
        entity_id=req.id,
        before_json=None,
        after_json=after_payload,
        note="Request created by farmer.",
    )
    db.commit()
    db.refresh(req)
    return req


@router.get("/my", response_model=list[schemas.ServiceRequestResponse])
def get_my_requests(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_farmer(current_user)

    requests = (
        db.query(models.ServiceRequest)
        .filter(models.ServiceRequest.farmer_id == current_user.id)
        .order_by(models.ServiceRequest.updated_at.desc())
        .all()
    )
    return requests


@admin_router.get("", response_model=list[schemas.ServiceRequestResponse])
def list_requests_admin(
    status_filter: str | None = Query(None, alias="status"),
    type_filter: str | None = Query(None, alias="type"),
    priority_filter: str | None = Query(None, alias="priority"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_admin(current_user)
    query = db.query(models.ServiceRequest)
    if status_filter:
        query = query.filter(models.ServiceRequest.status == status_filter)
    if type_filter:
        query = query.filter(models.ServiceRequest.type == type_filter)
    if priority_filter:
        query = query.filter(models.ServiceRequest.priority == priority_filter)
    return query.order_by(models.ServiceRequest.updated_at.desc()).all()


@admin_router.patch("/{request_id}/status", response_model=schemas.ServiceRequestResponse)
def update_request_status_admin(
    request_id: int,
    payload: schemas.ServiceRequestStatusUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_admin(current_user)
    req = _find_request_or_404(db, request_id)
    next_status = (payload.status or "").strip().lower()
    if next_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status.")

    allowed = ALLOWED_TRANSITIONS.get(req.status, set())
    if next_status not in allowed:
        raise HTTPException(status_code=422, detail=f"Invalid transition: {req.status} -> {next_status}")
    installation_required_types = {"maintenance_node", "extension_zone"}
    if next_status == "approved_waiting_installation" and req.type not in installation_required_types:
        raise HTTPException(
            status_code=422,
            detail="Installation workflow is only for maintenance and extension requests.",
        )
    if req.type in installation_required_types and req.status == "approved" and next_status == "completed":
        raise HTTPException(
            status_code=422,
            detail="This request type must go through installation before completion.",
        )

    before_payload = _as_request_payload(req)
    if next_status == "approved_waiting_installation" and req.type == "extension_zone":
        _provision_extension_zone_for_installation(db, req)
    if next_status in {"rejected", "cancelled"} and req.type == "extension_zone":
        _cleanup_provisioned_extension_zone_for_cancel_or_reject(db, req)
    if next_status == "approved" and req.type in {"modification_zone", "reduction_zone"}:
        _apply_approved_request_effects(db, req, current_user)
    req.status = next_status
    req.admin_note = payload.note
    if next_status in {"completed", "rejected", "cancelled"}:
        req.closed_at = datetime.utcnow()

    after_payload = _as_request_payload(req)
    _log_action(
        db,
        actor=current_user,
        actor_role=current_user.role or "admin",
        action="update_request_status",
        entity_type="request",
        entity_id=req.id,
        before_json=before_payload,
        after_json=after_payload,
        note=payload.note,
    )
    db.commit()
    db.refresh(req)
    return req


@admin_router.post("/{request_id}/mark-installed", response_model=schemas.ServiceRequestResponse)
def mark_installed_admin(
    request_id: int,
    payload: schemas.ServiceRequestStatusUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_admin(current_user)
    req = _find_request_or_404(db, request_id)
    if req.status != "approved_waiting_installation":
        raise HTTPException(status_code=422, detail="Request must be approved_waiting_installation.")

    before_payload = _as_request_payload(req)
    req.status = "mark_installed"
    req.admin_note = payload.note
    payload_json = dict(req.payload_json or {})
    if not payload_json.get("installed_at"):
        payload_json["installed_at"] = datetime.utcnow().isoformat()
    payload_json["installed_marked_by_admin_id"] = current_user.id
    req.payload_json = payload_json
    after_payload = _as_request_payload(req)

    _log_action(
        db,
        actor=current_user,
        actor_role=current_user.role or "admin",
        action="mark_installed",
        entity_type="request",
        entity_id=req.id,
        before_json=before_payload,
        after_json=after_payload,
        note=payload.note,
    )
    db.commit()
    db.refresh(req)
    return req


@admin_router.post("/{request_id}/complete", response_model=schemas.ServiceRequestResponse)
def complete_request_admin(
    request_id: int,
    payload: schemas.ServiceRequestStatusUpdate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_admin(current_user)
    req = _find_request_or_404(db, request_id)
    if req.type in {"maintenance_node", "extension_zone"}:
        allowed_statuses = {"mark_installed"}
        detail_msg = "Request must be mark_installed before completion."
    else:
        allowed_statuses = {"approved", "mark_installed"}
        detail_msg = "Request must be approved or mark_installed."
    if req.status not in allowed_statuses:
        raise HTTPException(status_code=422, detail=detail_msg)

    before_payload = _as_request_payload(req)
    if req.type == "extension_zone":
        _ensure_extension_installation_ready_for_complete(db, req)
    if req.type != "maintenance_node":
        _apply_approved_request_effects(db, req, current_user)
    req.status = "completed"
    req.admin_note = payload.note
    req.closed_at = datetime.utcnow()
    after_payload = _as_request_payload(req)

    _log_action(
        db,
        actor=current_user,
        actor_role=current_user.role or "admin",
        action="complete_request",
        entity_type="request",
        entity_id=req.id,
        before_json=before_payload,
        after_json=after_payload,
        note=payload.note,
    )
    db.commit()
    db.refresh(req)
    return req
