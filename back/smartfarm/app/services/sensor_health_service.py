"""Sensor-level health checks derived from real node measurements."""

from __future__ import annotations

import math
from typing import Any


STATUS_LABELS = {
    "operational": "Operationnel",
    "warning": "A verifier",
    "fault": "En panne",
    "offline": "Hors ligne",
}


SENSOR_DEFINITIONS = {
    "DHT22": {
        "function": "Temperature/Humidite air",
        "mode": "all",
        "fields": [
            {"attr": "temp_air", "key": "temperature", "label": "temperature air", "min": -20.0, "max": 70.0},
            {"attr": "hum_air", "key": "humidity", "label": "humidite air", "min": 0.0, "max": 100.0},
        ],
    },
    "RS485": {
        "function": "Humidite sol/Temp/EC",
        "mode": "all",
        "fields": [
            {"attr": "hum_sol", "key": "soilHumidity", "label": "humidite sol", "min": 0.0, "max": 100.0},
            {"attr": "temp_sol", "key": "soilTemperature", "label": "temperature sol", "min": -10.0, "max": 70.0},
            {"attr": "ec_sol", "key": "soilEC", "label": "EC sol", "min": 0.0, "max": 20000.0},
        ],
    },
    "BH1750": {
        "function": "Rayonnement",
        "mode": "all",
        "fields": [
            {"attr": "light_lux", "key": "light", "label": "luminosite", "min": 0.0, "max": 130000.0},
        ],
    },
    "MQ135": {
        "function": "Qualite air",
        "mode": "any",
        "fields": [
            {"attr": "air_quality_ppm", "key": "airQualityPPM", "label": "CO2 estime", "min": 0.0, "max": 20000.0},
            {"attr": "air_gas_ppm", "key": "gasPPM", "label": "gaz", "min": 0.0, "max": 20000.0},
            {"attr": "mq135_raw", "key": "mq135Raw", "label": "MQ135 raw", "min": 0.0, "max": 4095.0},
        ],
        "warning_fields": [
            {"attr": "mq135_raw", "label": "MQ135 raw", "min": 1.0, "max": 4094.0},
        ],
    },
}


def _as_finite_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return number


def _is_error_sentinel(number: float) -> bool:
    # The ESP32 firmware writes -1 when DHT22/RS485 reads fail.
    return abs(number + 1.0) < 0.000001


def _field_issue(field: dict[str, Any], value: Any) -> str | None:
    number = _as_finite_float(value)
    if number is None:
        return "donnee absente"
    if _is_error_sentinel(number):
        return "valeur erreur -1"
    min_value = field.get("min")
    max_value = field.get("max")
    if min_value is not None and number < float(min_value):
        return "valeur impossible"
    if max_value is not None and number > float(max_value):
        return "valeur impossible"
    return None


def _field_is_valid(field: dict[str, Any], value: Any) -> bool:
    return _field_issue(field, value) is None


def _status_payload(
    status: str,
    *,
    reason: str,
    fields: dict[str, Any] | None = None,
    function: str | None = None,
) -> dict[str, Any]:
    return {
        "status": status,
        "label": STATUS_LABELS.get(status, status),
        "reason": reason,
        "function": function,
        "fields": fields or {},
    }


def _sensor_values(measurement: Any, fields: list[dict[str, Any]]) -> dict[str, Any]:
    return {field["key"]: getattr(measurement, field["attr"], None) for field in fields}


def build_sensor_health(measurement: Any, *, is_online: bool) -> dict[str, dict[str, Any]]:
    """Return health by physical sensor using only the latest real measurement."""
    if not is_online or measurement is None:
        reason = "Noeud hors ligne" if not is_online else "Aucune mesure recue"
        return {
            name: _status_payload(
                "offline",
                reason=reason,
                function=definition.get("function"),
            )
            for name, definition in SENSOR_DEFINITIONS.items()
        }

    health: dict[str, dict[str, Any]] = {}
    for name, definition in SENSOR_DEFINITIONS.items():
        fields = list(definition.get("fields") or [])
        values = _sensor_values(measurement, fields)
        mode = definition.get("mode", "all")

        if mode == "any":
            valid_count = sum(1 for field in fields if _field_is_valid(field, getattr(measurement, field["attr"], None)))
            if valid_count <= 0:
                health[name] = _status_payload(
                    "fault",
                    reason="aucune mesure valide recue",
                    fields=values,
                    function=definition.get("function"),
                )
                continue
        else:
            issues = [
                f"{field['label']}: {issue}"
                for field in fields
                for issue in [_field_issue(field, getattr(measurement, field["attr"], None))]
                if issue
            ]
            if issues:
                health[name] = _status_payload(
                    "fault",
                    reason="; ".join(issues),
                    fields=values,
                    function=definition.get("function"),
                )
                continue

        warnings = []
        for field in definition.get("warning_fields") or []:
            number = _as_finite_float(getattr(measurement, field["attr"], None))
            if number is None:
                continue
            min_value = field.get("min")
            max_value = field.get("max")
            if min_value is not None and number < float(min_value):
                warnings.append(f"{field['label']}: valeur extreme")
            elif max_value is not None and number > float(max_value):
                warnings.append(f"{field['label']}: valeur extreme")

        if warnings:
            health[name] = _status_payload(
                "warning",
                reason="; ".join(warnings),
                fields=values,
                function=definition.get("function"),
            )
        else:
            health[name] = _status_payload(
                "operational",
                reason="mesures valides recues",
                fields=values,
                function=definition.get("function"),
            )

    return health


def has_sensor_issue(sensor_health: dict[str, dict[str, Any]] | None) -> bool:
    if not sensor_health:
        return False
    return any(
        str(item.get("status") or "").lower() in {"fault", "warning"}
        for item in sensor_health.values()
        if isinstance(item, dict)
    )
