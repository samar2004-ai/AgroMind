"""Prepare a targeted May monthly-report demo for OnePeace.

Default mode is dry-run. Add --apply to write rows.

The script only targets the farmer/farm selected by email + farm name. It creates
historical May measurements, predictions, resolved alerts, and monthly water
counters so the monthly report can be demonstrated without touching other users.
"""

from __future__ import annotations

import argparse
import random
import re
from collections import Counter
from datetime import datetime, timedelta

from app.database import SessionLocal
from app.models import Alert, Farm, Measurement, MonthlyWaterEntry, Node, Prediction, User, Zone


DEFAULT_EMAIL = "samarbenabderrahmen@gmail.com"
DEFAULT_FARM_NAME = "OnePeace"
DEFAULT_MONTH = "2026-05"


def _norm(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(value or "").lower())


def _month_bounds(month_key: str) -> tuple[datetime, datetime]:
    start = datetime.strptime(month_key, "%Y-%m")
    if start.month == 12:
        return start, start.replace(year=start.year + 1, month=1)
    return start, start.replace(month=start.month + 1)


def _pick_farm(db, email: str, farm_name: str) -> tuple[User, Farm]:
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise SystemExit(f"Utilisateur introuvable: {email}")

    farms = db.query(Farm).filter(Farm.user_id == user.id).order_by(Farm.id.asc()).all()
    if not farms:
        raise SystemExit(f"Aucune ferme trouvee pour: {email}")

    wanted_names = {_norm(farm_name)}
    if "onepeace" in wanted_names:
        wanted_names.add("onespeace")
    if "onespeace" in wanted_names:
        wanted_names.add("onepeace")
    farm = next((item for item in farms if _norm(item.farm_name) in wanted_names), None)
    if farm is None and len(farms) == 1:
        farm = farms[0]
    if farm is None:
        available = ", ".join(f"{item.farm_name}(id={item.id})" for item in farms)
        raise SystemExit(f"Ferme cible introuvable: {farm_name}. Disponibles: {available}")
    return user, farm


def _active_zones(db, farm_id: int) -> list[Zone]:
    zones = (
        db.query(Zone)
        .filter(Zone.farm_id == farm_id, Zone.is_active == True)  # noqa: E712
        .order_by(Zone.id.asc())
        .all()
    )
    if not zones:
        raise SystemExit(f"Aucune zone active pour farm_id={farm_id}")
    return zones


def _node_id_for_zone(db, zone_id: int) -> str | None:
    node = db.query(Node).filter(Node.zone_id == zone_id).order_by(Node.id.asc()).first()
    return node.node_id if node else None


def _scenario_for_day(day: int) -> str:
    if day <= 7:
        return "normal"
    if day <= 13:
        return "secheresse"
    if day <= 19:
        return "chaleur"
    if day <= 25:
        return "mildiou"
    return "reprise"


def _status_score(scenario: str, rng: random.Random) -> tuple[str, int]:
    if scenario == "normal":
        return "NORMAL", rng.randint(84, 92)
    if scenario == "secheresse":
        return "WARNING", rng.randint(55, 67)
    if scenario == "chaleur":
        return "CRITICAL", rng.randint(34, 48)
    if scenario == "mildiou":
        return "WARNING", rng.randint(47, 61)
    return "NORMAL", rng.randint(75, 84)


