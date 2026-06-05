"""
MQTT simulator for AgroMind with realistic scenarios.
Use it during demo to trigger clear AI alerts.
"""

import argparse
import json
import logging
import random
import ssl
import time
from datetime import datetime

import paho.mqtt.client as mqtt


logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


SCENARIOS = {
    "normal": {
        "air_temp": (22.0, 29.0),
        "air_hum": (50.0, 70.0),
        "soil_temp": (18.0, 25.0),
        "soil_hum": (45.0, 70.0),
        "soil_ec": (0.9, 1.8),
        "light": (18000.0, 65000.0),
        "co2": (380.0, 750.0),
    },
    "secheresse": {
        "air_temp": (29.0, 36.0),
        "air_hum": (25.0, 50.0),
        "soil_temp": (24.0, 31.0),
        "soil_hum": (10.0, 28.0),
        "soil_ec": (1.5, 2.8),
        "light": (30000.0, 85000.0),
        "co2": (450.0, 950.0),
    },
    "chaleur_critique": {
        "air_temp": (36.0, 44.0),
        "air_hum": (20.0, 45.0),
        "soil_temp": (30.0, 39.0),
        "soil_hum": (18.0, 40.0),
        "soil_ec": (1.2, 2.6),
        "light": (45000.0, 100000.0),
        "co2": (700.0, 1400.0),
    },
    # Conditions ciblees pour declencher des risques maladie (mildiou):
    # humidite air tres elevee + temperature moderee + faible luminosite.
    "maladie_mildiou": {
        "air_temp": (17.0, 23.0),
        "air_hum": (88.0, 97.0),
        "soil_temp": (16.0, 22.0),
        "soil_hum": (62.0, 80.0),
        "soil_ec": (1.0, 2.1),
        "light": (2500.0, 7000.0),
        "co2": (420.0, 820.0),
    },
}


def sample(range_tuple: tuple[float, float]) -> float:
    return round(random.uniform(range_tuple[0], range_tuple[1]), 2)


def parse_int_csv(value: str | None) -> list[int]:
    if not value:
        return []
    items = []
    for token in value.split(","):
        token = token.strip()
        if not token:
            continue
        items.append(int(token))
    return items


def parse_node_map(value: str | None) -> list[tuple[int, str]]:
    """
    Parse: "4:NODE_01,5:SIM_NODE_B,6:SIM_NODE_C"
    """
    if not value:
        return []

    mapping: list[tuple[int, str]] = []
    for pair in value.split(","):
        pair = pair.strip()
        if not pair:
            continue
        if ":" not in pair:
            raise ValueError(f"Invalid node-map entry '{pair}'. Expected zoneId:nodeId")

        zone_raw, node_id = pair.split(":", 1)
        zone_id = int(zone_raw.strip())
        node_id = node_id.strip()
        if not node_id:
            raise ValueError(f"Invalid node-map entry '{pair}'. Node ID cannot be empty")
        mapping.append((zone_id, node_id))
    return mapping


