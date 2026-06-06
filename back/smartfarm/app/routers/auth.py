"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/auth.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import datetime
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.config import settings
from app.security import create_access_token, get_current_user, hash_password, verify_password
from app.services.notification_service import (
    EVENT_ACTIVATED,
    EVENT_APPROVED,
    EVENT_DEACTIVATED,
    EVENT_RECEIVED,
    EVENT_REJECTED,
    notify_registration_status_async,
    send_password_reset_code_email,
    send_signup_email_verification_code,
)

router = APIRouter()

BLOCKING_REGISTRATION_STATUSES = {"pending_review", "approved_waiting_installation", "active"}
ACCOUNT_STATUS_LOGIN_MESSAGES = {
    "pending_review": "Votre compte est en attente de validation par l administrateur.",
    "approved_waiting_installation": "Votre compte est valide, mais l installation du materiel n est pas encore terminee.",
    "rejected": "Votre demande d inscription a ete refusee. Contactez l administrateur.",
}
REGISTRATION_MODE_KEY = "registration_mode"
REGISTRATION_MODE_OPEN = "open"
REGISTRATION_MODE_RESTRICTED = "restricted"
ALLOWED_REGISTRATION_MODES = {REGISTRATION_MODE_OPEN, REGISTRATION_MODE_RESTRICTED}
CULTURES_KEY = "global_cultures"
DEFAULT_CULTURES = ["tomate", "pomme_de_terre", "poivron", "olivier", "laitue", "piment", "vigne", "pommier"]
PASSWORD_RESET_CODE_MINUTES = 10
PASSWORD_RESET_MAX_ATTEMPTS = 5
SIGNUP_EMAIL_CODE_MINUTES = 10
SIGNUP_EMAIL_MAX_ATTEMPTS = 5


def _signup_email_verification_required() -> bool:
    return bool(settings.email_notifications_enabled)


# JURY: Normalise l'email (trim + lower) pour eviter les doublons dus a la casse.
def _normalize_email(value: str) -> str:
    return StringOrEmpty(value).strip().lower()


# JURY: Nettoie le numero de telephone et renvoie `None` si vide.
def _normalize_phone(value: Optional[str]) -> Optional[str]:
    cleaned = StringOrEmpty(value).strip()
    return cleaned or None


# JURY: Nettoie le code de reinitialisation pour accepter seulement 6 chiffres.
def _normalize_reset_code(value: str) -> str:
    return "".join(ch for ch in StringOrEmpty(value).strip() if ch.isdigit())


# JURY: Helper defensif pour convertir une valeur nullable en chaine exploitable.
def StringOrEmpty(value: Optional[str]) -> str:
    return str(value or "")


# JURY: Lit un parametre global en base (table system_settings).
def _get_system_setting(db: Session, key: str) -> Optional[models.SystemSetting]:
    return db.query(models.SystemSetting).filter(models.SystemSetting.key == key).first()


# JURY: Determine si l'inscription est ouverte ou restreinte selon la configuration admin.
def _get_registration_mode(db: Session) -> str:
    setting = _get_system_setting(db, REGISTRATION_MODE_KEY)
    raw_value = StringOrEmpty(setting.value if setting else REGISTRATION_MODE_OPEN).strip().lower()
    return raw_value if raw_value in ALLOWED_REGISTRATION_MODES else REGISTRATION_MODE_OPEN


# JURY: Nettoie et normalise une valeur culture (slug).
def _normalize_culture_value(value: str) -> str:
    raw = StringOrEmpty(value).strip().lower()
    if not raw:
        return ""
    normalized = raw.replace("-", "_").replace(" ", "_")
    while "__" in normalized:
        normalized = normalized.replace("__", "_")
    allowed = "".join(ch for ch in normalized if ch.isalnum() or ch == "_")
    return allowed.strip("_")


# JURY: Construit une liste dedoublonnee de cultures globales.
def _normalize_cultures(values: list[str] | None) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in values or []:
        norm = _normalize_culture_value(item)
        if not norm or norm in seen:
            continue
        seen.add(norm)
        result.append(norm)
    return result


# JURY: Lit la liste globale des cultures avec fallback defaut.
def _get_global_cultures(db: Session) -> list[str]:
    setting = _get_system_setting(db, CULTURES_KEY)
    if not setting:
        return list(DEFAULT_CULTURES)
    raw = StringOrEmpty(setting.value).strip()
    if not raw:
        return list(DEFAULT_CULTURES)
    parsed = _normalize_cultures(raw.split(","))
    if not parsed:
        return list(DEFAULT_CULTURES)
    return _normalize_cultures([*parsed, *DEFAULT_CULTURES])


# JURY: Garde d'acces: bloque l'operation si l'utilisateur courant n'est pas admin.
def _require_admin(user: models.User) -> None:
    if StringOrEmpty(user.role).lower() != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acces administrateur requis.")


