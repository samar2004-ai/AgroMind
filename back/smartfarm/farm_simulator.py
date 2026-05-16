import math
import random
import threading
import time

import requests

BASE_URL = "http://localhost:8000"
ENDPOINT = "/api/measurements"
LOGIN_ENDPOINT = "/api/auth/login"
INTERVAL_SECONDS = 10
AUTH_TOKEN = ""
AUTH_EMAIL = "samarbenabderrahmen@gmail.com"  # OnePeace (modifiable)
AUTH_PASSWORD = "Azerty456&"  # Renseigner le mot de passe ici

SCENARIO = 0
SCENARIO_LOCK = threading.Lock()
RUNNING = True

SCENARIO_LABELS = {
    0: "Normal",
    1: "Zone B sous stress hydrique",
    2: "Zone C critique multi-capteurs",
    3: "Recuperation apres irrigation",
}

NODES = [
    # Onepeace (current DB): zones 22/23/24
    {"zone_id": 22, "node_id": "SIM_INSTALL_REG6_ZA_01", "zone_name": "Zone A"},
    {"zone_id": 23, "node_id": "SIM_INSTALL_REG6_ZB_01", "zone_name": "Zone B"},
    {"zone_id": 24, "node_id": "SIM_INSTALL_REG6_ZC_01", "zone_name": "Zone C"},
]


def clamp(value, low, high):
    return max(low, min(high, value))


def smooth_step(current, target, max_delta):
    delta = target - current
    if delta > max_delta:
        delta = max_delta
    elif delta < -max_delta:
        delta = -max_delta
    return current + delta


def diurnal_temp(temp_base, hour_float):
    return temp_base + 8.0 * math.sin((hour_float - 6.0) * math.pi / 12.0)


def diurnal_light(hour_float):
    if hour_float >= 20.0 or hour_float < 6.0:
        return 0.0
    raw = 40000.0 * math.sin((hour_float - 6.0) * math.pi / 14.0) + random.gauss(0.0, 1800.0)
    return clamp(raw, 0.0, 70000.0)


def get_scenario():
    with SCENARIO_LOCK:
        return SCENARIO


def set_scenario(value):
    global SCENARIO
    with SCENARIO_LOCK:
        SCENARIO = value


def input_thread():
    global RUNNING
    while RUNNING:
        try:
            raw = input().strip()
        except EOFError:
            break
        except Exception:
            continue

        if raw in {"0", "1", "2", "3"}:
            next_scenario = int(raw)
            set_scenario(next_scenario)
            print(f"[SIM] Scenario actif : {next_scenario} ({SCENARIO_LABELS[next_scenario]})")
        elif raw.lower() in {"q", "quit", "exit"}:
            RUNNING = False
            print("[SIM] Arret demande.")
        elif raw:
            print("[SIM] Entree invalide. Tape 0, 1, 2, 3 (ou q pour quitter).")


def init_zone_state(zone_id):
    base_temp = {1: 24.0, 2: 24.5, 3: 23.5}.get(zone_id, 24.0)
    initial_temp = clamp(base_temp + random.uniform(-1.0, 1.0), 22.0, 28.0)
    initial_hum_sol = random.uniform(50.0, 60.0)
    initial_hum_air = clamp(70.0 - (initial_temp - 22.0) * 0.8 + random.uniform(-2.0, 2.0), 55.0, 75.0)

    return {
        "temp_air": initial_temp,
        "hum_air": initial_hum_air,
        "hum_sol": initial_hum_sol,
        "light_lux": 0.0,
        "air_quality_ppm": random.uniform(390.0, 430.0),
        "ec_sol": random.uniform(1.3, 1.7),
        "battery_level": random.uniform(85.0, 95.0),
        "signal_strength": random.uniform(78.0, 95.0),
        "temp_sol": initial_temp - random.uniform(0.5, 1.5),
        "uptime": 0,
    }


def normal_targets(hour_float, zone_id):
    temp_base = {1: 24.0, 2: 24.5, 3: 23.5}.get(zone_id, 24.0)
    t = clamp(diurnal_temp(temp_base, hour_float), 22.0, 28.0)
    h_air = clamp(72.0 - (t - 22.0) * 1.3 + random.gauss(0.0, 1.2), 55.0, 70.0)
    h_sol = clamp(55.0 + random.gauss(0.0, 2.0), 45.0, 65.0)
    light = diurnal_light(hour_float)
    aq = clamp(410.0 + random.gauss(0.0, 16.0), 380.0, 450.0)
    ec = clamp(1.5 + random.gauss(0.0, 0.12), 1.2, 1.8)
    return t, h_air, h_sol, light, aq, ec


