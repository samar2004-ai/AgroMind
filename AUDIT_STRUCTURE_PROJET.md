# AUDIT STRUCTURE PROJET AGROMIND

Date: 2026-04-26

Mise a jour documentaire: 2026-04-27
- Rapports mensuels web: passage en mode dynamique base de donnees (zone + ferme).
- Endpoint ferme ajoute: `/api/reports/monthly/farm/{farm_id}`.
- Export PDF rapports: `window.print()` + `@media print` (remplace l approche `html2canvas`).
- Suivi eau mensuel: saisie compteur debut/fin + comparaison au mois precedent.

## 1) Vue globale
AgroMind est un monorepo avec 5 blocs principaux:
- `back/smartfarm`: Backend FastAPI + IA + ingestion MQTT + scripts utilitaires.
- `Front`: Frontend React web (dashboard, alertes, historique, rapports, settings).
- `agromind-mobile`: Application mobile Expo/React Native.
- `mqtt`: Broker Mosquitto Docker.
- `Hard`: Firmware ESP32.

Objectif du flux:
1. ESP32/simulateur publie des mesures sur MQTT.
2. Backend lit MQTT, enregistre les mesures, lance analyse IA.
3. Front web/mobile lit l API et affiche dashboard + recommandations.

---

## 2) Structure du repo et role des fichiers

### Racine
- `README.md`: guide rapide du projet.
- `DOSSIER_PROJET_AGROMIND.md`: dossier de presentation (architecture/fonctionnement).
- `CHECK_PREREQUISITES.bat`: verification prerequis local Windows.
- `START_ALL.bat`: lancement global (Windows CMD) -> **contient un bug** (voir section bugs).
- `START_ALL.ps1`: lancement global (PowerShell).
- `start_test_system.bat`: lancement de test (mqtt + backend + simulateur + front).
- `TEST_SIMULATEUR.bat`: test rapide simulateur.

### `mqtt/`
- `docker-compose.yml`: lance conteneur Mosquitto (ports 1883, 9001).
- `mosquitto.conf`: config broker (mqtt + websocket, anonymous true, persistence).

### `Hard/`
- `ESP32_FINAL_FIXED.ino`: firmware capteurs ESP32 + publication MQTT.

### `back/smartfarm/` (backend principal)
- `.env`: variables d environnement runtime (DB/JWT/MQTT/host).
- `.gitignore`: ignore env/venv/db/pycache.
- `main.py`: point d entree FastAPI, CORS, routers, startup/shutdown MQTT.
- `requirements.txt`: dependances Python (actuellement trop charge et mixe paquets Ubuntu).
- `docker-compose.mysql.yml`: service MySQL local (port host 3307).
- `mqtt_simulator.py`: emule mesures capteurs et publie via MQTT.
- `mqtt_sniffer.py`: lit topics MQTT pour debug.
- `inspect_db.py`: inspection base.
- `reset_db.py`: reset base.
- `check_users.py`, `check_farms.py`, `check_zones.py`, `check_measurements.py`: scripts de verification donnees.
- `backend_err.log`, `backend_out.log`: logs d execution locaux.
- `smartfarm.db-journal`: journal sqlite temporaire (fichier technique, pas metier).

### `back/smartfarm/app/`
- `__init__.py`: package app.
- `config.py`: chargement/validation des settings.
- `database.py`: engine SQLAlchemy + session factory.
- `models.py`: modeles SQLAlchemy (`User`, `Farm`, `Zone`, `Node`, `Measurement`, `Prediction`, `Alert`, `UserSettings`).
- `schemas.py`: schemas Pydantic des payloads API.
- `security.py`: hash password + JWT + current user.
- `logger.py`: configuration logging.

### `back/smartfarm/app/routers/`
- `auth.py`: register/login.
- `farms.py`: CRUD ferme.
- `zones.py`: CRUD zones + zones user.
- `nodes.py`: CRUD noeuds.
- `measurements.py`: mesures latest/history/create + analyse IA.
- `alerts.py`: alertes zone/recentes/resume.
- `recommendations.py`: recommandations + rapports.
- `__init__.py`: package routers.

