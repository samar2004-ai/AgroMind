"""
Multi-farmers demo simulation for AgroMind admin dashboard.

What this script prepares:
- Several farmer accounts
- One farm per farmer (with GPS coordinates)
- Two zones per farm
- Nodes installed in each zone
- Recent measurements for active nodes
- Some offline/error nodes to simulate technical issues
- Pending service requests
- Technical alerts (sensor_status) for offline/error nodes

Optional:
- Live ticks mode to keep inserting fresh measurements in intervals.
"""

from __future__ import annotations

import argparse
import random
import time
from datetime import datetime, timedelta

from sqlalchemy import and_

from app.database import Base, SessionLocal, engine
from app.models import Alert, Farm, Measurement, Node, ServiceRequest, User, Zone
from app.security import hash_password

SIM_PASSWORD = "Farmer123456"
OFFLINE_AFTER_HOURS = 2

FARM_TEMPLATES = [
    {"farm_name": "Ferme Sim Tunis", "location": "Tunis", "gps_lat": 36.8065, "gps_lng": 10.1815, "soil_type": "Argileux", "total_surface": 8.0},
    {"farm_name": "Ferme Sim Sousse", "location": "Sousse", "gps_lat": 35.8256, "gps_lng": 10.6084, "soil_type": "Limoneux", "total_surface": 12.0},
    {"farm_name": "Ferme Sim Sfax", "location": "Sfax", "gps_lat": 34.7406, "gps_lng": 10.7603, "soil_type": "Sableux", "total_surface": 10.0},
    {"farm_name": "Ferme Sim Kairouan", "location": "Kairouan", "gps_lat": 35.6781, "gps_lng": 10.0963, "soil_type": "Limono-argileux", "total_surface": 14.0},
    {"farm_name": "Ferme Sim Bizerte", "location": "Bizerte", "gps_lat": 37.2744, "gps_lng": 9.8739, "soil_type": "Argilo-limoneux", "total_surface": 9.5},
]

ZONE_TEMPLATES = [
    {"name": "Zone A", "culture_type": "tomate", "surface": 3.0},
    {"name": "Zone B", "culture_type": "olive", "surface": 3.0},
]


def _measurement_payload(base: str = "normal") -> dict:
    if base == "stress":
        return {
            "temp_air": round(random.uniform(34.0, 41.0), 2),
            "hum_air": round(random.uniform(20.0, 45.0), 2),
            "hum_sol": round(random.uniform(12.0, 30.0), 2),
            "temp_sol": round(random.uniform(28.0, 36.0), 2),
            "ec_sol": round(random.uniform(1.8, 2.9), 2),
            "light_lux": round(random.uniform(45000, 90000), 2),
            "air_quality_ppm": round(random.uniform(700, 1400), 2),
        }
    return {
        "temp_air": round(random.uniform(22.0, 30.0), 2),
        "hum_air": round(random.uniform(45.0, 70.0), 2),
        "hum_sol": round(random.uniform(35.0, 65.0), 2),
        "temp_sol": round(random.uniform(18.0, 27.0), 2),
        "ec_sol": round(random.uniform(0.9, 1.8), 2),
        "light_lux": round(random.uniform(18000, 65000), 2),
        "air_quality_ppm": round(random.uniform(380, 780), 2),
    }


def _upsert_farmer(db, idx: int, template: dict) -> tuple[User, Farm]:
    email = f"simfarmer{idx}@agromind.tn"
    first_name = f"Sim{idx}"
    last_name = "Farmer"

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            first_name=first_name,
            last_name=last_name,
            hashed_password=hash_password(SIM_PASSWORD),
            role="farmer",
            phone=None,
        )
        db.add(user)
        db.flush()
    else:
        user.first_name = user.first_name or first_name
        user.last_name = user.last_name or last_name
        user.role = "farmer"

    farm = db.query(Farm).filter(Farm.user_id == user.id).first()
    if not farm:
        farm = Farm(
            user_id=user.id,
            farm_name=template["farm_name"],
            location=template["location"],
            gps_lat=template["gps_lat"],
            gps_lng=template["gps_lng"],
            location_source="simulation",
            location_updated_at=datetime.utcnow(),
            soil_type=template["soil_type"],
            total_surface=template["total_surface"],
        )
        db.add(farm)
        db.flush()
    else:
        farm.farm_name = template["farm_name"]
        farm.location = template["location"]
        farm.gps_lat = template["gps_lat"]
        farm.gps_lng = template["gps_lng"]
        farm.location_source = "simulation"
        farm.location_updated_at = datetime.utcnow()
        farm.soil_type = template["soil_type"]
        farm.total_surface = template["total_surface"]

    return user, farm


