from __future__ import annotations

import argparse
import time
from datetime import datetime

from app.database import SessionLocal
from app.models import Farm, Measurement, Node, User, Zone


DEFAULT_EMAIL = "roudaynasleimi7@gmail.com"


def _prepare_farm_nodes(db, email: str):
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise RuntimeError(f"Utilisateur introuvable: {email}")

    farm = db.query(Farm).filter(Farm.user_id == user.id).first()
    if not farm:
        raise RuntimeError(f"Ferme introuvable pour: {email}")

    zones = db.query(Zone).filter(Zone.farm_id == farm.id, Zone.is_active == True).order_by(Zone.id.asc()).all()  # noqa: E712
    if not zones:
        raise RuntimeError(f"Aucune zone active trouvee pour {farm.farm_name}")

    zone_nodes = []
    for index, zone in enumerate(zones, start=1):
        node = db.query(Node).filter(Node.zone_id == zone.id).first()
        if not node:
            node = Node(
                zone_id=zone.id,
                node_id=f"SIM_{farm.id}_{zone.id}_{index:02d}",
                name=f"Node {zone.name or zone.id}",
                status="active",
                battery_level=88,
            )
            db.add(node)
            db.flush()
        zone_nodes.append((zone, node))

    if len(zone_nodes) < 2:
        raise RuntimeError("Il faut au moins 2 zones/noeuds pour une simulation de panne partielle.")

    db.commit()
    return farm, zone_nodes


def run(email: str, cycles: int, interval: int):
    templates = [
        dict(temp_air=24.8, hum_air=58, hum_sol=44, temp_sol=23.6, ec_sol=1.30, light_lux=11850, air_quality_ppm=412),
        dict(temp_air=25.4, hum_air=57, hum_sol=45, temp_sol=24.1, ec_sol=1.33, light_lux=12320, air_quality_ppm=420),
        dict(temp_air=24.2, hum_air=59, hum_sol=43, temp_sol=23.2, ec_sol=1.28, light_lux=11540, air_quality_ppm=408),
    ]

    db = SessionLocal()
    try:
        farm, zone_nodes = _prepare_farm_nodes(db, email)
        offline_zone, offline_node = zone_nodes[0]
        online_targets = zone_nodes[1:]

        offline_node.status = "error"
        if offline_node.battery_level is None or offline_node.battery_level > 15:
            offline_node.battery_level = 12

        for _, node in online_targets:
            node.status = "active"
            if node.battery_level is None or node.battery_level < 30:
                node.battery_level = 84
        db.commit()

        print(f"[INFO] Ferme cible: {farm.farm_name} (farm_id={farm.id})")
        print(f"[INFO] Farmer: {email}")
        print(f"[INFO] Node en panne: {offline_node.node_id} | zone={offline_zone.name or offline_zone.id}")
        print(f"[INFO] Nodes actifs: {len(online_targets)}")

        for cycle in range(1, cycles + 1):
            now = datetime.utcnow()
            for idx, (zone, node) in enumerate(online_targets):
                values = templates[(cycle + idx) % len(templates)]
                db.add(
                    Measurement(
                        zone_id=zone.id,
                        node_id=node.node_id,
                        timestamp=now,
                        **values,
                    )
                )
            db.commit()
            print(f"[OK] Cycle {cycle}/{cycles} a {now.isoformat()}Z")
            if cycle < cycles:
                time.sleep(interval)

        print("[DONE] Simulation partielle terminee (1 node panne, autres actifs).")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Simulation Roudayna: panne partielle (1 node KO, autres OK)")
    parser.add_argument("--email", default=DEFAULT_EMAIL, help="Email farmer cible")
    parser.add_argument("--cycles", type=int, default=12, help="Nombre de cycles")
    parser.add_argument("--interval", type=int, default=10, help="Intervalle entre cycles (secondes)")
    args = parser.parse_args()

    run(
        email=str(args.email or "").strip() or DEFAULT_EMAIL,
        cycles=max(1, int(args.cycles)),
        interval=max(1, int(args.interval)),
    )


if __name__ == "__main__":
    main()