# JURY: Verifie qu'une culture existe dans la configuration globale.
def _ensure_known_culture(db: Session, value: Optional[str]) -> None:
    culture = _normalize_culture_value(value or "")
    if not culture:
        raise HTTPException(status_code=422, detail="Type de culture obligatoire.")
    allowed = set(_get_global_cultures(db))
    if culture not in allowed:
        raise HTTPException(status_code=422, detail="Type de culture non autorise. Contactez l administrateur.")


# JURY: Transforme l'entite User/Farm en payload API stable pour le front.
def _serialize_user(user: models.User, farm: Optional[models.Farm]):
    first_name = StringOrEmpty(user.first_name).strip()
    last_name = StringOrEmpty(user.last_name).strip()
    full_name = f"{first_name} {last_name}".strip() or user.email

    farm_payload = (
        {
            "id": farm.id,
            "farmName": farm.farm_name,
        }
        if farm
        else None
    )

    return {
        "id": user.id,
        "email": user.email,
        "firstName": first_name,
        "lastName": last_name,
        "fullName": full_name,
        "role": user.role,
        "accountStatus": StringOrEmpty(user.account_status) or "active",
        "farm": farm_payload,
        "farmId": farm.id if farm else None,
        "farmName": farm.farm_name if farm else None,
    }


# JURY: Recupere une demande d'inscription ou leve 404 si introuvable.
def _get_registration_by_id(db: Session, request_id: int) -> models.RegistrationRequest:
    registration = db.query(models.RegistrationRequest).filter(models.RegistrationRequest.id == request_id).first()
    if not registration:
        raise HTTPException(status_code=404, detail="Demande d inscription introuvable.")
    return registration


# JURY: Fonction metier `_find_user_by_email_or_phone` utilisee dans le workflow API.
def _find_user_by_email_or_phone(
    db: Session,
    email: str,
    phone: Optional[str],
    exclude_user_id: Optional[int] = None,
):
    if phone:
        query = db.query(models.User).filter(or_(models.User.email == email, models.User.phone == phone))
    else:
        query = db.query(models.User).filter(models.User.email == email)
    if exclude_user_id is not None:
        query = query.filter(models.User.id != exclude_user_id)
    return query.first()


# JURY: Verifie s'il existe deja une demande active pour email/telephone (anti doublon).
def _has_blocking_registration(
    db: Session,
    email: str,
    phone: Optional[str],
    exclude_id: Optional[int] = None,
) -> bool:
    conflict_filters = [models.RegistrationRequest.email == email]
    if phone:
        conflict_filters.append(models.RegistrationRequest.phone == phone)

    query = db.query(models.RegistrationRequest).filter(
        models.RegistrationRequest.status.in_(list(BLOCKING_REGISTRATION_STATUSES)),
        or_(*conflict_filters),
    )
    if exclude_id is not None:
        query = query.filter(models.RegistrationRequest.id != exclude_id)
    return query.first() is not None


def _get_latest_signup_email_code(db: Session, email: str) -> Optional[models.SignupEmailVerificationCode]:
    return (
        db.query(models.SignupEmailVerificationCode)
        .filter(
            models.SignupEmailVerificationCode.email == email,
            models.SignupEmailVerificationCode.consumed_at.is_(None),
        )
        .order_by(models.SignupEmailVerificationCode.created_at.desc())
        .first()
    )


def _ensure_signup_email_code_valid(
    db: Session,
    email: str,
    code: str,
    mark_verified: bool = False,
) -> models.SignupEmailVerificationCode:
    normalized_code = _normalize_reset_code(code)
    if len(normalized_code) != 6:
        raise HTTPException(status_code=400, detail="Code de verification email invalide.")

    now = datetime.datetime.utcnow()
    entry = _get_latest_signup_email_code(db, email)
    if not entry or entry.expires_at < now:
        raise HTTPException(status_code=400, detail="Code de verification email invalide ou expire.")
    if entry.attempts >= SIGNUP_EMAIL_MAX_ATTEMPTS:
        entry.consumed_at = now
        db.commit()
        raise HTTPException(status_code=400, detail="Trop de tentatives. Demandez un nouveau code.")
    if not verify_password(normalized_code, entry.code_hash):
        entry.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Code de verification email invalide ou expire.")
    if mark_verified and entry.verified_at is None:
        entry.verified_at = now
        db.commit()
    return entry


# JURY: Normalise les zones envoyees par le front avant persistance.
def _build_zones_payload(user_data: schemas.UserCreate) -> list[dict]:
    zones_payload: list[dict] = []
    for idx, zone in enumerate(user_data.zones or []):
        zone_name = StringOrEmpty(zone.name).strip() or f"Zone {idx + 1}"
        culture = _normalize_culture_value(StringOrEmpty(zone.culture).strip()) or "culture"
        surface_value = float(zone.surface) if zone.surface is not None else None
        zones_payload.append(
            {
                "name": zone_name,
                "culture": culture,
                "surface": surface_value,
            }
        )
    return zones_payload