def _upsert_zone(db, farm: Farm, zone_template: dict) -> Zone:
    zone = (
        db.query(Zone)
        .filter(
            Zone.farm_id == farm.id,
            Zone.name == zone_template["name"],
            Zone.is_active == True,  # noqa: E712
        )
        .first()
    )
    if not zone:
        zone = Zone(
            farm_id=farm.id,
            name=zone_template["name"],
            culture_type=zone_template["culture_type"],
            surface=zone_template["surface"],
            soil_type_override=None,
            gps_lat=farm.gps_lat,
            gps_lng=farm.gps_lng,
            is_active=True,
            deleted_at=None,
        )
        db.add(zone)
        db.flush()
    else:
        zone.culture_type = zone_template["culture_type"]
        zone.surface = zone_template["surface"]
        zone.is_active = True
        zone.deleted_at = None
        if zone.gps_lat is None:
            zone.gps_lat = farm.gps_lat
        if zone.gps_lng is None:
            zone.gps_lng = farm.gps_lng
    return zone


def _upsert_node(db, zone: Zone, node_id: str, *, status: str = "active") -> Node:
    node = db.query(Node).filter(Node.node_id == node_id).first()
    if not node:
        node = Node(
            zone_id=zone.id,
            node_id=node_id,
            name=node_id,
            status=status,
            battery_level=round(random.uniform(40, 96)),
        )
        db.add(node)
        db.flush()
    else:
        node.zone_id = zone.id
        node.name = node.name or node_id
        node.status = status
        if node.battery_level is None:
            node.battery_level = round(random.uniform(40, 96))
    return node


def _create_measurement(db, node: Node, *, ts: datetime, profile: str = "normal") -> Measurement:
    payload = _measurement_payload(profile)
    measurement = Measurement(
        zone_id=node.zone_id,
        node_id=node.node_id,
        temp_air=payload["temp_air"],
        hum_air=payload["hum_air"],
        hum_sol=payload["hum_sol"],
        temp_sol=payload["temp_sol"],
        ec_sol=payload["ec_sol"],
        light_lux=payload["light_lux"],
        air_quality_ppm=payload["air_quality_ppm"],
        timestamp=ts,
    )
    db.add(measurement)
    db.flush()
    return measurement


def _ensure_technical_alert(db, node: Node, measurement: Measurement):
    exists = (
        db.query(Alert)
        .filter(
            Alert.node_id == node.node_id,
            Alert.parameter == "sensor_status",
            Alert.issue == "Sensor offline",
            Alert.resolved_at == None,  # noqa: E711
        )
        .first()
    )
    if exists:
        return

    db.add(
        Alert(
            zone_id=node.zone_id,
            node_id=node.node_id,
            measurement_id=measurement.id,
            parameter="sensor_status",
            issue="Sensor offline",
            action="Verifier alimentation et communication du noeud.",
            criticality="high",
            created_at=datetime.utcnow(),
            resolved_at=None,
        )
    )


def _refresh_sim_pending_requests(db, farmer_ids: list[int], farm_ids: list[int], zone_ids: list[int]):
    (
        db.query(ServiceRequest)
        .filter(ServiceRequest.title.like("[SIM]%"))
        .delete(synchronize_session=False)
    )

    request_types = ["maintenance_node", "extension_zone", "modification_zone", "reduction_zone"]
    titles = [
        "[SIM] Maintenance preventive capteur",
        "[SIM] Ajout zone culture",
        "[SIM] Modification parametres zone",
        "[SIM] Reduction surface zone",
    ]

    for i in range(8):
        farmer_id = random.choice(farmer_ids)
        farm_id = random.choice(farm_ids)
        zone_id = random.choice(zone_ids) if zone_ids else None
        req_type = request_types[i % len(request_types)]
        title = titles[i % len(titles)]
        priority = "high" if req_type == "maintenance_node" else ("medium" if req_type in {"extension_zone", "modification_zone"} else "low")

        db.add(
            ServiceRequest(
                type=req_type,
                status="pending",
                farmer_id=farmer_id,
                farm_id=farm_id,
                zone_id=zone_id,
                node_id=None,
                title=title,
                description="Demande simulation admin multi-farmers",
                priority=priority,
                payload_json={"simulated": True, "batch": "multi_farmers"},
                admin_note=None,
                created_at=datetime.utcnow() - timedelta(minutes=random.randint(2, 120)),
                updated_at=datetime.utcnow(),
                closed_at=None,
            )
        )


