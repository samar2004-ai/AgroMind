from __future__ import annotations

import argparse
import random
import re
import time
from datetime import datetime, timedelta

from app.database import Base, SessionLocal, engine
from app.models import Farm, Measurement, Node, RegistrationRequest, User, Zone
from app.security import hash_password


DEFAULT_EMAIL = "chtiou.farah@gmail.com"
DEFAULT_PASSWORD = "Farah123456"
DEFAULT_FARM_NAME = "Ferme Farah Chtiou"
DEFAULT_LOCATION = "Tunis"
DEFAULT_SOIL_TYPE = "Calcaire"
DEFAULT_TOTAL_SURFACE = 4.0
DEFAULT_ZONES = [
    {"name": "Zone A", "culture": "tomate", "surface": 1.5},
    {"name": "Zone B", "culture": "pomme_de_terre", "surface": 1.3},
    {"name": "Zone C", "culture": "olivier", "surface": 1.2},
]


def _clean(value: object) -> str:
    return str(value or "").strip()


def _normalize_email(value: object) -> str:
    return _clean(value).lower()


def _safe_float(value: object, fallback: float | None = None) -> float | None:
    try:
        if value in (None, ""):
            return fallback
        return float(value)
    except (TypeError, ValueError):
        return fallback


def _name_from_email(email: str) -> tuple[str, str]:
    local = email.split("@", 1)[0]
    parts = [part for part in re.split(r"[._\-]+", local) if part]
    if len(parts) >= 2:
        return parts[-1].title(), parts[0].title()
    if parts:
        return parts[0].title(), "Farmer"
    return "Farmer", "Demo"


def _node_suffix(index: int) -> str:
    n = index + 1
    letters = ""
    while n > 0:
        n, rem = divmod(n - 1, 26)
        letters = chr(65 + rem) + letters
    return letters or str(index + 1)


def _registration_payload_zones(registration: RegistrationRequest | None) -> list[dict]:
    zones = registration.zones_json if registration and isinstance(registration.zones_json, list) else []
    cleaned = []
    for index, zone in enumerate(zones):
        if not isinstance(zone, dict):
            continue
        cleaned.append(
            {
                "name": _clean(zone.get("name")) or f"Zone {_node_suffix(index)}",
                "culture": _clean(zone.get("culture")) or _clean(zone.get("culture_type")) or "tomate",
                "surface": _safe_float(zone.get("surface"), None),
            }
        )
    return cleaned or list(DEFAULT_ZONES)


def _find_registration(
    db,
    *,
    email: str,
    registration_id: int | None,
) -> RegistrationRequest | None:
    if registration_id:
        return db.query(RegistrationRequest).filter(RegistrationRequest.id == registration_id).first()
    return (
        db.query(RegistrationRequest)
        .filter(RegistrationRequest.email == email)
        .order_by(RegistrationRequest.id.desc())
        .first()
    )


def _find_user(db, *, email: str, registration: RegistrationRequest | None) -> User | None:
    if registration and registration.created_user_id:
        user = db.query(User).filter(User.id == registration.created_user_id).first()
        if user:
            return user
    return db.query(User).filter(User.email == email).first()


def _set_user_phone_if_available(db, user: User, phone: str | None) -> None:
    phone = _clean(phone) or None
    if not phone:
        return
    owner = db.query(User).filter(User.phone == phone, User.id != user.id).first()
    if not owner:
        user.phone = phone


def _ensure_user(
    db,
    *,
    email: str,
    registration: RegistrationRequest | None,
    password: str,
) -> tuple[User, bool]:
    user = _find_user(db, email=email, registration=registration)
    created = False
    now = datetime.utcnow()

    first_name, last_name = _name_from_email(email)
    if registration:
        first_name = _clean(registration.first_name) or first_name
        last_name = _clean(registration.last_name) or last_name

    if not user:
        user = User(
            email=email,
            first_name=first_name,
            last_name=last_name,
            hashed_password=registration.password_hash if registration else hash_password(password),
            phone=None,
            role="farmer",
            account_status="active",
            approved_at=now,
            installation_completed_at=now,
        )
        db.add(user)
        db.flush()
        created = True
    else:
        user.email = email
        user.first_name = first_name or user.first_name
        user.last_name = last_name or user.last_name
        if registration and registration.password_hash:
            user.hashed_password = registration.password_hash
        elif not user.hashed_password:
            user.hashed_password = hash_password(password)
        user.role = "farmer"
        user.account_status = "active"
        user.approved_at = user.approved_at or now
        user.installation_completed_at = user.installation_completed_at or now

    _set_user_phone_if_available(db, user, registration.phone if registration else None)
    return user, created


