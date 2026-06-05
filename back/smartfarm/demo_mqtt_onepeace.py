from __future__ import annotations

import argparse
import os
from pathlib import Path

from mqtt_simulator import MQTTSimulator, SCENARIOS, parse_node_map


BASE_DIR = Path(__file__).resolve().parent


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


def env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "y", "on"}


def main() -> None:
    load_dotenv(BASE_DIR / ".env")

    parser = argparse.ArgumentParser(description="Demo MQTT Onepeace vers HiveMQ/Render")
    parser.add_argument("--host", default=os.getenv("MQTT_BROKER", ""), help="MQTT broker host")
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "8883")), help="MQTT port")
    parser.add_argument("--username", default=os.getenv("MQTT_USERNAME"), help="MQTT username")
    parser.add_argument("--password", default=os.getenv("MQTT_PASSWORD"), help="MQTT password")
    parser.add_argument("--tls", action="store_true", default=env_bool("MQTT_USE_TLS", True), help="Use TLS")
    parser.add_argument("--farm-id", type=int, default=1, help="Farm ID in payload")
    parser.add_argument("--zone-id", type=int, default=1, help="Zone ID in payload")
    parser.add_argument("--node-id", default="ESP32-SIM-01", help="Simulated node ID")
    parser.add_argument("--node-map", default="", help="Optional zone:node list, e.g. 1:SIM_A,1:SIM_B")
    parser.add_argument("--interval", type=int, default=15, help="Publish interval in seconds")
    parser.add_argument("--duration", type=int, default=90, help="Duration in seconds; 0 means until Ctrl+C")
    parser.add_argument("--scenario", choices=sorted(SCENARIOS.keys()), default="normal")
    args = parser.parse_args()

    node_map = parse_node_map(args.node_map) if args.node_map else [(args.zone_id, args.node_id)]
    duration = None if int(args.duration) <= 0 else int(args.duration)

    if not args.host:
        raise SystemExit("MQTT_BROKER manquant. Verifie back/smartfarm/.env ou passe --host.")

    simulator = MQTTSimulator(
        broker_host=args.host,
        broker_port=args.port,
        scenario=args.scenario,
        node_map=node_map,
        username=args.username,
        password=args.password,
        use_tls=bool(args.tls),
        farm_id=args.farm_id,
    )

    if not simulator.connect():
        raise SystemExit("Connexion MQTT impossible. Verifie broker, username, password, TLS.")

    try:
        simulator.run(interval=max(1, int(args.interval)), duration=duration)
    finally:
        simulator.disconnect()


if __name__ == "__main__":
    main()