def bootstrap_simulation(farmers: int = 4):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        now = datetime.utcnow()
        offline_ts = now - timedelta(hours=OFFLINE_AFTER_HOURS + 1)

        all_nodes: list[Node] = []
        farmer_ids: list[int] = []
        farm_ids: list[int] = []
        zone_ids: list[int] = []
        offline_nodes: list[str] = []

        for idx in range(1, farmers + 1):
            template = FARM_TEMPLATES[(idx - 1) % len(FARM_TEMPLATES)]
            user, farm = _upsert_farmer(db, idx, template)
            farmer_ids.append(user.id)
            farm_ids.append(farm.id)

            for zone_idx, zone_template in enumerate(ZONE_TEMPLATES, start=1):
                zone = _upsert_zone(db, farm, zone_template)
                zone_ids.append(zone.id)

                for node_num in range(1, 3):
                    zone_letter = "A" if zone_idx == 1 else "B"
                    node_id = f"SIM_F{idx:02d}_Z{zone_letter}_{node_num:02d}"
                    node_status = "active"

                    # Simulate one faulty node per 2 farms.
                    is_offline_node = (idx % 2 == 0 and zone_idx == 2 and node_num == 2)
                    is_error_node = (idx % 3 == 0 and zone_idx == 1 and node_num == 1)
                    if is_offline_node:
                        node_status = "inactive"
                    if is_error_node:
                        node_status = "error"

                    node = _upsert_node(db, zone, node_id, status=node_status)
                    all_nodes.append(node)

                    if is_offline_node:
                        m = _create_measurement(db, node, ts=offline_ts, profile="stress")
                        _ensure_technical_alert(db, node, m)
                        offline_nodes.append(node.node_id)
                    else:
                        profile = "stress" if is_error_node else "normal"
                        _create_measurement(db, node, ts=now, profile=profile)
                        # Resolve any old unresolved technical alert if node is now online in simulation.
                        (
                            db.query(Alert)
                            .filter(
                                Alert.node_id == node.node_id,
                                Alert.parameter == "sensor_status",
                                Alert.issue == "Sensor offline",
                                Alert.resolved_at == None,  # noqa: E711
                            )
                            .update({Alert.resolved_at: now}, synchronize_session=False)
                        )

        _refresh_sim_pending_requests(db, farmer_ids, farm_ids, zone_ids)
        db.commit()

        print("SIMULATION_READY")
        print(f"farmers={len(farmer_ids)} farms={len(set(farm_ids))} zones={len(set(zone_ids))} nodes={len(all_nodes)}")
        print(f"offline_nodes={len(offline_nodes)} list={offline_nodes}")
        print("credentials_pattern=simfarmer{N}@agromind.tn / Farmer123456")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def run_live_ticks(ticks: int, interval_sec: int):
    if ticks <= 0:
        return
    db = SessionLocal()
    try:
        print(f"LIVE_TICKS_START ticks={ticks} interval={interval_sec}s")
        for i in range(1, ticks + 1):
            now = datetime.utcnow()
            nodes = db.query(Node).filter(Node.node_id.like("SIM_%")).all()
            for node in nodes:
                if (node.status or "").lower() in {"inactive"}:
                    continue
                profile = "stress" if (node.status or "").lower() == "error" else "normal"
                _create_measurement(db, node, ts=now, profile=profile)

            db.commit()
            print(f"LIVE_TICK {i}/{ticks} ok")
            time.sleep(interval_sec)
        print("LIVE_TICKS_DONE")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Prepare multi-farmers simulation dataset")
    parser.add_argument("--farmers", type=int, default=4, help="Number of simulated farmers")
    parser.add_argument("--live-ticks", type=int, default=0, help="Optional number of live measurement ticks")
    parser.add_argument("--interval", type=int, default=5, help="Interval between live ticks (seconds)")
    args = parser.parse_args()

    bootstrap_simulation(farmers=max(1, args.farmers))
    run_live_ticks(ticks=max(0, args.live_ticks), interval_sec=max(1, args.interval))


if __name__ == "__main__":
    main()
