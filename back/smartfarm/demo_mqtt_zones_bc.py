from __future__ import annotations

import argparse
import os
from pathlib import Path

from demo_mqtt_onepeace import env_bool, load_dotenv
from mqtt_simulator import MQTTSimulator, SCENARIOS, parse_node_map


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_NODE_MAP = "7:SIM_4_7_02,8:SIM_4_8_03"


def main() -> None:
    load_dotenv(BASE_DIR / ".env")

    parser = argparse.ArgumentParser(
        description="Demo MQTT OnesPeace: simule Zone B et Zone C seulement. Zone A reste pour ESP32 reel."
    )
    parser.add_argument("--host", default=os.getenv("MQTT_BROKER", ""), help="MQTT broker host")
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "8883")), help="MQTT port")
    parser.add_argument("--username", default=os.getenv("MQTT_USERNAME"), help="MQTT username")
    parser.add_argument("--password", default=os.getenv("MQTT_PASSWORD"), help="MQTT password")
    parser.add_argument("--tls", action="store_true", default=env_bool("MQTT_USE_TLS", True), help="Use TLS")
    parser.add_argument("--farm-id", type=int, default=4, help="Farm ID in payload")
    parser.add_argument(
        "--node-map",
        default=DEFAULT_NODE_MAP,
        help=f"Zone:node list. Default: {DEFAULT_NODE_MAP}",
    )
    parser.add_argument("--interval", type=int, default=10, help="Publish interval in seconds")
    parser.add_argument("--duration", type=int, default=0, help="Duration in seconds; 0 means until Ctrl+C")
    parser.add_argument("--scenario", choices=sorted(SCENARIOS.keys()), default="normal")
    args = parser.parse_args()

    if not args.host:
        raise SystemExit("MQTT_BROKER manquant. Verifie back/smartfarm/.env ou passe --host.")

    simulator = MQTTSimulator(
        broker_host=args.host,
        broker_port=args.port,
        scenario=args.scenario,
        node_map=parse_node_map(args.node_map),
        username=args.username,
        password=args.password,
        use_tls=bool(args.tls),
        farm_id=args.farm_id,
    )

    if not simulator.connect():
        raise SystemExit("Connexion MQTT impossible. Verifie broker, username, password, TLS.")

    try:
        duration = None if int(args.duration) <= 0 else int(args.duration)
        simulator.run(interval=max(1, int(args.interval)), duration=duration)
    finally:
        simulator.disconnect()


if __name__ == "__main__":
    main()
