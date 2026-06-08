from __future__ import annotations

import argparse
import math
import random
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Sequence

from app.database import SessionLocal
from app.models import Farm, Measurement, Node, User, Zone
from app.services.ai_rules import get_contextual_thresholds
from app.services.installation_activation_service import maybe_auto_activate_registration_on_telemetry


SCENARIOS = ("normal", "danger_progressive")


@dataclass
class ZoneContext:
    zone: Zone
    node: Node
    thresholds: dict
    state: dict
    soil_type: str


def _clip(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _safe_mid(bounds: dict | None, fallback: float) -> float:
    if not bounds:
        return fallback
    lo = bounds.get("min")
    hi = bounds.get("max")
    if lo is None and hi is None:
        return fallback
    if lo is None:
        return float(hi)
    if hi is None:
        return float(lo)
    return (float(lo) + float(hi)) / 2.0


def _split_csv(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip() for part in raw.split(",") if part.strip()]


def _zone_name_keys(name: str | None) -> set[str]:
    raw = str(name or "").strip().lower()
    if not raw:
        return set()
    keys = {raw}
    if raw.startswith("zone "):
        keys.add(raw.removeprefix("zone ").strip())
    return {key for key in keys if key}


def _normalize_zone_names(zone_names: Sequence[str] | None) -> set[str]:
    keys: set[str] = set()
    for name in zone_names or []:
        keys.update(_zone_name_keys(name))
    return keys


def _format_zone_list(zones: Sequence[Zone]) -> str:
    return ", ".join(f"{zone.name or zone.id}(id={zone.id})" for zone in zones)


def _state_from_measurement(m: Measurement | None) -> dict | None:
    if not m:
        return None
    values = {
        "temp_air": float(m.temp_air) if m.temp_air is not None else None,
        "hum_air": float(m.hum_air) if m.hum_air is not None else None,
        "hum_sol": float(m.hum_sol) if m.hum_sol is not None else None,
        "temp_sol": float(m.temp_sol) if m.temp_sol is not None else None,
        "ec_sol": float(m.ec_sol) if m.ec_sol is not None else None,
        "light_lux": float(m.light_lux) if m.light_lux is not None else None,
        "air_quality_ppm": float(m.air_quality_ppm) if m.air_quality_ppm is not None else None,
    }
    if any(v is None for v in values.values()):
        return None
    return values


def _initial_state(thresholds: dict, rng: random.Random) -> dict:
    t = _safe_mid(thresholds.get("temperature"), 24.0)
    h = _safe_mid(thresholds.get("humidity"), 60.0)
    hs = _safe_mid(thresholds.get("soilHumidity"), 50.0)
    ts = _safe_mid(thresholds.get("soilTemperature"), 22.0)
    ec = _safe_mid(thresholds.get("soilEC"), 1.3)
    light = _safe_mid(thresholds.get("light"), 28000.0)
    ppm_bounds = thresholds.get("ppm", {})
    ppm = _safe_mid(ppm_bounds, 430.0 if ppm_bounds.get("min") is not None else 500.0)

    return {
        "temp_air": t + rng.uniform(-0.6, 0.6),
        "hum_air": h + rng.uniform(-2.0, 2.0),
        "hum_sol": hs + rng.uniform(-2.0, 2.0),
        "temp_sol": ts + rng.uniform(-0.5, 0.5),
        "ec_sol": ec + rng.uniform(-0.05, 0.05),
        "light_lux": max(3000.0, light + rng.uniform(-2500.0, 2500.0)),
        "air_quality_ppm": max(300.0, ppm + rng.uniform(-15.0, 15.0)),
    }


def _smoothstep(edge0: float, edge1: float, value: float) -> float:
    if edge1 <= edge0:
        return 1.0 if value >= edge1 else 0.0
    x = _clip((value - edge0) / (edge1 - edge0), 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def _normal_target(thresholds: dict, progress: float, phase: float) -> dict:
    t_bounds = thresholds.get("temperature", {})
    h_bounds = thresholds.get("humidity", {})
    hs_bounds = thresholds.get("soilHumidity", {})
    ts_bounds = thresholds.get("soilTemperature", {})
    ec_bounds = thresholds.get("soilEC", {})
    light_bounds = thresholds.get("light", {})
    ppm_bounds = thresholds.get("ppm", {})

    t_mid = _safe_mid(t_bounds, 24.0)
    h_mid = _safe_mid(h_bounds, 60.0)
    hs_mid = _safe_mid(hs_bounds, 50.0)
    ts_mid = _safe_mid(ts_bounds, 22.0)
    ec_mid = _safe_mid(ec_bounds, 1.3)
    light_min = float(light_bounds.get("min", 12000.0))
    light_max = float(light_bounds.get("max", 70000.0))
    light_span = max(1000.0, light_max - light_min)

    ppm_min = float(ppm_bounds.get("min", 360.0))
    ppm_max = float(ppm_bounds.get("max", 700.0))
    ppm_mid = (ppm_min + ppm_max) / 2.0

    cycle = math.sin((2.0 * math.pi * progress) + phase)
    cycle_slow = math.sin((2.0 * math.pi * progress * 0.6) + (phase * 0.7))
    daylight = max(0.0, math.sin((2.0 * math.pi * progress) + phase - 1.2))

    return {
        "temp_air": t_mid + (1.3 * cycle),
        "hum_air": h_mid - (3.2 * cycle),
        "hum_sol": hs_mid + (2.0 * cycle_slow),
        "temp_sol": ts_mid + (0.8 * cycle_slow),
        "ec_sol": ec_mid + (0.06 * cycle_slow),
        "light_lux": light_min + (0.35 * light_span) + (0.28 * light_span * daylight),
        "air_quality_ppm": ppm_mid + (18.0 * cycle),
    }


def _danger_target(normal_target: dict, thresholds: dict, progress: float) -> dict:
    stress = _smoothstep(0.28, 0.9, progress)

    t_max = float(thresholds.get("temperature", {}).get("max", 32.0))
    h_min = float(thresholds.get("humidity", {}).get("min", 40.0))
    hs_min = float(thresholds.get("soilHumidity", {}).get("min", 30.0))
    ts_max = float(thresholds.get("soilTemperature", {}).get("max", 28.0))
    ec_max = float(thresholds.get("soilEC", {}).get("max", 2.5))
    light_max = float(thresholds.get("light", {}).get("max", 80000.0))
    ppm_max = float(thresholds.get("ppm", {}).get("max", 1000.0))

    critical_target = {
        "temp_air": t_max + 10.0,
        "hum_air": max(15.0, h_min - 24.0),
        "hum_sol": max(10.0, hs_min - 22.0),
        "temp_sol": ts_max + 6.0,
        "ec_sol": ec_max + 1.0,
        "light_lux": light_max + 18000.0,
        "air_quality_ppm": ppm_max + 350.0,
    }

    return {
        k: normal_target[k] * (1.0 - stress) + critical_target[k] * stress
        for k in normal_target.keys()
    }


def _evolve_state(current: dict, target: dict, *, alpha: float, rng: random.Random) -> dict:
    noise = {
        "temp_air": 0.22,
        "hum_air": 0.55,
        "hum_sol": 0.45,
        "temp_sol": 0.16,
        "ec_sol": 0.03,
        "light_lux": 320.0,
        "air_quality_ppm": 6.0,
    }

    nxt = {}
    for key, value in current.items():
        updated = value + (alpha * (target[key] - value)) + rng.uniform(-noise[key], noise[key])
        nxt[key] = updated

    nxt["temp_air"] = _clip(nxt["temp_air"], 2.0, 52.0)
    nxt["hum_air"] = _clip(nxt["hum_air"], 8.0, 100.0)
    nxt["hum_sol"] = _clip(nxt["hum_sol"], 8.0, 100.0)
    nxt["temp_sol"] = _clip(nxt["temp_sol"], 2.0, 44.0)
    nxt["ec_sol"] = _clip(nxt["ec_sol"], 0.1, 6.0)
    nxt["light_lux"] = _clip(nxt["light_lux"], 1000.0, 120000.0)
    nxt["air_quality_ppm"] = _clip(nxt["air_quality_ppm"], 250.0, 2200.0)
    return nxt


def _classify_state(state: dict, thresholds: dict) -> str:
    t_max = float(thresholds.get("temperature", {}).get("max", 32.0))
    h_min = float(thresholds.get("humidity", {}).get("min", 40.0))
    hs_min = float(thresholds.get("soilHumidity", {}).get("min", 30.0))
    ec_max = float(thresholds.get("soilEC", {}).get("max", 2.5))
    ppm_max = float(thresholds.get("ppm", {}).get("max", 1000.0))

    if (
        state["temp_air"] > (t_max + 4.0)
        or state["hum_sol"] < (hs_min - 10.0)
        or state["ec_sol"] > (ec_max + 0.7)
        or state["air_quality_ppm"] > (ppm_max + 240.0)
        or state["hum_air"] < (h_min - 18.0)
    ):
        return "CRITICAL"

    if (
        state["temp_air"] > (t_max + 1.0)
        or state["hum_sol"] < (hs_min - 4.0)
        or state["ec_sol"] > (ec_max + 0.2)
        or state["air_quality_ppm"] > (ppm_max + 55.0)
        or state["hum_air"] < (h_min - 8.0)
    ):
        return "WARNING"

    return "NORMAL"


def _prepare_targets(
    db,
    email: str,
    rng: random.Random,
    use_last_values: bool,
    *,
    zone_ids: Sequence[int] | None = None,
    zone_names: Sequence[str] | None = None,
):
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise RuntimeError(f"Utilisateur introuvable: {email}")

    farm = db.query(Farm).filter(Farm.user_id == user.id).first()
    if not farm:
        raise RuntimeError(f"Ferme introuvable pour: {email}")

    zones = (
        db.query(Zone)
        .filter(Zone.farm_id == farm.id, Zone.is_active == True)  # noqa: E712
        .order_by(Zone.id.asc())
        .all()
    )
    if not zones:
        raise RuntimeError(f"Aucune zone active sur la ferme: {farm.farm_name}")

    zone_id_filter = {int(zone_id) for zone_id in zone_ids or []}
    zone_name_filter = _normalize_zone_names(zone_names)
    if zone_id_filter or zone_name_filter:
        available_zones = list(zones)
        zones = [
            zone
            for zone in zones
            if (not zone_id_filter or zone.id in zone_id_filter)
            and (not zone_name_filter or _zone_name_keys(zone.name) & zone_name_filter)
        ]
        if not zones:
            filters = []
            if zone_id_filter:
                filters.append(f"ids={sorted(zone_id_filter)}")
            if zone_name_filter:
                filters.append(f"names={sorted(zone_name_filter)}")
            raise RuntimeError(
                f"Aucune zone active ne correspond aux filtres ({', '.join(filters)}). "
                f"Zones disponibles: {_format_zone_list(available_zones)}"
            )

    contexts: list[ZoneContext] = []
    for index, zone in enumerate(zones, start=1):
        node = db.query(Node).filter(Node.zone_id == zone.id).order_by(Node.id.asc()).first()
        if not node:
            node = Node(
                zone_id=zone.id,
                node_id=f"SIM_{farm.id}_{zone.id}_{index:02d}",
                name=f"Node {zone.name or zone.id}",
                status="active",
                battery_level=90,
            )
            db.add(node)
            db.flush()
        node.status = "active"
        if node.battery_level is None or node.battery_level < 20:
            node.battery_level = 90

        soil_type = (zone.soil_type_override or farm.soil_type or "").strip()
        thresholds = get_contextual_thresholds(
            culture_type=zone.culture_type,
            soil_type=soil_type,
        )

        latest = (
            db.query(Measurement)
            .filter(Measurement.zone_id == zone.id, Measurement.node_id == node.node_id)
            .order_by(Measurement.timestamp.desc(), Measurement.id.desc())
            .first()
        )
        state = _state_from_measurement(latest) if use_last_values else None
        if state is None:
            state = _initial_state(thresholds, rng)

        contexts.append(
            ZoneContext(
                zone=zone,
                node=node,
                thresholds=thresholds,
                state=state,
                soil_type=soil_type,
            )
        )

    db.commit()
    return farm, contexts


def run(
    email: str,
    cycles: int,
    interval: int,
    *,
    scenario: str = "normal",
    seed: int = 42,
    use_last_values: bool = False,
    zone_ids: Sequence[int] | None = None,
    zone_names: Sequence[str] | None = None,
    analyze: bool = False,
):
    if scenario not in SCENARIOS:
        raise RuntimeError(f"Scenario invalide: {scenario}. Choisir parmi {SCENARIOS}")

    rng = random.Random(seed)
    db = SessionLocal()
    try:
        farm, contexts = _prepare_targets(
            db,
            email,
            rng=rng,
            use_last_values=use_last_values,
            zone_ids=zone_ids,
            zone_names=zone_names,
        )

        print(f"[INFO] Ferme cible: {farm.farm_name} (farm_id={farm.id})")
        print(f"[INFO] Email farmer: {email}")
        print(f"[INFO] Scenario: {scenario}")
        print(f"[INFO] Nodes cibles: {len(contexts)}")
        if zone_ids or zone_names:
            print(f"[INFO] Zones filtrees: {_format_zone_list([ctx.zone for ctx in contexts])}")
        if analyze:
            print("[INFO] Analyse IA activee apres chaque cycle.")
        print("[INFO] Profils detectes:")
        for ctx in contexts:
            print(
                f"  - {ctx.zone.name or ctx.zone.id} | culture={ctx.zone.culture_type or '--'} | "
                f"sol={ctx.soil_type or '--'} | node={ctx.node.node_id}"
            )

        denom = max(1, cycles - 1)
        for cycle in range(1, cycles + 1):
            progress = (cycle - 1) / denom
            now = datetime.now(UTC).replace(tzinfo=None)

            summary_levels = {"NORMAL": 0, "WARNING": 0, "CRITICAL": 0}
            measurement_ids: list[int] = []
            for idx, ctx in enumerate(contexts, start=1):
                phase = (idx * math.pi) / max(2, len(contexts))
                normal_target = _normal_target(ctx.thresholds, progress, phase)
                if scenario == "danger_progressive":
                    target = _danger_target(normal_target, ctx.thresholds, progress)
                    alpha = 0.17
                    stress = _smoothstep(0.28, 0.9, progress)
                else:
                    target = normal_target
                    alpha = 0.26
                    stress = 0.0

                ctx.state = _evolve_state(ctx.state, target, alpha=alpha, rng=rng)
                level = _classify_state(ctx.state, ctx.thresholds)
                summary_levels[level] += 1

                battery_drop = 0.08 + (0.25 * stress) + rng.uniform(-0.03, 0.03)
                ctx.node.battery_level = int(_clip(float(ctx.node.battery_level or 90) - battery_drop, 12.0, 100.0))
                ctx.node.status = "active"

                measurement = Measurement(
                    zone_id=ctx.zone.id,
                    node_id=ctx.node.node_id,
                    timestamp=now,
                    temp_air=round(ctx.state["temp_air"], 2),
                    hum_air=round(ctx.state["hum_air"], 2),
                    hum_sol=round(ctx.state["hum_sol"], 2),
                    temp_sol=round(ctx.state["temp_sol"], 2),
                    ec_sol=round(ctx.state["ec_sol"], 3),
                    light_lux=round(ctx.state["light_lux"], 1),
                    air_quality_ppm=round(ctx.state["air_quality_ppm"], 1),
                )
                db.add(measurement)
                db.flush()
                measurement_ids.append(int(measurement.id))
                maybe_auto_activate_registration_on_telemetry(
                    db,
                    zone_id=ctx.zone.id,
                    node_public_id=ctx.node.node_id,
                )

            db.commit()
            if analyze and measurement_ids:
                from app.services.ai_service import run_ai_analysis

                for measurement_id in measurement_ids:
                    run_ai_analysis(measurement_id)
            print(
                f"[OK] Cycle {cycle}/{cycles} | {now.isoformat()}Z | "
                f"NORMAL={summary_levels['NORMAL']} WARNING={summary_levels['WARNING']} CRITICAL={summary_levels['CRITICAL']}"
            )
            if cycle < cycles:
                time.sleep(interval)

        print("[DONE] Simulation realtime terminee.")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Simulation realtime par email farmer (profils culture/sol)")
    parser.add_argument("--email", required=True, help="Email farmer cible")
    parser.add_argument("--scenario", choices=SCENARIOS, default="normal", help="Scenario de simulation")
    parser.add_argument("--cycles", type=int, default=18, help="Nombre de cycles")
    parser.add_argument("--interval", type=int, default=20, help="Intervalle en secondes")
    parser.add_argument("--seed", type=int, default=42, help="Graine aleatoire (reproductibilite)")
    parser.add_argument("--zone-ids", default="", help="IDs de zones separes par virgule, ex: 7,8")
    parser.add_argument("--zone-names", default="", help="Noms/lettres de zones separes par virgule, ex: Zone B,Zone C ou B,C")
    parser.add_argument("--analyze", action="store_true", help="Declencher aussi predictions et alertes IA")
    parser.add_argument(
        "--use-last-values",
        action="store_true",
        help="Demarrer depuis la derniere mesure existante au lieu d'un baseline propre",
    )
    args = parser.parse_args()
    run(
        email=args.email.strip(),
        scenario=args.scenario,
        cycles=max(1, args.cycles),
        interval=max(1, args.interval),
        seed=int(args.seed),
        use_last_values=bool(args.use_last_values),
        zone_ids=[int(value) for value in _split_csv(args.zone_ids)],
        zone_names=_split_csv(args.zone_names),
        analyze=bool(args.analyze),
    )


if __name__ == "__main__":
    main()
