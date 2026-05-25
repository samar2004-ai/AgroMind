"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/services/mqtt_service.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

import json
import logging
import re
import ssl
from datetime import datetime, timedelta
from threading import Thread

import paho.mqtt.client as mqtt

from app.config import settings
from app.database import SessionLocal
from app.models import Measurement, Node, Zone
from app.routers.requests import (
    maybe_auto_complete_extension_on_first_data,
    maybe_auto_complete_maintenance_on_data,
    maybe_auto_mark_extension_installed_on_node_create,
)
from app.services.ai_service import run_ai_analysis
from app.services.installation_activation_service import maybe_auto_activate_registration_on_telemetry

logger = logging.getLogger(__name__)

# Extracts numeric id from values like "zone_1"
ZONE_PATTERN = re.compile(r"\d+")
FUTURE_TIMESTAMP_TOLERANCE_MINUTES = 2
CO2_KEYS = ("co2_ppm", "co2", "air_quality_ppm", "airQualityPPM", "ppm")
GAS_KEYS = ("gas_ppm", "mq135_ppm", "smoke_ppm", "gaz_ppm")
MQ135_RAW_KEYS = ("mq135_raw", "mq135Raw", "gas_raw", "raw")


# JURY-FUNC: Orchestre la logique metier pour: extract zone id.
def extract_zone_id(location: str) -> int:
    match = ZONE_PATTERN.search(location)
    if match:
        return int(match.group())
    return 1


def _first_numeric(source: dict, keys: tuple[str, ...]):
    for key in keys:
        value = source.get(key)
        if value is None:
            continue
        try:
            return float(value)
        except (TypeError, ValueError):
            logger.warning("Ignored non-numeric MQTT field %s=%r", key, value)
    return None


def _first_int(source: dict, keys: tuple[str, ...]):
    for key in keys:
        value = source.get(key)
        if value is None:
            continue
        try:
            return int(value)
        except (TypeError, ValueError):
            logger.warning("Ignored non-integer MQTT field %s=%r", key, value)
    return None


def _mq135_raw_to_gas_ppm(raw):
    if raw is None:
        return None
    try:
        ppm = 400.0 + (float(raw) * 12.0)
    except (TypeError, ValueError):
        return None
    return max(400.0, min(ppm, 10000.0))


# JURY-FUNC: Orchestre la logique metier pour: on connect.
def on_connect(client, userdata, flags, rc):
    if rc == 0:
        logger.info("Connected to MQTT broker")
        topic = "smartfarm/+/sensors"
        client.subscribe(topic)
        logger.info("Subscribed to topic: %s", topic)
    else:
        logger.error("MQTT connection failed, rc=%s", rc)


# JURY-FUNC: Orchestre la logique metier pour: on disconnect.
def on_disconnect(client, userdata, rc):
    if rc != 0:
        logger.warning("Unexpected MQTT disconnection (rc=%s). Auto-reconnect is active.", rc)
    else:
        logger.info("MQTT client disconnected cleanly")


