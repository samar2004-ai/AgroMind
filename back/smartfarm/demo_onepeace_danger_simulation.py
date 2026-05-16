from __future__ import annotations

import argparse

from simulate_farm_realtime import run


DEFAULT_EMAIL = "samarbenabderrahmen@gmail.com"


def main():
    parser = argparse.ArgumentParser(description="Simulation realtime Onepeace - scenario danger progressif")
    parser.add_argument("--email", default=DEFAULT_EMAIL, help="Email farmer cible (defaut: Onepeace)")
    parser.add_argument("--cycles", type=int, default=24, help="Nombre de cycles")
    parser.add_argument("--interval", type=int, default=20, help="Intervalle en secondes")
    parser.add_argument("--seed", type=int, default=42, help="Graine aleatoire")
    parser.add_argument("--use-last-values", action="store_true", help="Demarrer depuis la derniere mesure")
    args = parser.parse_args()

    run(
        email=str(args.email or "").strip() or DEFAULT_EMAIL,
        scenario="danger_progressive",
        cycles=max(1, int(args.cycles)),
        interval=max(1, int(args.interval)),
        seed=int(args.seed),
        use_last_values=bool(args.use_last_values),
    )


if __name__ == "__main__":
    main()
