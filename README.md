# AgroMind

Plateforme Smart Farm avec:
- frontend React (`Front/`)
- backend FastAPI (`back/smartfarm/`)
- broker MQTT Mosquitto (`mqtt/`)
- firmware ESP32 (`Hard/ESP32_FINAL_FIXED.ino`)

## Structure du projet

```text
AgroMind/
|- Front/                     # UI React (dashboard, alertes, historique, rapports)
|- back/smartfarm/            # API FastAPI + DB + ingestion MQTT
|- mqtt/                      # docker-compose + config Mosquitto
|- Hard/                      # firmware ESP32
|- CHECK_PREREQUISITES.bat    # verifie prerequis locaux
|- start_test_system.bat      # lance mosquitto + backend + simulateur + front
|- TEST_SIMULATEUR.bat        # test rapide du simulateur
|- DOSSIER_PROJET_AGROMIND.md # dossier complet (architecture + fonctionnement)
```

## Prerequis

- Docker Desktop (avec Docker Compose)
- Python 3.10+ (avec environnement virtuel)
- Node.js 18+ et npm

## Demarrage rapide (recommande)

1. Verifier les prerequis:
```bat
CHECK_PREREQUISITES.bat
```

2. Lancer tout le systeme:
```bat
start_test_system.bat
```

3. Ouvrir:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- Swagger API: `http://localhost:8000/docs`

## Mode PostgreSQL local (recommande)

Le projet est configure pour utiliser PostgreSQL local:
- URL backend (dans `back/smartfarm/.env`): `postgresql+psycopg://smartfarm_user:123456@127.0.0.1:5432/smartfarm_db`
- creer user/db (une seule fois):
```sql
CREATE USER smartfarm_user WITH PASSWORD '123456';
CREATE DATABASE smartfarm_db OWNER smartfarm_user;
GRANT ALL PRIVILEGES ON DATABASE smartfarm_db TO smartfarm_user;
```

Demarrage minimal:
```powershell
cd back/smartfarm
python main.py
```

Ou lancement automatique complet:
- `START_ALL.bat` (Windows CMD)
- `START_ALL.ps1` (PowerShell)
- `start_test_system.bat` (mode test avec simulateur)

## Demarrage manuel (si besoin)

## 1) MQTT broker
```powershell
cd mqtt
docker-compose up
```

## 2) Backend
```powershell
cd back
.venv\Scripts\Activate.ps1
cd smartfarm
python main.py
```

## 3) Simulateur capteurs MQTT
```powershell
cd back
.venv\Scripts\Activate.ps1
cd smartfarm
python mqtt_simulator.py
```

## 4) Frontend
```powershell
cd Front
npm start
```

## Fonctionnement global

1. ESP32 (ou simulateur) publie des mesures sur MQTT.
2. `mqtt_service.py` consomme les messages et enregistre en base.
3. Le frontend interroge l'API (`/api/measurements/latest`) toutes les 3 secondes.
4. Le dashboard affiche metriques, alertes, historique et carte des zones.

## Rapports mensuels (etat actuel)

- Le rapport mensuel est **base sur les donnees reelles en base** du mois choisi (`YYYY-MM`):
  - `Prediction` (score/statut),
  - `Alert` (volume/criticite),
  - recommandations IA consolidees.
- Scope supporte:
  - `GET /api/reports/monthly/{zone_id}` pour une zone,
  - `GET /api/reports/monthly/farm/{farm_id}` pour un rapport global ferme (toutes zones).
- Export PDF:
  - utilise `window.print()` + `@media print` (pas `html2canvas`),
  - meilleur rendu des graphiques Recharts.
- Eau (conservation):
  - saisie manuelle `compteur debut/fin` par mois,
  - calcul: `consommation = fin - debut`,
  - comparaison au mois precedent pour mesurer l'amelioration.

## Notes utiles

- `Front` est un sous-projet Git (submodule).
- Le build frontend se fait avec:
```powershell
cd Front
npm run build
```
- Les scripts batch sont optimises pour environnement Windows.

## Documentation interne

- Dossier complet projet: `DOSSIER_PROJET_AGROMIND.md`