class MQTTSimulator:
    def __init__(
        self,
        broker_host="localhost",
        broker_port=1883,
        num_zones=2,
        num_nodes_per_zone=2,
        scenario="normal",
        zone_ids: list[int] | None = None,
        node_map: list[tuple[int, str]] | None = None,
        username: str | None = None,
        password: str | None = None,
        use_tls: bool = False,
        farm_id: int = 1,
    ):
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.num_zones = num_zones
        self.num_nodes_per_zone = num_nodes_per_zone
        self.scenario = scenario if scenario in SCENARIOS else "normal"
        self.zone_ids = zone_ids or []
        self.node_map = node_map or []
        self.username = username
        self.password = password
        self.use_tls = use_tls
        self.farm_id = farm_id

        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION1)
        if self.username and self.password:
            self.client.username_pw_set(self.username, self.password)
        if self.use_tls:
            self.client.tls_set(cert_reqs=ssl.CERT_REQUIRED, tls_version=ssl.PROTOCOL_TLS_CLIENT)
            self.client.tls_insecure_set(False)
        self.client.on_connect = self.on_connect
        self.is_connected = False

        self.targets = self._build_targets()

    def _build_targets(self) -> list[tuple[int, str]]:
        # Highest priority: explicit map zone->node (best for hybrid real+sim demos).
        if self.node_map:
            return self.node_map

        # Second: explicit zone IDs with generated node IDs.
        if self.zone_ids:
            return [(zone_id, f"NODE_{zone_id:02d}") for zone_id in self.zone_ids]

        # Default legacy behavior.
        targets: list[tuple[int, str]] = []
        for zone_id in range(1, self.num_zones + 1):
            for node_idx in range(1, self.num_nodes_per_zone + 1):
                targets.append((zone_id, f"node_{zone_id}_{node_idx}"))
        return targets

    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            self.is_connected = True
            logger.info("Connected to MQTT broker")
        else:
            self.is_connected = False
            logger.error("Connection failed with rc=%s", rc)

    def connect(self):
        try:
            self.client.connect(self.broker_host, self.broker_port, keepalive=60)
            self.client.loop_start()
            time.sleep(1)
            return self.is_connected
        except Exception as exc:
            logger.error("Connection error: %s", exc)
            return False

    def disconnect(self):
        self.client.loop_stop()
        self.client.disconnect()
        logger.info("Disconnected from MQTT broker")

    def generate_data(self, zone_id: int, node_id: str) -> dict:
        profile = SCENARIOS[self.scenario]
        co2_ppm = sample(profile["co2"])
        gas_ppm = round(max(400.0, min(6000.0, co2_ppm * 3.0 + random.uniform(-120.0, 120.0))), 2)
        mq135_raw = round(max(0.0, (gas_ppm - 400.0) / 3.0), 2)

        payload = {
            "device": {
                "id": node_id,
                "farm_id": self.farm_id,
                "zone_id": zone_id,
                "location": f"zone_{zone_id}",
            },
            "soil": {
                "temperature": sample(profile["soil_temp"]),
                "humidity": sample(profile["soil_hum"]),
                "ec": sample(profile["soil_ec"]),
            },
            "air": {
                "temperature": sample(profile["air_temp"]),
                "humidity": sample(profile["air_hum"]),
                "co2_ppm": co2_ppm,
                "gas_ppm": gas_ppm,
                "mq135_ppm": gas_ppm,
                "mq135_raw": mq135_raw,
            },
            "light": {
                "lux": sample(profile["light"]),
            },
            "timestamp": datetime.utcnow().isoformat() + "Z",
        }

        return payload

    def publish_data(self, zone_id: int, node_id: str, data: dict) -> bool:
        topic = f"smartfarm/{node_id}/sensors"
        try:
            result = self.client.publish(topic, json.dumps(data), qos=1)
            ok = result.rc == mqtt.MQTT_ERR_SUCCESS
            if ok:
                logger.info(
                    "Published [%s] zone=%s node=%s temp=%.1fC soilHum=%.1f%% co2=%.0fppm gas=%.0fppm",
                    self.scenario,
                    zone_id,
                    node_id,
                    data["air"]["temperature"],
                    data["soil"]["humidity"],
                    data["air"]["co2_ppm"],
                    data["air"]["gas_ppm"],
                )
            return ok
        except Exception as exc:
            logger.error("Publish error: %s", exc)
            return False

    def run(self, interval=5, duration=None):
        if not self.is_connected:
            logger.error("MQTT client is not connected")
            return

        logger.info(
            "Starting simulator scenario=%s targets=%s interval=%ss",
            self.scenario,
            len(self.targets),
            interval,
        )
        start_time = time.time()
        published = 0

        try:
            while True:
                if duration and (time.time() - start_time) > duration:
                    logger.info("Simulation completed (%ss)", duration)
                    break

                for zone_id, node_id in self.targets:
                    data = self.generate_data(zone_id, node_id)
                    if self.publish_data(zone_id, node_id, data):
                        published += 1

                time.sleep(interval)
        except KeyboardInterrupt:
            logger.info("Stopped by user")
        finally:
            logger.info("Total published messages: %s", published)


def main():
    parser = argparse.ArgumentParser(description="AgroMind MQTT simulator with demo scenarios")
    parser.add_argument("--host", default="localhost", help="MQTT broker host")
    parser.add_argument("--port", type=int, default=1883, help="MQTT broker port")
    parser.add_argument("--username", default=None, help="MQTT username")
    parser.add_argument("--password", default=None, help="MQTT password")
    parser.add_argument("--tls", action="store_true", help="Use MQTT over TLS")
    parser.add_argument("--farm-id", type=int, default=1, help="Farm ID included in MQTT payload")
    parser.add_argument("--zones", type=int, default=2, help="Number of zones")
    parser.add_argument("--nodes", type=int, default=2, help="Number of nodes per zone")
    parser.add_argument(
        "--zone-ids",
        default="",
        help="Comma-separated zone IDs from DB (example: 1,2,3). Generates node IDs NODE_01.. by zone id.",
    )
    parser.add_argument(
        "--node-map",
        default="",
        help="Explicit zone:node map (example: 1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C). Best for hybrid mode.",
    )
    parser.add_argument("--interval", type=int, default=5, help="Publish interval in seconds")
    parser.add_argument("--duration", type=int, default=None, help="Simulation duration in seconds")
    parser.add_argument(
        "--scenario",
        choices=sorted(SCENARIOS.keys()),
        default="normal",
        help="Simulation scenario",
    )

    args = parser.parse_args()

    zone_ids = parse_int_csv(args.zone_ids)
    node_map = parse_node_map(args.node_map)

    simulator = MQTTSimulator(
        broker_host=args.host,
        broker_port=args.port,
        num_zones=args.zones,
        num_nodes_per_zone=args.nodes,
        scenario=args.scenario,
        zone_ids=zone_ids,
        node_map=node_map,
        username=args.username,
        password=args.password,
        use_tls=args.tls,
        farm_id=args.farm_id,
    )

    if simulator.connect():
        try:
            simulator.run(interval=args.interval, duration=args.duration)
        finally:
            simulator.disconnect()
    else:
        logger.error("Could not connect to MQTT broker")


if __name__ == "__main__":
    main()