def scenario_targets(state, zone_id, hour_float, scenario):
    t, h_air, h_sol, light, aq, ec = normal_targets(hour_float, zone_id)

    if scenario == 1:
        if zone_id == 2:
            t = 34.0 + random.gauss(0.0, 0.5)
            h_sol = max(18.0, state["hum_sol"] - 2.0 + random.uniform(-0.2, 0.2))
            h_air = clamp(45.0 - (t - 30.0) * 0.7 + random.gauss(0.0, 1.0), 30.0, 55.0)
            aq = clamp(460.0 + random.gauss(0.0, 18.0), 420.0, 520.0)
            ec = clamp(1.9 + random.gauss(0.0, 0.08), 1.6, 2.2)
        return t, h_air, h_sol, light, aq, ec

    if scenario == 2:
        if zone_id == 2:
            t = 33.0 + random.gauss(0.0, 0.6)
            h_sol = clamp(18.0 + random.gauss(0.0, 0.8), 16.0, 20.0)
            h_air = clamp(42.0 + random.gauss(0.0, 1.3), 32.0, 52.0)
            aq = clamp(520.0 + random.gauss(0.0, 30.0), 470.0, 620.0)
            ec = clamp(2.1 + random.gauss(0.0, 0.12), 1.8, 2.5)
        elif zone_id == 3:
            t = 38.0 + random.gauss(0.0, 0.6)
            h_sol = clamp(12.0 + random.gauss(0.0, 0.9), 8.0, 15.0)
            h_air = clamp(28.0 + random.gauss(0.0, 1.2), 20.0, 40.0)
            aq = clamp(900.0 + random.gauss(0.0, 45.0), 800.0, 1050.0)
            ec = clamp(3.6 + random.gauss(0.0, 0.15), 3.2, 4.2)
        return t, h_air, h_sol, light, aq, ec

    if scenario == 3:
        if zone_id in (2, 3):
            t = clamp(diurnal_temp(24.0, hour_float) + random.gauss(0.0, 0.7), 23.0, 30.0)
            h_sol = min(50.0, state["hum_sol"] + random.uniform(2.4, 3.0))
            h_air = clamp(62.0 - (t - 24.0) * 0.8 + random.gauss(0.0, 1.1), 45.0, 72.0)
            aq = clamp(440.0 + random.gauss(0.0, 20.0), 390.0, 520.0)
            ec = clamp(state["ec_sol"] - random.uniform(0.08, 0.18), 1.4, 2.4)
        return t, h_air, h_sol, light, aq, ec

    return t, h_air, h_sol, light, aq, ec


def update_state(state, targets):
    target_temp, target_hum_air, target_hum_sol, target_light, target_aq, target_ec = targets

    state["temp_air"] = smooth_step(state["temp_air"], target_temp, 2.0)
    state["hum_air"] = smooth_step(state["hum_air"], target_hum_air, 3.0)
    state["hum_sol"] = smooth_step(state["hum_sol"], target_hum_sol, 3.0)

    state["light_lux"] = smooth_step(state["light_lux"], target_light, 12000.0)
    state["air_quality_ppm"] = smooth_step(state["air_quality_ppm"], target_aq, 120.0)
    state["ec_sol"] = smooth_step(state["ec_sol"], target_ec, 0.18)

    state["temp_sol"] = smooth_step(state["temp_sol"], state["temp_air"] - random.uniform(0.8, 1.8), 1.0)
    state["battery_level"] = clamp(state["battery_level"] - random.uniform(0.01, 0.05), 20.0, 100.0)
    state["signal_strength"] = clamp(state["signal_strength"] + random.uniform(-1.2, 1.2), 35.0, 100.0)
    state["uptime"] += INTERVAL_SECONDS

    state["temp_air"] = clamp(state["temp_air"], -10.0, 60.0)
    state["hum_air"] = clamp(state["hum_air"], 0.0, 100.0)
    state["hum_sol"] = clamp(state["hum_sol"], 0.0, 100.0)
    state["light_lux"] = clamp(state["light_lux"], 0.0, 120000.0)
    state["air_quality_ppm"] = clamp(state["air_quality_ppm"], 200.0, 2000.0)
    state["ec_sol"] = clamp(state["ec_sol"], 0.2, 8.0)


def build_payload(zone, state):
    temp_air = round(state["temp_air"], 2)
    hum_air = round(state["hum_air"], 2)
    hum_sol = round(state["hum_sol"], 2)
    temp_sol = round(state["temp_sol"], 2)
    light_lux = round(state["light_lux"], 2)
    aq_ppm = round(state["air_quality_ppm"], 2)
    ec_sol = round(state["ec_sol"], 2)

    # Include both naming styles to support existing API contracts.
    return {
        "temp_air": temp_air,
        "hum_air": hum_air,
        "hum_sol": hum_sol,
        "light_lux": light_lux,
        "air_quality_ppm": aq_ppm,
        "ec_sol": ec_sol,
        "zone_id": zone["zone_id"],
        "node_id": zone["node_id"],
        "battery_level": round(state["battery_level"], 2),
        "signal_strength": round(state["signal_strength"], 2),
        "temperature": temp_air,
        "humidity": hum_air,
        "soilHumidity": hum_sol,
        "soilTemperature": temp_sol,
        "soilEC": ec_sol,
        "light": light_lux,
        "airQualityPPM": aq_ppm,
        "airQuality": int(round(aq_ppm)),
        "uptime": state["uptime"],
    }