# JURY-FUNC: Orchestre la logique metier pour: on message.
def on_message(client, userdata, msg):
    try:
        payload = msg.payload.decode("utf-8")
        data = json.loads(payload)
        logger.debug("Message received on %s: %s", msg.topic, data)

        # JURY: Le capteur envoie un JSON structure en trois blocs:
        # device, soil, air, light. Le backend transforme ce JSON en mesure DB.
        device_data = data.get("device", {})
        node_id = device_data.get("id")
        location = device_data.get("location", "")

        soil_data = data.get("soil", {})
        air_data = data.get("air", {})
        light_data = data.get("light", {})

        if not node_id:
            logger.warning("Ignored message: missing device.id")
            return

        zone_id_parsed = _first_int(device_data, ("zone_id", "zoneId")) or extract_zone_id(location)

        db = SessionLocal()
        try:
            node = db.query(Node).filter(Node.node_id == node_id).first()
            if not node:
                logger.info("Auto-provisioning new node: %s", node_id)
                zone = db.query(Zone).filter(Zone.id == zone_id_parsed).first()
                if not zone:
                    fallback_zone = db.query(Zone).order_by(Zone.id.asc()).first()
                    if not fallback_zone:
                        logger.warning(
                            "Zone %s not found and no zones exist yet. Skipping node auto-provisioning.",
                            zone_id_parsed,
                        )
                        return
                    logger.warning(
                        "Zone %s not found. Falling back to existing zone %s.",
                        zone_id_parsed,
                        fallback_zone.id,
                    )
                    zone_id_parsed = fallback_zone.id

                node = Node(
                    node_id=node_id,
                    zone_id=zone_id_parsed,
                    name=f"Auto-Node {node_id}",
                    status="active",
                )
                db.add(node)
                db.flush()
                maybe_auto_mark_extension_installed_on_node_create(
                    db,
                    node=node,
                    actor=None,
                )
                db.commit()

            payload_zone = db.query(Zone).filter(Zone.id == zone_id_parsed).first()
            if payload_zone and node.zone_id != zone_id_parsed:
                logger.info(
                    "Updating node %s zone from %s to payload zone %s",
                    node_id,
                    node.zone_id,
                    zone_id_parsed,
                )
                node.zone_id = zone_id_parsed

            actual_zone_id = node.zone_id if node else zone_id_parsed
            if (node.status or "").lower() != "active":
                node.status = "active"

            timestamp_str = data.get("timestamp")
            timestamp = None
            if timestamp_str:
                try:
                    timestamp = datetime.fromisoformat(timestamp_str.replace("Z", "+00:00"))
                    if timestamp.tzinfo is not None:
                        timestamp = timestamp.replace(tzinfo=None)
                    max_allowed = datetime.utcnow() + timedelta(minutes=FUTURE_TIMESTAMP_TOLERANCE_MINUTES)
                    if timestamp > max_allowed:
                        logger.warning(
                            "Future timestamp detected for node %s: %s. Using server time instead.",
                            node_id,
                            timestamp_str,
                        )
                        timestamp = None
                except ValueError:
                    logger.warning("Invalid timestamp format: %s. Using current DB time.", timestamp_str)

            measurement = Measurement(
                zone_id=actual_zone_id,
                node_id=node_id,
                temp_air=air_data.get("temperature"),
                hum_air=air_data.get("humidity"),
                hum_sol=soil_data.get("humidity"),
                temp_sol=soil_data.get("temperature"),
                ec_sol=soil_data.get("ec"),
                light_lux=light_data.get("lux"),
                air_quality_ppm=_first_numeric(air_data, CO2_KEYS),
                air_gas_ppm=(
                    _first_numeric(air_data, GAS_KEYS)
                    or _mq135_raw_to_gas_ppm(_first_numeric(air_data, MQ135_RAW_KEYS))
                ),
                mq135_raw=_first_numeric(air_data, MQ135_RAW_KEYS),
            )

            if timestamp:
                measurement.timestamp = timestamp

            db.add(measurement)
            db.flush()
            maybe_auto_complete_extension_on_first_data(
                db,
                node_public_id=node_id,
                zone_id=actual_zone_id,
            )
            maybe_auto_complete_maintenance_on_data(
                db,
                node_public_id=node_id,
                zone_id=actual_zone_id,
            )
            maybe_auto_activate_registration_on_telemetry(
                db,
                zone_id=actual_zone_id,
                node_public_id=node_id,
            )
            db.commit()
            logger.debug("Measurement saved for node %s (zone %s)", node_id, actual_zone_id)

            Thread(target=run_ai_analysis, args=(measurement.id,)).start()

        except Exception as db_err:
            db.rollback()
            logger.error("Database save error: %s", db_err)
        finally:
            db.close()

    except json.JSONDecodeError:
        logger.error("JSON decode error on topic %s", msg.topic)
    except Exception as e:
        logger.error("Unexpected error in on_message: %s", e)


# JURY-FUNC: Recupere les donnees pour: get mqtt client.
def get_mqtt_client():
    # Keep VERSION1 for paho-mqtt 2.x compatibility with existing callbacks.
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION1, client_id="AgroMindBackend")
    if settings.mqtt_username and settings.mqtt_password:
        client.username_pw_set(settings.mqtt_username, settings.mqtt_password)
    if settings.mqtt_use_tls:
        # JURY: TLS securise le lien Render -> broker cloud MQTT.
        # C'est obligatoire avec HiveMQ Cloud sur le port 8883.
        client.tls_set(cert_reqs=ssl.CERT_REQUIRED, tls_version=ssl.PROTOCOL_TLS_CLIENT)
        client.tls_insecure_set(False)

    client.on_connect = on_connect
    client.on_message = on_message
    client.on_disconnect = on_disconnect

    # Backoff reconnect when broker is delayed/unavailable.
    client.reconnect_delay_set(min_delay=2, max_delay=30)
    return client


# JURY-FUNC: Controle le cycle d execution pour: start mqtt client.
def start_mqtt_client():
    client = get_mqtt_client()
    try:
        logger.info(
            "Starting MQTT connection to %s:%s with auto-reconnect",
            settings.mqtt_broker,
            settings.mqtt_port,
        )
        client.connect(settings.mqtt_broker, settings.mqtt_port, 60)
        client.loop_start()
        client.subscribe("smartfarm/+/sensors")
        logger.info("Subscribed to topic: smartfarm/+/sensors")
        return client
    except Exception as e:
        logger.error("Failed to start MQTT client: %s", e)
        return None


# JURY-FUNC: Controle le cycle d execution pour: stop mqtt client.
def stop_mqtt_client(client):
    if client:
        client.loop_stop()
        client.disconnect()
        logger.info("MQTT client stopped")



