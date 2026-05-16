import time
from datetime import datetime

import requests

BASE_URL = "http://localhost:8000"
LOGIN_ENDPOINT = "/api/auth/login"
ZONES_ENDPOINT_TEMPLATE = "/api/zones/user/{user_id}"
ANALYSIS_ENDPOINT_TEMPLATE = "/api/measurements/analysis/{zone_id}"
ALERTS_ENDPOINT = "/alerts/recent"

AUTH_EMAIL = "samarbenabderrahmen@gmail.com"  # Onepeace
AUTH_PASSWORD = "Azerty456&"  # Set your password here
INTERVAL_SECONDS = 10


def login():
    if not AUTH_EMAIL or not AUTH_PASSWORD:
        raise RuntimeError("Missing AUTH_EMAIL or AUTH_PASSWORD in ai_sanity_watch.py")

    url = BASE_URL + LOGIN_ENDPOINT
    response = requests.post(url, json={"email": AUTH_EMAIL, "password": AUTH_PASSWORD}, timeout=8)
    if response.status_code >= 400:
        detail = response.text
        try:
            data = response.json()
            if isinstance(data, dict) and "detail" in data:
                detail = data["detail"]
        except ValueError:
            pass
        raise RuntimeError(f"Login failed ({response.status_code}): {detail}")

    data = response.json() if response.content else {}
    token = data.get("access_token")
    user = data.get("user", {})
    if not token or not isinstance(user, dict):
        raise RuntimeError("Login succeeded but token/user payload is invalid.")
    return token, user


def get_json(path, token, params=None):
    headers = {"Authorization": f"Bearer {token}"}
    response = requests.get(BASE_URL + path, headers=headers, params=params, timeout=8)
    if response.status_code >= 400:
        detail = response.text
        try:
            data = response.json()
            if isinstance(data, dict) and "detail" in data:
                detail = data["detail"]
        except ValueError:
            pass
        raise RuntimeError(f"GET {path} failed ({response.status_code}): {detail}")
    return response.json()


def build_alerts_index(alerts):
    index = {}
    for item in alerts or []:
        zone_id = item.get("zone_id")
        if zone_id is None:
            continue
        bucket = index.setdefault(zone_id, {"total": 0, "high": 0, "medium": 0, "low": 0})
        bucket["total"] += 1
        crit = str(item.get("criticality") or "").lower()
        if crit in ("high", "medium", "low"):
            bucket[crit] += 1
    return index


def fmt_status(value):
    s = str(value or "").upper()
    if s == "NORMAL":
        return "STABLE"
    if s == "WARNING":
        return "ATTENTION"
    if s == "CRITICAL":
        return "CRITICAL"
    if s == "NO_DATA":
        return "NO_DATA"
    return s or "--"


def main():
    token, user = login()
    user_id = user.get("id")
    if not user_id:
        raise RuntimeError("User id missing in login response.")

    zones = get_json(ZONES_ENDPOINT_TEMPLATE.format(user_id=user_id), token)
    if not isinstance(zones, list) or len(zones) == 0:
        raise RuntimeError("No zones found for this user.")

    print("=== AI Sanity Watch ===")
    print(f"User: {AUTH_EMAIL}")
    print(f"Zones loaded: {len(zones)}")
    print("Watching every 10s: status, score, unresolved alerts")
    print("-" * 86)

    while True:
        now = datetime.now().strftime("%H:%M:%S")
        try:
            alerts = get_json(ALERTS_ENDPOINT, token, params={"limit": 300, "include_resolved": "false"})
        except Exception as exc:
            alerts = []
            print(f"[{now}] WARN alerts fetch failed: {exc}")

        alerts_index = build_alerts_index(alerts)
        print(f"[{now}] ---------------------------------------------------------------")
        for zone in zones:
            zone_id = zone.get("id")
            zone_name = zone.get("name") or f"Zone {zone_id}"
            try:
                analysis = get_json(ANALYSIS_ENDPOINT_TEMPLATE.format(zone_id=zone_id), token)
                status = fmt_status(analysis.get("zone_status"))
                score = analysis.get("health_score")
                rec = analysis.get("recommended_action") or ""
            except Exception as exc:
                status = "ERR"
                score = "--"
                rec = f"analysis error: {exc}"

            a = alerts_index.get(zone_id, {"total": 0, "high": 0, "medium": 0, "low": 0})
            rec_short = str(rec).strip()
            if len(rec_short) > 75:
                rec_short = rec_short[:72] + "..."

            print(
                f"  - {zone_name:<10} | status={status:<9} | score={str(score):>3} "
                f"| alerts={a['total']:>2} (H:{a['high']} M:{a['medium']} L:{a['low']})"
            )
            if rec_short:
                print(f"      action: {rec_short}")

        time.sleep(INTERVAL_SECONDS)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[WATCH] Stopped by user.")
    except Exception as exc:
        print(f"[WATCH] Fatal error: {exc}")