def authenticate():
    global AUTH_TOKEN
    if AUTH_TOKEN:
        return True
    if not AUTH_EMAIL or not AUTH_PASSWORD:
        print("[AUTH] Mot de passe manquant. Renseigne AUTH_PASSWORD dans farm_simulator.py")
        return False

    url = BASE_URL + LOGIN_ENDPOINT
    payload = {"email": AUTH_EMAIL, "password": AUTH_PASSWORD}
    try:
        response = requests.post(url, json=payload, timeout=8)
    except requests.RequestException as exc:
        print(f"[AUTH] Echec reseau login: {exc}")
        return False

    if response.status_code >= 400:
        detail = response.text
        try:
            data = response.json()
            if isinstance(data, dict) and "detail" in data:
                detail = data["detail"]
        except ValueError:
            pass
        print(f"[AUTH] Login refuse ({response.status_code}): {detail}")
        return False

    data = response.json() if response.content else {}
    token = data.get("access_token") if isinstance(data, dict) else None
    if not token:
        print("[AUTH] Login reussi mais token absent.")
        return False

    AUTH_TOKEN = str(token)
    user_data = data.get("user") if isinstance(data, dict) else {}
    farm_name = ""
    if isinstance(user_data, dict):
        farm_name = str(user_data.get("farmName") or "").strip()
    who = AUTH_EMAIL if not farm_name else f"{AUTH_EMAIL} | farm={farm_name}"
    print(f"[AUTH] OK -> {who}")
    return True


def post_measurement(zone_name, payload):
    global AUTH_TOKEN
    if not authenticate():
        print(f"[ERREUR] {zone_name} -> AUTH indisponible, mesure ignoree.")
        return

    url = BASE_URL + ENDPOINT
    headers = {"Authorization": f"Bearer {AUTH_TOKEN}"}
    try:
        response = requests.post(url, json=payload, headers=headers, timeout=8)
    except requests.RequestException as exc:
        print(f"[ERREUR] {zone_name} -> RESEAU : {exc}")
        return

    if response.status_code == 401:
        # Token expire/invalide: reauth + retry once.
        AUTH_TOKEN = ""
        if authenticate():
            headers = {"Authorization": f"Bearer {AUTH_TOKEN}"}
            try:
                response = requests.post(url, json=payload, headers=headers, timeout=8)
            except requests.RequestException as exc:
                print(f"[ERREUR] {zone_name} -> RESEAU : {exc}")
                return

    if 200 <= response.status_code < 300:
        ts = time.strftime("%H:%M:%S")
        print(
            f"[{ts}] {zone_name} | "
            f"temp: {payload['temp_air']:.1f} deg C | "
            f"hum_sol: {payload['hum_sol']:.1f}% | "
            f"light: {int(payload['light_lux'])} lux | "
            f"AQ: {int(payload['air_quality_ppm'])}ppm | "
            f"-> {response.status_code} OK"
        )
        return

    detail = response.text
    try:
        data = response.json()
        if isinstance(data, dict) and "detail" in data:
            detail = data["detail"]
    except ValueError:
        pass
    print(f"[ERREUR] {zone_name} -> HTTP {response.status_code} : {detail}")


def main():
    global RUNNING

    print("=== AgroMind Simulator ===")
    print("Scenarios disponibles : taper 0/1/2/3 + Entree pour changer")
    print("Scenario actif : 0 (Normal)")
    print(f"Auth cible : {AUTH_EMAIL}")

    if not authenticate():
        print("[AUTH] Echec authentification. Mets le bon mot de passe OnePeace dans AUTH_PASSWORD puis relance.")
        return

    listener = threading.Thread(target=input_thread, daemon=True)
    listener.start()

    zone_states = {zone["zone_id"]: init_zone_state(zone["zone_id"]) for zone in NODES}
    simulated_minutes = 8 * 60

    try:
        while RUNNING:
            hour_float = simulated_minutes / 60.0
            scenario = get_scenario()

            for zone in NODES:
                state = zone_states[zone["zone_id"]]
                targets = scenario_targets(state, zone["zone_id"], hour_float, scenario)
                update_state(state, targets)
                payload = build_payload(zone, state)
                post_measurement(zone["zone_name"], payload)

            simulated_minutes = (simulated_minutes + 10) % (24 * 60)
            time.sleep(INTERVAL_SECONDS)
    except KeyboardInterrupt:
        print("\n[SIM] Arret manuel demande (Ctrl + C).")
    finally:
        RUNNING = False


if __name__ == "__main__":
    main()
