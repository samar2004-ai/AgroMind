from __future__ import annotations

import argparse

from simulate_farm_realtime import SCENARIOS, run


DEFAULT_EMAIL = "samarbenabderrahmen@gmail.com"
TARGET_ZONE_NAMES = ("Zone B", "Zone C")


def main():
    parser = argparse.ArgumentParser(description="Simulation realtime OnesPeace - Zone B et Zone C")
    parser.add_argument("--email", default=DEFAULT_EMAIL, help="Email farmer cible (defaut: OnesPeace)")
    parser.add_argument("--scenario", choices=SCENARIOS, default="normal", help="Scenario de simulation")
    parser.add_argument("--cycles", type=int, default=12, help="Nombre de cycles")
    parser.add_argument("--interval", type=int, default=10, help="Intervalle en secondes")
    parser.add_argument("--seed", type=int, default=42, help="Graine aleatoire")
    parser.add_argument("--use-last-values", action="store_true", help="Demarrer depuis la derniere mesure")
    parser.add_argument("--analyze", action="store_true", help="Declencher aussi predictions et alertes IA")
    args = parser.parse_args()

    run(
        email=str(args.email or "").strip() or DEFAULT_EMAIL,
        scenario=str(args.scenario or "normal"),
        cycles=max(1, int(args.cycles)),
        interval=max(1, int(args.interval)),
        seed=int(args.seed),
        use_last_values=bool(args.use_last_values),
        zone_names=TARGET_ZONE_NAMES,
        analyze=bool(args.analyze),
    )


if __name__ == "__main__":
    main()