def _values_for_scenario(scenario: str, rng: random.Random, zone_index: int) -> dict[str, float]:
    shift = (zone_index % 3) * 0.7
    if scenario == "normal":
        return {
            "temp_air": rng.uniform(23.5, 28.2) + shift,
            "hum_air": rng.uniform(55, 68),
            "hum_sol": rng.uniform(44, 58),
            "temp_sol": rng.uniform(21, 25),
            "ec_sol": rng.uniform(1.0, 1.7),
            "light_lux": rng.uniform(18000, 46000),
            "air_quality_ppm": rng.uniform(430, 620),
        }
    if scenario == "secheresse":
        return {
            "temp_air": rng.uniform(31, 36) + shift,
            "hum_air": rng.uniform(28, 39),
            "hum_sol": rng.uniform(15, 28),
            "temp_sol": rng.uniform(27, 31),
            "ec_sol": rng.uniform(1.7, 2.4),
            "light_lux": rng.uniform(52000, 76000),
            "air_quality_ppm": rng.uniform(580, 780),
        }
    if scenario == "chaleur":
        return {
            "temp_air": rng.uniform(38, 44) + shift,
            "hum_air": rng.uniform(18, 30),
            "hum_sol": rng.uniform(12, 22),
            "temp_sol": rng.uniform(31, 36),
            "ec_sol": rng.uniform(2.3, 3.2),
            "light_lux": rng.uniform(78000, 105000),
            "air_quality_ppm": rng.uniform(900, 1300),
        }
    if scenario == "mildiou":
        return {
            "temp_air": rng.uniform(20, 24) + (shift * 0.2),
            "hum_air": rng.uniform(82, 95),
            "hum_sol": rng.uniform(70, 88),
            "temp_sol": rng.uniform(18, 22),
            "ec_sol": rng.uniform(1.4, 2.0),
            "light_lux": rng.uniform(7000, 16000),
            "air_quality_ppm": rng.uniform(550, 780),
        }
    return {
        "temp_air": rng.uniform(25, 30) + (shift * 0.5),
        "hum_air": rng.uniform(48, 62),
        "hum_sol": rng.uniform(35, 49),
        "temp_sol": rng.uniform(22, 26),
        "ec_sol": rng.uniform(1.2, 1.9),
        "light_lux": rng.uniform(24000, 52000),
        "air_quality_ppm": rng.uniform(450, 700),
    }


def _alert_templates(scenario: str) -> list[dict[str, str]]:
    if scenario == "secheresse":
        return [
            {
                "parameter": "soilHumidity",
                "issue": "Humidite du sol trop basse",
                "action": "Augmenter l'irrigation en deux apports courts et recontroler l'humidite du sol",
                "criticality": "high",
            }
        ]
    if scenario == "chaleur":
        return [
            {
                "parameter": "temperature",
                "issue": "Temperature critique",
                "action": "Arroser tot le matin ou en fin de journee et installer un ombrage temporaire",
                "criticality": "high",
            },
            {
                "parameter": "airQualityPPM",
                "issue": "Qualite de l'air degradee",
                "action": "Eloigner les sources de fumee ou poussiere et verifier le capteur MQ135",
                "criticality": "medium",
            },
        ]
    if scenario == "mildiou":
        return [
            {
                "parameter": "mildiou",
                "issue": "Risque de mildiou favorise par humidite elevee",
                "action": "Reduire l'humidite autour des feuilles et lancer un controle foliaire preventif",
                "criticality": "high",
            },
            {
                "parameter": "soilEC",
                "issue": "Conductivite du sol a surveiller",
                "action": "Verifier la fertigation et eviter les apports excessifs d'engrais",
                "criticality": "medium",
            },
        ]
    return []