def _ensure_registration(
    db,
    *,
    registration: RegistrationRequest | None,
    user: User,
    email: str,
    password: str,
    farm_name: str,
) -> tuple[RegistrationRequest, bool]:
    created = False
    now = datetime.utcnow()
    if not registration:
        first_name, last_name = _name_from_email(email)
        registration = RegistrationRequest(
            status="active",
            first_name=first_name,
            last_name=last_name,
            email=email,
            phone=user.phone,
            password_hash=user.hashed_password or hash_password(password),
            farm_name=farm_name,
            location=DEFAULT_LOCATION,
            soil_type=DEFAULT_SOIL_TYPE,
            total_surface=DEFAULT_TOTAL_SURFACE,
            crop_types_json=[zone["culture"] for zone in DEFAULT_ZONES],
            zones_json=list(DEFAULT_ZONES),
            admin_note="Simulation: farmer active cree automatiquement.",
            created_user_id=user.id,
            reviewed_at=now,
            approved_at=now,
            installation_completed_at=now,
        )
        db.add(registration)
        db.flush()
        created = True
    else:
        registration.created_user_id = user.id
        registration.status = "active"
        registration.email = email
        registration.first_name = user.first_name or registration.first_name
        registration.last_name = user.last_name or registration.last_name
        registration.phone = user.phone or registration.phone
        registration.approved_at = registration.approved_at or now
        registration.reviewed_at = now
        registration.installation_completed_at = registration.installation_completed_at or now
        note = _clean(registration.admin_note)
        marker = "Simulation: farmer active"
        registration.admin_note = note if marker in note else f"{note} | {marker}" if note else marker
    return registration, created


def _ensure_farm(
    db,
    *,
    user: User,
    registration: RegistrationRequest,
    farm_name: str,
) -> tuple[Farm, bool]:
    farm = db.query(Farm).filter(Farm.user_id == user.id).order_by(Farm.id.asc()).first()
    created = False
    if not farm:
        farm = Farm(
            user_id=user.id,
            farm_name=_clean(registration.farm_name) or farm_name,
            location=_clean(registration.location) or DEFAULT_LOCATION,
            gps_lat=registration.gps_lat,
            gps_lng=registration.gps_lng,
            location_source=registration.location_source or "simulation",
            location_updated_at=datetime.utcnow()
            if registration.gps_lat is not None and registration.gps_lng is not None
            else None,
            soil_type=_clean(registration.soil_type) or DEFAULT_SOIL_TYPE,
            total_surface=_safe_float(registration.total_surface, DEFAULT_TOTAL_SURFACE),
        )
        db.add(farm)
        db.flush()
        created = True
    else:
        farm.farm_name = farm.farm_name or _clean(registration.farm_name) or farm_name
        farm.location = farm.location or _clean(registration.location) or DEFAULT_LOCATION
        farm.soil_type = farm.soil_type or _clean(registration.soil_type) or DEFAULT_SOIL_TYPE
        farm.total_surface = farm.total_surface or _safe_float(registration.total_surface, DEFAULT_TOTAL_SURFACE)
        if farm.gps_lat is None:
            farm.gps_lat = registration.gps_lat
        if farm.gps_lng is None:
            farm.gps_lng = registration.gps_lng
    return farm, created


