"""
Realtime MQTT simulator dedicated to Zone B + Zone C.

Usage example:
  python simulate_zones_bc.py --host 192.168.1.11 --port 1883 --interval 5
"""

from __future__ import annotations

import argparse
import json
import random
import time
from datetime import datetime

import paho.mqtt.client as mqtt


DEFAULT_TARGETS = [
    # (zone_id, node_id)
    (23, "SIM_INSTALL_REG6_ZB_01"),  # Onepeace Zone B
    (24, "SIM_INSTALL_REG6_ZC_01"),  # Onepeace Zone C
]


SCENARIOS = {
    "normal": {
        "air_temp": (23.0, 30.0),
        "air_hum": (45.0, 70.0),
        "soil_temp": (18.0, 27.0),
        "soil_hum": (35.0, 70.0),
        "soil_ec": (0.8, 2.2),
        "light": (12000.0, 65000.0),
        "co2": (380.0, 850.0),
    },
    "salt_stress": {
        "air_temp": (24.0, 33.0),
        "air_hum": (35.0, 60.0),
        "soil_temp": (22.0, 31.0),
        "soil_hum": (20.0, 55.0),
        "soil_ec": (3.5, 9.5),
        "light": (15000.0, 70000.0),
        "co2": (420.0, 1100.0),
    },
    "irrigation": {
        "air_temp": (21.0, 29.0),
        "air_hum": (55.0, 80.0),
        "soil_temp": (18.0, 25.0),
        "soil_hum": (60.0, 95.0),
        "soil_ec": (0.6, 1.8),
        "light": (9000.0, 45000.0),
        "co2": (380.0, 780.0),
    },
}


def _sample(lo_hi: tuple[float, float], digits: int = 2) -> float:
    return round(random.uniform(lo_hi[0], lo_hi[1]), digits)


def _payload(zone_id: int, node_id: str, profile: dict[str, tuple[float, float]]) -> dict:
    return {
        "device": {"id": node_id, "location": f"zone_{zone_id}"},
        "soil": {
            "humidity": _sample(profile["soil_hum"], 1),
            "temperature": _sample(profile["soil_temp"], 1),
            "ec": _sample(profile["soil_ec"], 2),
        },
        "air": {
            "temperature": _sample(profile["air_temp"], 1),
            "humidity": _sample(profile["air_hum"], 1),
            "co2_ppm": _sample(profile["co2"], 0),
        },
        "light": {"lux": _sample(profile["light"], 2)},
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }


def _connect(host: str, port: int) -> mqtt.Client:
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION1)
    client.connect(host, port, keepalive=60)
    client.loop_start()
    time.sleep(0.8)
    return client


def _publish(client: mqtt.Client, node_id: str, data: dict) -> bool:
    topic = f"smartfarm/{node_id}/sensors"
    result = client.publish(topic, json.dumps(data), qos=0)
    return result.rc == mqtt.MQTT_ERR_SUCCESS


def run(
    host: str,
    port: int,
    interval: int,
    duration: int | None,
    scenario_b: str,
    scenario_c: str,
) -> None:
    client = _connect(host, port)
    started = time.time()
    print(f"SIM_START host={host} port={port} interval={interval}s targets={DEFAULT_TARGETS}")
    try:
        while True:
            if duration is not None and (time.time() - started) >= duration:
                print("SIM_DONE duration reached")
                break

            for zone_id, node_id in DEFAULT_TARGETS:
                scenario = scenario_b if zone_id == 23 else scenario_c
                profile = SCENARIOS[scenario]
                data = _payload(zone_id, node_id, profile)
                ok = _publish(client, node_id, data)
                status = "OK" if ok else "FAILED"
                print(
                    f"[{status}] zone={zone_id} node={node_id} scenario={scenario} "
                    f"soilHum={data['soil']['humidity']} soilEC={data['soil']['ec']} co2={data['air']['co2_ppm']}"
                )

            time.sleep(interval)
    except KeyboardInterrupt:
        print("SIM_STOP by user")
    finally:
        client.loop_stop()
        client.disconnect()


def main() -> None:
    parser = argparse.ArgumentParser(description="Realtime simulator for Zone B + Zone C")
    parser.add_argument("--host", default="127.0.0.1", help="MQTT broker host")
    parser.add_argument("--port", type=int, default=1883, help="MQTT broker port")
    parser.add_argument("--interval", type=int, default=5, help="Publish interval (seconds)")
    parser.add_argument("--duration", type=int, default=None, help="Simulation duration (seconds)")
    parser.add_argument(
        "--scenario-b",
        choices=sorted(SCENARIOS.keys()),
        default="normal",
        help="Scenario for Zone B (id=23)",
    )
    parser.add_argument(
        "--scenario-c",
        choices=sorted(SCENARIOS.keys()),
        default="normal",
        help="Scenario for Zone C (id=24)",
    )
    args = parser.parse_args()

    run(
        host=args.host,
        port=args.port,
        interval=max(1, args.interval),
        duration=args.duration,
        scenario_b=args.scenario_b,
        scenario_c=args.scenario_c,
    )


if __name__ == "__main__":
    main()