def _prediction_advice(scenario: str, score: int, marker: str) -> str:
    if scenario == "normal":
        body = "Zone stable; continuer la surveillance reguliere"
        resources = "RES_IRRIGATION_CANCELLED=1; RES_WATER_SAVED_L=18; RES_FERTILIZER_ALERT=0"
    elif scenario == "secheresse":
        body = "[soilHumidity] Augmenter l'irrigation controlee; surveiller la reprise du sol"
        resources = "RES_IRRIGATION_CANCELLED=0; RES_WATER_SAVED_L=0; RES_FERTILIZER_ALERT=0"
    elif scenario == "chaleur":
        body = "[temperature] Reduire le stress thermique par ombrage et arrosage matin/soir"
        resources = "RES_IRRIGATION_CANCELLED=0; RES_WATER_SAVED_L=0; RES_FERTILIZER_ALERT=0"
    elif scenario == "mildiou":
        body = "MALADIES: mildiou(high); [humidity] Eviter l'arrosage nocturne et aerer les plants"
        resources = "RES_IRRIGATION_CANCELLED=0; RES_WATER_SAVED_L=0; RES_FERTILIZER_ALERT=1"
    else:
        body = "Reprise progressive; maintenir une irrigation moderee"
        resources = "RES_IRRIGATION_CANCELLED=1; RES_WATER_SAVED_L=12; RES_FERTILIZER_ALERT=0"
    return f"score={score}; {body}; {resources}; {marker}"[:500]


def _upsert_water(db, scope_type: str, scope_id: int, month: str, start: float, end: float, added: float) -> None:
    entry = (
        db.query(MonthlyWaterEntry)
        .filter(
            MonthlyWaterEntry.scope_type == scope_type,
            MonthlyWaterEntry.scope_id == scope_id,
            MonthlyWaterEntry.month == month,
        )
        .first()
    )
    if entry is None:
        entry = MonthlyWaterEntry(scope_type=scope_type, scope_id=scope_id, month=month)
        db.add(entry)
    entry.start_level = start
    entry.end_level = end
    entry.added_volume = added