### `back/smartfarm/app/services/`
- `mqtt_service.py`: client MQTT backend, parse payload, auto-provision node, insertion mesure, trigger IA.
- `ai_service.py`: pipeline IA complet (regles + ML + alertes + prediction).
- `ai_rules.py`: regles metier/contextuelles.
- `ai_models.py`: wrapper ML.
- `weather_service.py`: appel Open-Meteo + cache TTL.
- `prepare_training_data.py`, `train_models.py`: scripts entrainement/modeling.
- `ml_data/synthetic_health_data.csv`: dataset synthetique pour entrainement/demo.

### `back/smartfarm/ai/`
- `README.md`: doc bloc IA.
- `__init__.py`: package ai.
- `inference/ai_rules.py`: logique IA regles inférence.
- `inference/ai_models.py`: moteur ML inférence.
- `inference/__init__.py`: package.
- `training/config.py`: config entrainement.
- `training/prepare_data.py`: preparation dataset.
- `training/train_health_models.py`: entrainement modele sante.
- `training/utils.py`: helpers entrainement.
- `training/__init__.py`: package.
- `models/*.pkl`: modeles serializes (`health_rf_model.pkl`, `health_iso_model.pkl`, `crop_rec_model.pkl`, `crop_label_encoder.pkl`).
- `datasets/raw/*.csv`: datasets bruts (`crop_recommendation.csv`, `plant_monitor_health_data.csv`).

### `Front/` (web)
- `package.json`, `package-lock.json`: dependances/scripts React.
- `README.md`: guide frontend.
- `structure.io`: schema draw.io de structure (semblant date/partiellement obsolete).

#### `Front/public/`
- `index.html`: template HTML.
- `manifest.json`, `robots.txt`, `favicon.ico`, `logo192.png`, `logo512.png`: assets PWA/SEO.
- `smartfarm-bg.png`: background visuel.

#### `Front/src/`
- `index.js`: bootstrap React.
- `App.js`: routing + layout + auth guard + error boundary.

##### Context/Config/Hooks/Utils
- `context/AuthContext.jsx`: auth session web.
- `config/api.js`: URL backend.
- `hooks/useLiveData.js`: polling mesures + calcul statut + alertes UI.
- `hooks/useAIAnalysis.js`: appel endpoint analyse.
- `hooks/useNotifications.js`: notifications navigateur.
- `hooks/useSensorData.js`: wrapper data.
- `utils/helpers.js`, `utils/constants.js`, `utils/sensorHelpers.js`: utilitaires front.

##### Components
- `components/Sidebar.jsx`: navigation.
- `components/map/FarmMap.jsx`: carte zones.
- `components/charts/Charts.jsx`: graphes.
- `components/widgets/Toast.jsx`: toast alertes.
- `components/ui/AlertRow.jsx`: ligne alerte.

##### Pages
- Fichiers re-export: `pages/*.jsx` (barrels) redirigent vers `pages/*/index.jsx`.
- Login: `pages/Login/index.jsx`, `constants.js`, `components.jsx`.
- Signup: `pages/Signup/index.jsx`, `constants.js`, `helpers.js`, `components.jsx`.
- Dashboard: `pages/Dashboard/index.jsx`, `constants.js`, `components.jsx`.
- Alerts/Recommandations: `pages/AlertsRecommendations/index.jsx`, `constants.js`, `helpers.js`, `RecCard.jsx`.
- History: `pages/History/index.jsx`.
- Reports: `pages/Reports/index.jsx`, `MonthlyReport.jsx`, `constants.js`, `components.jsx`.
- Nodes: `pages/Nodes/index.jsx`.
- Settings: `pages/SettingsFarmSetup/index.jsx`, `constants.js`, `components.jsx`.
- HomeScroll: `pages/HomeScroll/index.jsx`.
- FarmerMode: `pages/FarmerMode/index.jsx`, `constants.js`.
- Logo: `pages/Smartfarmlogo/index.jsx`.

### `agromind-mobile/` (mobile)
- `package.json`, `package-lock.json`: dependances Expo/React Native.
- `app.json`: config Expo.
- `index.js`: bootstrap RN.
- `App.js`: shell mobile.
- `App.js.test`: test de base.
- `global.css`: styles globaux.
- `babel.config.js`, `metro.config.js`, `tailwind.config.js`: tooling.
- `assets/*`: icones/splash.