def _ensure_zones(db, *, farm: Farm, registration: RegistrationRequest) -> tuple[list[Zone], int]:
    requested_zones = _registration_payload_zones(registration)
    existing = {
        _clean(zone.name).lower(): zone
        for zone in db.query(Zone).filter(Zone.farm_id == farm.id).order_by(Zone.id.asc()).all()
    }
    created = 0

    for index, payload in enumerate(requested_zones):
        name = _clean(payload.get("name")) or f"Zone {_node_suffix(index)}"
        key = name.lower()
        if key in existing:
            zone = existing[key]
            zone.is_active = True
            zone.deleted_at = None
            zone.culture_type = zone.culture_type or _clean(payload.get("culture")) or "tomate"
            zone.surface = zone.surface or _safe_float(payload.get("surface"), None)
            continue
        zone = Zone(
            farm_id=farm.id,
            name=name,
            culture_type=_clean(payload.get("culture")) or "tomate",
            surface=_safe_float(payload.get("surface"), None),
            soil_type_override=None,
            gps_lat=farm.gps_lat,
            gps_lng=farm.gps_lng,
            is_active=True,
            deleted_at=None,
        )
        db.add(zone)
        db.flush()
        existing[key] = zone
        created += 1

    zones = (
        db.query(Zone)
        .filter(Zone.farm_id == farm.id, Zone.is_active == True)  # noqa: E712
        .order_by(Zone.id.asc())
        .all()
    )
    return zones, created


def _ensure_nodes(db, *, user: User, zones: list[Zone]) -> tuple[list[Node], int]:
    nodes: list[Node] = []
    created = 0
    for index, zone in enumerate(zones):
        node = db.query(Node).filter(Node.zone_id == zone.id).order_by(Node.id.asc()).first()
        if not node:
            node = Node(
                zone_id=zone.id,
                node_id=f"SIM_U{user.id}_Z{zone.id}_{_node_suffix(index)}",
                name=f"Node {zone.name or zone.id}",
                status="active",
                battery_level=95,
            )
            db.add(node)
            db.flush()
            created += 1
        else:
            node.status = "active"
            node.battery_level = node.battery_level or 95
        nodes.append(node)
    return nodes, created


def _sensor_values(rng: random.Random, index: int, cycle: int) -> dict:
    phase = (index + 1) * 0.35 + cycle * 0.12
    temp_air = 24.5 + index * 0.7 + rng.uniform(-0.6, 0.6) + phase
    hum_air = 62.0 - index * 1.5 + rng.uniform(-2.0, 2.0)
    hum_sol = 54.0 + index * 2.0 + rng.uniform(-2.5, 2.5)
    temp_sol = temp_air - rng.uniform(1.2, 2.0)
    ec_sol = 1.35 + index * 0.08 + rng.uniform(-0.08, 0.08)
    light_lux = 28000.0 + index * 3500.0 + rng.uniform(-1800.0, 1800.0)
    air_quality_ppm = 420.0 + index * 18.0 + rng.uniform(-16.0, 16.0)
    return {
        "temp_air": round(temp_air, 2),
        "hum_air": round(max(20.0, min(95.0, hum_air)), 2),
        "hum_sol": round(max(10.0, min(95.0, hum_sol)), 2),
        "temp_sol": round(temp_sol, 2),
        "ec_sol": round(max(0.2, min(5.0, ec_sol)), 3),
        "light_lux": round(max(1000.0, light_lux), 1),
        "air_quality_ppm": round(max(250.0, air_quality_ppm), 1),
    }