def _delete_previous_demo(db, zone_ids: list[int], month_start: datetime, month_end: datetime, marker: str) -> int:
    rows = (
        db.query(Prediction.measurement_id)
        .join(Measurement, Measurement.id == Prediction.measurement_id)
        .filter(
            Measurement.zone_id.in_(zone_ids),
            Measurement.timestamp >= month_start,
            Measurement.timestamp < month_end,
            Prediction.advice.contains(marker),
        )
        .all()
    )
    measurement_ids = sorted({int(row[0]) for row in rows if row[0]})
    if not measurement_ids:
        return 0

    db.query(Alert).filter(Alert.measurement_id.in_(measurement_ids)).delete(synchronize_session=False)
    db.query(Prediction).filter(Prediction.measurement_id.in_(measurement_ids)).delete(synchronize_session=False)
    db.query(Measurement).filter(Measurement.id.in_(measurement_ids)).delete(synchronize_session=False)
    return len(measurement_ids)


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare OnePeace May report demo data")
    parser.add_argument("--email", default=DEFAULT_EMAIL)
    parser.add_argument("--farm-name", default=DEFAULT_FARM_NAME)
    parser.add_argument("--month", default=DEFAULT_MONTH)
    parser.add_argument("--seed", type=int, default=202605)
    parser.add_argument("--apply", action="store_true", help="Write to DB. Without this flag, dry-run only.")
    parser.add_argument("--replace-demo", action="store_true", help="Replace only previous rows generated by this script.")
    args = parser.parse_args()

    month_start, month_end = _month_bounds(args.month)
    rng = random.Random(int(args.seed))
    db = SessionLocal()
    try:
        user, farm = _pick_farm(db, str(args.email).strip().lower(), str(args.farm_name).strip())
        zones = _active_zones(db, farm.id)
        zone_ids = [int(zone.id) for zone in zones]
        marker = f"DEMO_MONTHLY_BACKFILL:{args.month}:farm={farm.id}:user={user.id}"

        existing_demo = (
            db.query(Prediction)
            .join(Measurement, Measurement.id == Prediction.measurement_id)
            .filter(
                Measurement.zone_id.in_(zone_ids),
                Measurement.timestamp >= month_start,
                Measurement.timestamp < month_end,
                Prediction.advice.contains(marker),
            )
            .count()
        )
        if existing_demo and not args.replace_demo:
            raise SystemExit(
                f"Demo deja presente ({existing_demo} predictions). "
                "Relance avec --replace-demo si tu veux la regenerer."
            )

        deleted_measurements = 0
        if args.replace_demo:
            deleted_measurements = _delete_previous_demo(db, zone_ids, month_start, month_end, marker)

        inserted_measurements = 0
        inserted_predictions = 0
        inserted_alerts = 0
        statuses = Counter()
        alert_params = Counter()
        node_by_zone = {int(zone.id): _node_id_for_zone(db, int(zone.id)) for zone in zones}

        for zone_index, zone in enumerate(zones, start=1):
            node_id = node_by_zone[int(zone.id)]
            for day in range(1, (month_end - month_start).days + 1):
                scenario = _scenario_for_day(day)
                for hour in (8, 18):
                    ts = month_start.replace(day=day, hour=hour, minute=(zone_index * 7) % 60)
                    values = _values_for_scenario(scenario, rng, zone_index)
                    measurement = Measurement(
                        zone_id=int(zone.id),
                        node_id=node_id,
                        timestamp=ts,
                        temp_air=round(values["temp_air"], 2),
                        hum_air=round(values["hum_air"], 2),
                        hum_sol=round(values["hum_sol"], 2),
                        temp_sol=round(values["temp_sol"], 2),
                        ec_sol=round(values["ec_sol"], 3),
                        light_lux=round(values["light_lux"], 1),
                        air_quality_ppm=round(values["air_quality_ppm"], 1),
                        air_gas_ppm=round(values["air_quality_ppm"], 1),
                        mq135_raw=round(values["air_quality_ppm"] * 1.35, 1),
                    )
                    db.add(measurement)
                    db.flush()
                    inserted_measurements += 1

                    status, score = _status_score(scenario, rng)
                    statuses[status] += 1
                    db.add(
                        Prediction(
                            measurement_id=int(measurement.id),
                            type="zone_health",
                            result=status,
                            confidence=0.95 if status == "NORMAL" else 0.88 if status == "WARNING" else 0.8,
                            advice=_prediction_advice(scenario, score, marker),
                            timestamp=ts + timedelta(minutes=2),
                        )
                    )
                    inserted_predictions += 1

                    if hour == 8 and day % 2 == 0:
                        for template in _alert_templates(scenario):
                            created_at = ts + timedelta(minutes=3)
                            db.add(
                                Alert(
                                    zone_id=int(zone.id),
                                    node_id=node_id,
                                    measurement_id=int(measurement.id),
                                    parameter=template["parameter"],
                                    issue=template["issue"],
                                    action=template["action"],
                                    criticality=template["criticality"],
                                    created_at=created_at,
                                    resolved_at=created_at + timedelta(days=1),
                                )
                            )
                            inserted_alerts += 1
                            alert_params[template["parameter"]] += 1

        _upsert_water(db, "farm", int(farm.id), args.month, start=5000, end=2100, added=900)
        for zone in zones:
            _upsert_water(db, "zone", int(zone.id), args.month, start=1500, end=620, added=260)

        print(f"[target] user={user.email} user_id={user.id}")
        print(f"[target] farm={farm.farm_name} farm_id={farm.id}")
        print("[target] zones=" + ", ".join(f"{z.name}(id={z.id})" for z in zones))
        print(f"[month] {args.month} from {month_start.date()} to {(month_end - timedelta(days=1)).date()}")
        print(f"[cleanup] previous_demo_measurements_removed={deleted_measurements}")
        print(
            "[prepared] "
            f"measurements={inserted_measurements}, predictions={inserted_predictions}, "
            f"resolved_alerts={inserted_alerts}, water_entries={1 + len(zones)}"
        )
        print(f"[prepared] status_distribution={dict(statuses)}")
        print(f"[prepared] alert_parameters={dict(alert_params)}")

        if args.apply:
            db.commit()
            print("[done] Donnees de demo ecrites en base.")
        else:
            db.rollback()
            print("[dry-run] Aucune modification ecrite. Relance avec --apply pour appliquer.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