# JURY: Cree (ou met a jour) le farmer approuve + ferme + zones initiales apres validation admin.
def _provision_user_farm_and_zones(
    db: Session, registration: models.RegistrationRequest, user: Optional[models.User] = None
) -> tuple[models.User, models.Farm]:
    now = datetime.datetime.utcnow()
    if user is None:
        user = models.User(
            email=registration.email,
            first_name=registration.first_name,
            last_name=registration.last_name,
            hashed_password=registration.password_hash,
            phone=registration.phone,
            role="farmer",
            account_status="approved_waiting_installation",
            approved_at=now,
        )
        db.add(user)
        db.flush()
    else:
        user.first_name = registration.first_name
        user.last_name = registration.last_name
        user.phone = registration.phone
        user.hashed_password = registration.password_hash
        user.role = "farmer"
        user.account_status = "approved_waiting_installation"
        user.approved_at = now

    farm = models.Farm(
        user_id=user.id,
        farm_name=registration.farm_name or "My Farm",
        location=registration.location,
        gps_lat=registration.gps_lat,
        gps_lng=registration.gps_lng,
        location_source=registration.location_source or "web_init",
        location_updated_at=now if registration.gps_lat is not None and registration.gps_lng is not None else None,
        soil_type=registration.soil_type,
        total_surface=registration.total_surface,
        created_at=now,
    )
    db.add(farm)
    db.flush()

    zones_payload = registration.zones_json or []
    if not zones_payload:
        zones_payload = [{"name": "Zone A", "culture": "Culture principale", "surface": registration.total_surface}]

    for idx, zone in enumerate(zones_payload):
        zone_name = StringOrEmpty((zone or {}).get("name")).strip() or f"Zone {idx + 1}"
        culture_type = StringOrEmpty((zone or {}).get("culture")).strip() or "Culture principale"
        raw_surface = (zone or {}).get("surface")
        surface_value = float(raw_surface) if raw_surface not in (None, "") else None

        db.add(
            models.Zone(
                farm_id=farm.id,
                name=zone_name,
                culture_type=culture_type,
                surface=surface_value,
            )
        )

    return user, farm


def _registration_for_user_identity(db: Session, user: models.User) -> Optional[models.RegistrationRequest]:
    if user.id:
        by_linked_user = (
            db.query(models.RegistrationRequest)
            .filter(models.RegistrationRequest.created_user_id == user.id)
            .order_by(models.RegistrationRequest.created_at.desc())
            .first()
        )
        if by_linked_user:
            return by_linked_user

    email = _normalize_email(user.email or "")
    if email:
        by_email = (
            db.query(models.RegistrationRequest)
            .filter(models.RegistrationRequest.email == email)
            .order_by(models.RegistrationRequest.created_at.desc())
            .first()
        )
        if by_email:
            return by_email

    phone = _normalize_phone(user.phone)
    if phone:
        return (
            db.query(models.RegistrationRequest)
            .filter(models.RegistrationRequest.phone == phone)
            .order_by(models.RegistrationRequest.created_at.desc())
            .first()
        )
    return None


def _zones_payload_from_farm(db: Session, farm: Optional[models.Farm]) -> list[dict]:
    if not farm:
        return []

    zones = (
        db.query(models.Zone)
        .filter(models.Zone.farm_id == farm.id)
        .order_by(models.Zone.id.asc())
        .all()
    )
    return [
        {
            "name": StringOrEmpty(zone.name).strip() or f"Zone {index + 1}",
            "culture": _normalize_culture_value(StringOrEmpty(zone.culture_type).strip()) or "culture",
            "surface": float(zone.surface) if zone.surface is not None else None,
        }
        for index, zone in enumerate(zones)
    ]


def _sync_active_registration_requests_from_users(db: Session) -> None:
    active_farmers = (
        db.query(models.User)
        .filter(
            func.lower(models.User.role) == "farmer",
            func.lower(models.User.account_status) == "active",
        )
        .order_by(models.User.id.asc())
        .all()
    )
    if not active_farmers:
        return

    changed = False
    now = datetime.datetime.utcnow()

    for user in active_farmers:
        email = _normalize_email(user.email or "")
        if not email:
            continue

        farm = (
            db.query(models.Farm)
            .filter(models.Farm.user_id == user.id)
            .order_by(models.Farm.created_at.asc(), models.Farm.id.asc())
            .first()
        )
        zones_payload = _zones_payload_from_farm(db, farm)
        installation_completed_at = user.installation_completed_at or user.approved_at or (farm.created_at if farm else now)
        approved_at = user.approved_at or installation_completed_at
        registration = _registration_for_user_identity(db, user)

        if registration:
            registration.created_user_id = registration.created_user_id or user.id
            registration.status = "active"
            registration.first_name = StringOrEmpty(user.first_name).strip() or registration.first_name
            registration.last_name = StringOrEmpty(user.last_name).strip() or registration.last_name
            registration.phone = _normalize_phone(user.phone)
            registration.approved_at = registration.approved_at or approved_at
            registration.installation_completed_at = registration.installation_completed_at or installation_completed_at
            registration.reviewed_at = registration.reviewed_at or registration.approved_at
            changed = True
            continue

        crop_types = _normalize_cultures([StringOrEmpty(zone.get("culture")).strip() for zone in zones_payload])
        created_at = farm.created_at if farm and farm.created_at else installation_completed_at
        db.add(
            models.RegistrationRequest(
                status="active",
                first_name=StringOrEmpty(user.first_name).strip() or email.split("@")[0],
                last_name=StringOrEmpty(user.last_name).strip(),
                email=email,
                phone=_normalize_phone(user.phone),
                password_hash=user.hashed_password or "",
                farm_name=farm.farm_name if farm else None,
                location=farm.location if farm else None,
                gps_lat=farm.gps_lat if farm else None,
                gps_lng=farm.gps_lng if farm else None,
                location_source=(farm.location_source if farm else None) or "legacy_user",
                soil_type=farm.soil_type if farm else None,
                total_surface=farm.total_surface if farm else None,
                crop_types_json=crop_types,
                zones_json=zones_payload,
                admin_note="Inscription synchronisee automatiquement depuis un compte farmer actif.",
                created_user_id=user.id,
                reviewed_at=approved_at,
                approved_at=approved_at,
                installation_completed_at=installation_completed_at,
                created_at=created_at,
                updated_at=now,
            )
        )
        changed = True

    if changed:
        db.commit()