def _insert_measurements(
    db,
    *,
    zones: list[Zone],
    nodes: list[Node],
    cycles: int,
    interval: int,
    live: bool,
    seed: int,
    analyze: bool,
    dry_run: bool,
) -> list[int]:
    rng = random.Random(seed)
    measurement_ids: list[int] = []
    total_cycles = max(1, cycles)
    interval = max(1, interval)

    for cycle in range(total_cycles):
        now = datetime.utcnow() if live else datetime.utcnow() - timedelta(seconds=(total_cycles - cycle - 1) * interval)
        cycle_ids: list[int] = []
        for index, (zone, node) in enumerate(zip(zones, nodes)):
            values = _sensor_values(rng, index, cycle)
            measurement = Measurement(
                zone_id=zone.id,
                node_id=node.node_id,
                timestamp=now,
                **values,
            )
            db.add(measurement)
            db.flush()
            measurement_ids.append(measurement.id)
            cycle_ids.append(measurement.id)

        if live and not dry_run:
            db.commit()

        if live and analyze and not dry_run and cycle_ids:
            from app.services.ai_service import run_ai_analysis

            for measurement_id in cycle_ids:
                run_ai_analysis(measurement_id)

        if live and cycle < total_cycles - 1:
            print(f"[LIVE] cycle={cycle + 1}/{total_cycles} measurements={len(zones)}")
            time.sleep(interval)

    return measurement_ids


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Active/provisionne un farmer par email/registration id et ajoute une simulation capteurs."
    )
    parser.add_argument("--email", default=DEFAULT_EMAIL, help="Email farmer cible")
    parser.add_argument("--registration-id", type=int, default=0, help="ID demande inscription si disponible")
    parser.add_argument("--password", default=DEFAULT_PASSWORD, help="Mot de passe seulement si aucun compte n existe")
    parser.add_argument("--farm-name", default=DEFAULT_FARM_NAME, help="Nom ferme si creation necessaire")
    parser.add_argument("--cycles", type=int, default=6, help="Nombre de cycles mesures")
    parser.add_argument("--interval", type=int, default=10, help="Intervalle secondes entre mesures")
    parser.add_argument("--seed", type=int, default=42, help="Graine simulation")
    parser.add_argument("--live", action="store_true", help="Attend vraiment entre les cycles")
    parser.add_argument("--analyze", action="store_true", help="Declenche predictions/alertes IA")
    parser.add_argument("--dry-run", action="store_true", help="Teste sans commit final durable")
    args = parser.parse_args()

    email = _normalize_email(args.email)
    if not email:
        raise SystemExit("Email obligatoire.")

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        registration = _find_registration(
            db,
            email=email,
            registration_id=int(args.registration_id or 0) or None,
        )
        if args.registration_id and not registration:
            raise SystemExit(f"Registration id introuvable: {args.registration_id}")

        user, user_created = _ensure_user(
            db,
            email=email,
            registration=registration,
            password=args.password,
        )
        registration, registration_created = _ensure_registration(
            db,
            registration=registration,
            user=user,
            email=email,
            password=args.password,
            farm_name=args.farm_name,
        )
        farm, farm_created = _ensure_farm(
            db,
            user=user,
            registration=registration,
            farm_name=args.farm_name,
        )
        zones, zones_created = _ensure_zones(db, farm=farm, registration=registration)
        nodes, nodes_created = _ensure_nodes(db, user=user, zones=zones)

        measurement_ids = _insert_measurements(
            db,
            zones=zones,
            nodes=nodes,
            cycles=max(1, int(args.cycles)),
            interval=max(1, int(args.interval)),
            live=bool(args.live),
            seed=int(args.seed),
            analyze=bool(args.analyze),
            dry_run=bool(args.dry_run),
        )

        if args.dry_run:
            db.rollback()
            print("DRY_RUN_OK")
        else:
            db.commit()
            if args.analyze and not args.live and measurement_ids:
                from app.services.ai_service import run_ai_analysis

                for measurement_id in measurement_ids:
                    run_ai_analysis(measurement_id)
            print("SIMULATION_FARMER_READY")

        password_info = args.password if user_created and registration_created else "mot_de_passe_existant_conserve"
        print(f"email={email}")
        print(f"password={password_info}")
        print(f"registration_id={registration.id} status={registration.status}")
        print(f"user_id={user.id} role={user.role} account_status={user.account_status}")
        print(f"farm_id={farm.id} farm_name={farm.farm_name}")
        print(f"user_created={user_created} registration_created={registration_created} farm_created={farm_created}")
        print(f"zones_created={zones_created} nodes_created={nodes_created} measurements_created={len(measurement_ids)}")
        for zone, node in zip(zones, nodes):
            print(f"zone_id={zone.id} zone={zone.name} culture={zone.culture_type} node={node.node_id}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