#### `agromind-mobile/src/`
- `api/api.js`: client axios + resolution URL backend.
- `context/AuthContext.js`: auth mobile.
- `context/ThemeContext.js`: theme mobile.
- `hooks/useLiveData.js`, `hooks/useAIAnalysis.js`: data/IA mobile.
- `utils/constants.js`, `utils/sensorHelpers.js`, `utils/signupConstants.js`: utilitaires.
- `components/Card.js`, `components/SchematicMap.js`: composants UI.
- `screens/Login.js`, `Signup.js`, `Dashboard.js`, `Alerts.js`, `Nodes.js`, `Reports.js`, `Settings.js`, `FarmerMode.js`: ecrans.

---

## 3) Bugs et risques detectes

### Critique
1. `START_ALL.bat` lance backend avec syntaxe PowerShell dans `cmd`.
   - Fichier: `START_ALL.bat:22`
   - Actuel: `... && ..\.venv\Scripts\Activate.ps1 ; python main.py`
   - Probleme: `cmd` ne comprend pas correctement ce flow PowerShell -> le backend peut ne pas demarrer.

2. Le backend crash si MySQL n est pas demarre (import bloque l app).
   - Fichier: `back/smartfarm/main.py:14`
   - `Base.metadata.create_all(bind=engine)` execute au chargement module, donc si DB indisponible: plantage immediate.

### Eleve
3. `requirements.txt` contient des paquets Ubuntu/systeme non portables Windows/macOS.
   - Fichier: `back/smartfarm/requirements.txt` (ex lignes 15, 19, 70, 87, 91, 93, 94, 101)
   - Impact: `pip install -r requirements.txt` peut echouer selon machine.

4. `CHECK_PREREQUISITES.bat` reference des docs inexistantes.
   - Fichier: `CHECK_PREREQUISITES.bat:162-163`
   - Fichiers mentionnes mais absents: `RESUME_SIMPLE.md`, `QUICK_START.md`.

### Moyen
5. Valeurs mutables par defaut dans schemas Pydantic (style `=[]`).
   - Fichier: `back/smartfarm/app/schemas.py` (ex lignes 22, 25, 120, 210, 211, 226)
   - Risque: etat partage/ambigu (faible avec Pydantic v2 mais mauvaise pratique).

6. Mismatch de defaults DB entre code et stack Docker (si `.env` absent).
   - Fichier: `back/smartfarm/app/config.py:21`
   - Default code: MySQL `root@localhost:3306` sans password, alors que docker local est configure en `3307` avec credentials.

### Faible
7. Encodage/accents corrompus visibles dans plusieurs scripts/messages (`DÃ©marrage`, etc.).
   - Impact: lisibilite.

8. `Front/structure.io` semble decrire des dossiers non presents (`build`, `docs`) et un ancien nom projet.
   - Impact: doc potentiellement obsolete.

9. La section rapports de ce document etait initialement basee sur une version statique du front; ce point est desormais corrige (rapports dynamiques reels).

---

## 4) Fichiers a supprimer / ignorer (recommande)

A supprimer du repo (artefacts locaux):
- `back/smartfarm/backend_err.log`
- `back/smartfarm/backend_out.log`
- `back/smartfarm/smartfarm.db-journal`
- `back/smartfarm/__pycache__/` et sous-dossiers `__pycache__/`

A ne pas versionner (si ce n est pas deja fait):
- tous les `*.log`
- `*.db-journal`
- `__pycache__/`
- fichiers temporaires OneDrive/IDE

A verifier avant suppression:
- `Front/structure.io` (si vous ne l utilisez plus pour draw.io, vous pouvez le retirer).

---

## 5) Ce que tu dois faire maintenant (ordre conseille)

1. Corriger les scripts de lancement (`START_ALL.bat`, references docs manquantes).
2. Nettoyer `requirements.txt` pour garder seulement dependances applicatives cross-platform.
3. Rendre le backend tolerant au DB down au startup (ou fallback sqlite en dev).
4. Nettoyer les artefacts (`*.log`, `*.db-journal`, `__pycache__`) + renforcer `.gitignore` racine.
5. Reintroduire un dossier `tests/` backend (les tests ont ete retires).
6. Mettre a jour la doc structure (ce fichier + README) apres nettoyage.

---

## 6) Verification rapide realisee
- Syntaxe Python: OK (`ast.parse` sur tous les `.py`).
- Import backend: KO si MySQL absent (erreur connexion confirmee).
- Inventaire fichiers: complet sur tout le repo.