@router.get("/check-phone/{phone}")
# JURY: Endpoint de pre-validation: indique si un numero est deja reserve/utilise.
def check_phone(phone: str, db: Session = Depends(database.get_db)):
    normalized_phone = _normalize_phone(phone)
    if not normalized_phone:
        return {"exists": False}

    exists_in_users = db.query(models.User).filter(models.User.phone == normalized_phone).first() is not None
    exists_in_requests = (
        db.query(models.RegistrationRequest)
        .filter(
            models.RegistrationRequest.phone == normalized_phone,
            models.RegistrationRequest.status.in_(list(BLOCKING_REGISTRATION_STATUSES)),
        )
        .first()
        is not None
    )
    return {"exists": bool(exists_in_users or exists_in_requests)}


@router.get("/check-email/{email}")
# JURY: Endpoint de pre-validation: indique si un email est deja reserve/utilise.
def check_email(email: str, db: Session = Depends(database.get_db)):
    normalized_email = _normalize_email(email)
    if not normalized_email:
        return {"exists": False}

    exists_in_users = db.query(models.User).filter(models.User.email == normalized_email).first() is not None
    exists_in_requests = (
        db.query(models.RegistrationRequest)
        .filter(
            models.RegistrationRequest.email == normalized_email,
            models.RegistrationRequest.status.in_(list(BLOCKING_REGISTRATION_STATUSES)),
        )
        .first()
        is not None
    )
    return {"exists": bool(exists_in_users or exists_in_requests)}


@router.post("/register")
# JURY: Cree une demande d'inscription farmer (workflow soumis a validation admin).
def register(user_data: schemas.UserCreate, db: Session = Depends(database.get_db)):
    """
    Create a registration request.
    Account is not active until admin approves and installation is completed.
    """
    email = _normalize_email(user_data.email)
    phone = _normalize_phone(user_data.phone)
    registration_mode = _get_registration_mode(db)
    if registration_mode != REGISTRATION_MODE_OPEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Les inscriptions sont temporairement fermees. Contactez l administrateur.",
        )

    if _find_user_by_email_or_phone(db, email, phone):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email ou numero de telephone deja utilise.")

    if _has_blocking_registration(db, email, phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Une demande d inscription est deja en cours pour ces informations.",
        )
    verification_entry = None
    if _signup_email_verification_required():
        verification_entry = _ensure_signup_email_code_valid(db, email, user_data.emailVerificationCode or "")

    if user_data.gpsLat is None or user_data.gpsLng is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Localisation GPS initiale requise pour envoyer la demande d inscription.",
        )
    if user_data.gpsLat is not None and not (-90 <= user_data.gpsLat <= 90):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Latitude invalide.")
    if user_data.gpsLng is not None and not (-180 <= user_data.gpsLng <= 180):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Longitude invalide.")
    location_source = StringOrEmpty(user_data.locationSource).strip() or "web_init"
    # Web flow requires explicit user confirmation on mini-map to lock farm reference point.
    if location_source.startswith("web") and not bool(user_data.locationConfirmed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Veuillez confirmer l emplacement exact de la ferme sur la carte avant envoi.",
        )

    zones_payload = _build_zones_payload(user_data)
    crop_types = _normalize_cultures([StringOrEmpty(item).strip() for item in (user_data.cropTypes or []) if StringOrEmpty(item).strip()])
    allowed_cultures = set(_get_global_cultures(db))
    invalid_crops = [crop for crop in crop_types if crop not in allowed_cultures]
    if invalid_crops:
        raise HTTPException(status_code=422, detail=f"Cultures non autorisees: {', '.join(invalid_crops)}")
    for zone_item in zones_payload:
        _ensure_known_culture(db, zone_item.get("culture"))
    password_hash = hash_password(user_data.password)

    try:
        pending_user = models.User(
            email=email,
            first_name=StringOrEmpty(user_data.firstName).strip(),
            last_name=StringOrEmpty(user_data.lastName).strip(),
            hashed_password=password_hash,
            phone=phone,
            role="farmer",
            account_status="pending_review",
        )
        db.add(pending_user)
        db.flush()

        registration = models.RegistrationRequest(
            status="pending_review",
            first_name=StringOrEmpty(user_data.firstName).strip(),
            last_name=StringOrEmpty(user_data.lastName).strip(),
            email=email,
            phone=phone,
            password_hash=password_hash,
            farm_name=StringOrEmpty(user_data.farmName).strip() or None,
            location=StringOrEmpty(user_data.location).strip() or None,
            gps_lat=user_data.gpsLat,
            gps_lng=user_data.gpsLng,
            location_source=location_source,
            soil_type=StringOrEmpty(user_data.soilType).strip() or None,
            total_surface=user_data.totalSurface,
            crop_types_json=crop_types,
            zones_json=zones_payload,
            farmer_note=StringOrEmpty(user_data.farmerNote).strip() or None,
            created_user_id=pending_user.id,
        )
        db.add(registration)
        if verification_entry is not None:
            verification_entry.consumed_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(registration)
        notify_registration_status_async(registration, EVENT_RECEIVED)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Erreur lors de la creation de la demande d inscription.")

    return {
        "status": "pending_review",
        "request_id": registration.id,
        "message": "Demande envoyee. Un administrateur doit valider puis terminer l installation avant activation.",
    }


@router.get("/registrations", response_model=list[schemas.RegistrationRequestResponse])
# JURY: Recupere les donnees pour `list_registration_requests` avec controles d'acces/metier si necessaire.
def list_registration_requests(
    status_filter: str | None = Query(None, alias="status"),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    _sync_active_registration_requests_from_users(db)
    query = db.query(models.RegistrationRequest)

    if status_filter:
        values = [StringOrEmpty(value).strip().lower() for value in status_filter.split(",") if StringOrEmpty(value).strip()]
        if values:
            query = query.filter(models.RegistrationRequest.status.in_(values))

    return query.order_by(models.RegistrationRequest.created_at.desc()).all()


@router.get("/admin/system-settings", response_model=schemas.AdminSystemSettingsResponse)
# JURY: Recupere les donnees pour `get_admin_system_settings` avec controles d'acces/metier si necessaire.
def get_admin_system_settings(
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    mode_setting = _get_system_setting(db, REGISTRATION_MODE_KEY)
    culture_setting = _get_system_setting(db, CULTURES_KEY)
    mode = _get_registration_mode(db)
    cultures = _get_global_cultures(db)
    updated_candidates = [item.updated_at for item in [mode_setting, culture_setting] if item and item.updated_at]
    updated_at = max(updated_candidates) if updated_candidates else None
    return schemas.AdminSystemSettingsResponse(
        registration_mode=mode,
        cultures=cultures,
        updated_at=updated_at,
    )


@router.patch("/admin/system-settings", response_model=schemas.AdminSystemSettingsResponse)
# JURY: Met a jour l'etat metier dans `update_admin_system_settings` avec regles de coherence.
def update_admin_system_settings(
    payload: schemas.AdminSystemSettingsUpdatePayload,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)

    admin_password = StringOrEmpty(payload.admin_password).strip()
    if not admin_password:
        raise HTTPException(status_code=422, detail="Mot de passe admin obligatoire pour confirmer cette action.")
    if not verify_password(admin_password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Mot de passe admin invalide.")

    if payload.registration_mode is None and payload.cultures is None:
        raise HTTPException(status_code=422, detail="Aucun parametre a mettre a jour.")

    mode_setting = _get_system_setting(db, REGISTRATION_MODE_KEY)
    culture_setting = _get_system_setting(db, CULTURES_KEY)

    next_mode = _get_registration_mode(db)
    if payload.registration_mode is not None:
        candidate_mode = StringOrEmpty(payload.registration_mode).strip().lower()
        if candidate_mode not in ALLOWED_REGISTRATION_MODES:
            raise HTTPException(status_code=422, detail="Mode inscription invalide. Utilisez open ou restricted.")
        next_mode = candidate_mode
        if mode_setting is None:
            mode_setting = models.SystemSetting(
                key=REGISTRATION_MODE_KEY,
                value=next_mode,
                updated_by_id=current_user.id,
            )
            db.add(mode_setting)
        else:
            mode_setting.value = next_mode
            mode_setting.updated_by_id = current_user.id

    cultures = _get_global_cultures(db)
    if payload.cultures is not None:
        next_cultures = _normalize_cultures(payload.cultures)
        if not next_cultures:
            raise HTTPException(status_code=422, detail="La liste des cultures ne peut pas etre vide.")
        cultures = next_cultures
        serialized = ",".join(cultures)
        if culture_setting is None:
            culture_setting = models.SystemSetting(
                key=CULTURES_KEY,
                value=serialized,
                updated_by_id=current_user.id,
            )
            db.add(culture_setting)
        else:
            culture_setting.value = serialized
            culture_setting.updated_by_id = current_user.id

    db.commit()
    updated_candidates = [item.updated_at for item in [mode_setting, culture_setting] if item and item.updated_at]
    updated_at = max(updated_candidates) if updated_candidates else None
    return schemas.AdminSystemSettingsResponse(
        registration_mode=next_mode,
        cultures=cultures,
        updated_at=updated_at,
    )


@router.get("/system-cultures")
# JURY: Expose la liste globale des cultures pour les ecrans inscription/configuration.
def get_system_cultures(db: Session = Depends(database.get_db)):
    return {"cultures": _get_global_cultures(db)}


@router.post("/signup-email-code")
# JURY: Envoie un code email avant inscription pour verifier que l'adresse existe.
def send_signup_email_code(payload: schemas.SignupEmailCodeRequest, db: Session = Depends(database.get_db)):
    email = _normalize_email(payload.email)
    if _find_user_by_email_or_phone(db, email, None):
        raise HTTPException(status_code=400, detail="Email deja utilise.")
    if _has_blocking_registration(db, email, None):
        raise HTTPException(status_code=400, detail="Une demande d inscription est deja en cours pour cet email.")
    if not _signup_email_verification_required():
        return {
            "status": "success",
            "verification_required": False,
            "message": "Verification email desactivee sur cet environnement.",
        }

    now = datetime.datetime.utcnow()
    db.query(models.SignupEmailVerificationCode).filter(
        models.SignupEmailVerificationCode.email == email,
        models.SignupEmailVerificationCode.consumed_at.is_(None),
    ).update({"consumed_at": now})

    code = f"{secrets.randbelow(1000000):06d}"
    entry = models.SignupEmailVerificationCode(
        email=email,
        code_hash=hash_password(code),
        expires_at=now + datetime.timedelta(minutes=SIGNUP_EMAIL_CODE_MINUTES),
    )
    db.add(entry)
    db.commit()

    sent = send_signup_email_verification_code(email, code, SIGNUP_EMAIL_CODE_MINUTES)
    if not sent:
        entry.consumed_at = datetime.datetime.utcnow()
        db.commit()
        raise HTTPException(
            status_code=500,
            detail="Email verification activee, mais l envoi email a echoue. Verifiez BREVO_API_KEY sur Render.",
        )
    return {"status": "success", "message": "Code de verification envoye par email."}


@router.post("/verify-signup-email")
# JURY: Verifie le code email avant de passer aux etapes suivantes de l'inscription.
def verify_signup_email(payload: schemas.VerifySignupEmailCodeRequest, db: Session = Depends(database.get_db)):
    email = _normalize_email(payload.email)
    if not _signup_email_verification_required():
        return {
            "status": "success",
            "verification_required": False,
            "message": "Verification email desactivee sur cet environnement.",
        }
    _ensure_signup_email_code_valid(db, email, payload.code, mark_verified=True)
    return {"status": "success", "verification_required": True, "message": "Email verifie avec succes."}


@router.post("/forgot-password")
# JURY: Genere un code temporaire et l'envoie par email pour reinitialiser le mot de passe.
def forgot_password(payload: schemas.ForgotPasswordRequest, db: Session = Depends(database.get_db)):
    email = _normalize_email(payload.email)
    # JURY: Reponse volontairement generique pour ne pas reveler si un email
    # existe dans la base. C'est une bonne pratique de securite.
    generic_response = {
        "status": "success",
        "message": "Si cet email existe, un code de reinitialisation a ete envoye.",
    }

    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        return generic_response

    now = datetime.datetime.utcnow()
    db.query(models.PasswordResetCode).filter(
        models.PasswordResetCode.user_id == user.id,
        models.PasswordResetCode.consumed_at.is_(None),
    ).update({"consumed_at": now})

    code = f"{secrets.randbelow(1000000):06d}"
    reset_entry = models.PasswordResetCode(
        user_id=user.id,
        email=email,
        code_hash=hash_password(code),
        expires_at=now + datetime.timedelta(minutes=PASSWORD_RESET_CODE_MINUTES),
    )
    db.add(reset_entry)
    db.commit()

    sent = send_password_reset_code_email(email, code, PASSWORD_RESET_CODE_MINUTES)
    if not sent:
        reset_entry.consumed_at = datetime.datetime.utcnow()
        db.commit()
        raise HTTPException(
            status_code=500,
            detail="Envoi du code impossible. Verifiez BREVO_API_KEY sur Render.",
        )
    return generic_response


@router.post("/reset-password")
# JURY: Verifie le code recu par email puis remplace le mot de passe.
def reset_password(payload: schemas.ResetPasswordRequest, db: Session = Depends(database.get_db)):
    email = _normalize_email(payload.email)
    code = _normalize_reset_code(payload.code)
    new_password = StringOrEmpty(payload.new_password)

    if len(code) != 6:
        raise HTTPException(status_code=400, detail="Code de verification invalide.")
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit contenir au moins 6 caracteres.")

    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(status_code=400, detail="Code de verification invalide ou expire.")

    now = datetime.datetime.utcnow()
    reset_entry = (
        db.query(models.PasswordResetCode)
        .filter(
            models.PasswordResetCode.user_id == user.id,
            models.PasswordResetCode.consumed_at.is_(None),
        )
        .order_by(models.PasswordResetCode.created_at.desc())
        .first()
    )
    if not reset_entry or reset_entry.expires_at < now:
        raise HTTPException(status_code=400, detail="Code de verification invalide ou expire.")
    if reset_entry.attempts >= PASSWORD_RESET_MAX_ATTEMPTS:
        reset_entry.consumed_at = now
        db.commit()
        raise HTTPException(status_code=400, detail="Trop de tentatives. Demandez un nouveau code.")

    if not verify_password(code, reset_entry.code_hash):
        reset_entry.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Code de verification invalide ou expire.")

    if verify_password(new_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit etre different de l ancien.")

    user.hashed_password = hash_password(new_password)
    reset_entry.consumed_at = now
    db.commit()
    return {"status": "success", "message": "Mot de passe reinitialise avec succes."}


@router.patch("/registrations/{request_id}/review", response_model=schemas.RegistrationRequestResponse)
# JURY: Fonction metier `review_registration_request` utilisee dans le workflow API.
def review_registration_request(
    request_id: int,
    payload: schemas.RegistrationReviewPayload,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    registration = _get_registration_by_id(db, request_id)
    action = StringOrEmpty(payload.action).strip().lower()

    if action not in {"approve", "reject"}:
        raise HTTPException(status_code=400, detail="Action invalide. Utilisez 'approve' ou 'reject'.")

    if registration.status != "pending_review":
        raise HTTPException(status_code=422, detail="Seules les demandes en attente peuvent etre examinees.")
    if action == "reject" and not StringOrEmpty(payload.note).strip():
        raise HTTPException(status_code=422, detail="Note admin obligatoire pour refuser la demande.")
    admin_password = StringOrEmpty(payload.admin_password).strip()
    if not admin_password:
        raise HTTPException(status_code=422, detail="Mot de passe admin obligatoire pour confirmer cette action.")
    if not verify_password(admin_password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Mot de passe admin invalide.")

    now = datetime.datetime.utcnow()

    try:
        if action == "approve":
            if payload.planned_installation_at is None:
                raise HTTPException(status_code=422, detail="Date d installation prevue obligatoire.")

            if _find_user_by_email_or_phone(
                db,
                registration.email,
                registration.phone,
                exclude_user_id=registration.created_user_id,
            ):
                raise HTTPException(status_code=409, detail="Email ou telephone deja associe a un compte existant.")
            if _has_blocking_registration(db, registration.email, registration.phone, exclude_id=registration.id):
                raise HTTPException(status_code=409, detail="Une autre demande active existe deja pour cet email/telephone.")

            linked_user = None
            if registration.created_user_id:
                linked_user = db.query(models.User).filter(models.User.id == registration.created_user_id).first()
                if not linked_user:
                    raise HTTPException(status_code=422, detail="Utilisateur lie introuvable pour cette demande d inscription.")

            provisioned_user, _ = _provision_user_farm_and_zones(db, registration, user=linked_user)
            registration.created_user_id = provisioned_user.id
            registration.status = "approved_waiting_installation"
            registration.approved_at = now
            registration.reviewed_at = now
            registration.reviewed_by_id = current_user.id
            planned_text = payload.planned_installation_at.strftime("%d/%m/%Y %H:%M")
            base_note = StringOrEmpty(payload.note).strip()
            note_parts = [base_note] if base_note else []
            note_parts.append(f"Date installation prevue: {planned_text}")
            registration.admin_note = " | ".join(note_parts)
        else:
            registration.status = "rejected"
            registration.reviewed_at = now
            registration.reviewed_by_id = current_user.id
            registration.admin_note = StringOrEmpty(payload.note).strip() or None
            if registration.created_user_id:
                linked_user = db.query(models.User).filter(models.User.id == registration.created_user_id).first()
                if linked_user:
                    linked_user.account_status = "rejected"

        db.commit()
        db.refresh(registration)
        notify_registration_status_async(
            registration,
            EVENT_APPROVED if action == "approve" else EVENT_REJECTED,
        )
        return registration
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Erreur lors de la mise a jour de la demande d inscription.")


@router.patch("/registrations/{request_id}/activate", response_model=schemas.RegistrationRequestResponse)
# JURY: Fonction metier `activate_registration_request` utilisee dans le workflow API.
def activate_registration_request(
    request_id: int,
    payload: schemas.RegistrationActivationPayload,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    registration = _get_registration_by_id(db, request_id)

    if registration.status != "approved_waiting_installation":
        raise HTTPException(status_code=422, detail="La demande doit etre en attente d installation avant activation.")
    if not registration.created_user_id:
        raise HTTPException(status_code=422, detail="Aucun utilisateur n est lie a cette demande d inscription.")
    admin_password = StringOrEmpty(payload.admin_password).strip()
    if not admin_password:
        raise HTTPException(status_code=422, detail="Mot de passe admin obligatoire pour confirmer cette action.")
    if not verify_password(admin_password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Mot de passe admin invalide.")

    user = db.query(models.User).filter(models.User.id == registration.created_user_id).first()
    if not user:
        raise HTTPException(status_code=422, detail="Utilisateur lie introuvable.")

    installed_nodes_count = (
        db.query(models.Node)
        .join(models.Zone, models.Node.zone_id == models.Zone.id)
        .join(models.Farm, models.Zone.farm_id == models.Farm.id)
        .filter(models.Farm.user_id == user.id)
        .count()
    )
    if installed_nodes_count < 1:
        raise HTTPException(
            status_code=422,
            detail="Installation non confirmee: aucun node n est associe a cette ferme.",
        )

    now = datetime.datetime.utcnow()
    user.account_status = "active"
    user.installation_completed_at = now
    registration.status = "active"
    registration.installation_completed_at = now
    registration.reviewed_at = now
    registration.reviewed_by_id = current_user.id
    if StringOrEmpty(payload.note).strip():
        registration.admin_note = StringOrEmpty(payload.note).strip()

    db.commit()
    db.refresh(registration)
    notify_registration_status_async(registration, EVENT_ACTIVATED)
    return registration


@router.patch("/registrations/{request_id}/deactivate", response_model=schemas.RegistrationRequestResponse)
# JURY: Fonction metier `deactivate_registration_request` utilisee dans le workflow API.
def deactivate_registration_request(
    request_id: int,
    payload: schemas.RegistrationActivationPayload,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    registration = _get_registration_by_id(db, request_id)

    if registration.status != "active":
        raise HTTPException(status_code=422, detail="Seuls les comptes actifs peuvent etre desactives.")
    if not registration.created_user_id:
        raise HTTPException(status_code=422, detail="Aucun utilisateur n est lie a cette demande d inscription.")
    if not StringOrEmpty(payload.note).strip():
        raise HTTPException(status_code=422, detail="Note admin obligatoire pour desactiver le compte.")
    admin_password = StringOrEmpty(payload.admin_password).strip()
    if not admin_password:
        raise HTTPException(status_code=422, detail="Mot de passe admin obligatoire pour confirmer cette action.")
    if not verify_password(admin_password, current_user.hashed_password):
        raise HTTPException(status_code=403, detail="Mot de passe admin invalide.")

    user = db.query(models.User).filter(models.User.id == registration.created_user_id).first()
    if not user:
        raise HTTPException(status_code=422, detail="Utilisateur lie introuvable.")

    now = datetime.datetime.utcnow()
    user.account_status = "rejected"
    registration.status = "rejected"
    registration.reviewed_at = now
    registration.reviewed_by_id = current_user.id
    if StringOrEmpty(payload.note).strip():
        registration.admin_note = StringOrEmpty(payload.note).strip()

    db.commit()
    db.refresh(registration)
    notify_registration_status_async(registration, EVENT_DEACTIVATED)
    return registration


@router.post("/login")
# JURY: Authentifie l'utilisateur et renvoie JWT + profil; applique les regles de statut de compte.
def login(user_credentials: schemas.UserLogin, db: Session = Depends(database.get_db)):
    email = _normalize_email(user_credentials.email)
    user = db.query(models.User).filter(models.User.email == email).first()

    if not user:
        raise HTTPException(status_code=403, detail="Email ou mot de passe incorrect")

    if not verify_password(user_credentials.password, user.hashed_password):
        raise HTTPException(status_code=403, detail="Email ou mot de passe incorrect")

    role = StringOrEmpty(user.role).strip().lower()
    account_status = StringOrEmpty(user.account_status).strip().lower() or "active"
    # Exception admin: allow access even if account_status is not active.
    if role != "admin" and account_status != "active":
        detail = ACCOUNT_STATUS_LOGIN_MESSAGES.get(account_status, "Compte non actif.")
        raise HTTPException(status_code=403, detail=detail)

    access_token = create_access_token(data={"user_id": user.id})
    first_farm = db.query(models.Farm).filter(models.Farm.user_id == user.id).first()

    return {
        "status": "success",
        "access_token": access_token,
        "token_type": "bearer",
        "user": _serialize_user(user, first_farm),
    }


@router.post("/reauth")
# JURY: Fonction metier `reauth` utilisee dans le workflow API.
def reauth(
    payload: schemas.ReauthRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    user = db.query(models.User).filter(models.User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable.")
    is_valid = verify_password(payload.password, user.hashed_password)
    return {"valid": bool(is_valid)}


@router.post("/change-password")
# JURY: Fonction metier `change_password` utilisee dans le workflow API.
def change_password(
    payload: schemas.ChangePasswordRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    user = db.query(models.User).filter(models.User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable.")

    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect.")

    if len(payload.new_password or "") < 6:
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit contenir au moins 6 caracteres.")

    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit etre different de l ancien.")

    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "success", "message": "Mot de passe mis a jour avec succes."}



