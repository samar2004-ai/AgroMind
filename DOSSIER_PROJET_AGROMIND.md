# Dossier Projet AgroMind (Architecture + Fonctionnement)

Date: 2026-04-24

## 1) Vision du projet
AgroMind est une plateforme Smart Farming complete qui relie:
- des noeuds IoT ESP32 + capteurs terrain,
- un broker MQTT,
- un backend FastAPI + base SQL,
- un frontend web React,
- une application mobile React Native (Expo).

Objectif: surveiller des zones agricoles en temps reel, detecter des anomalies, produire des alertes et des recommandations IA exploitables par un agriculteur.

## 2) Architecture globale
### Couches
1. Couche terrain: `Hard/ESP32_FINAL_FIXED.ino`
2. Couche transport: `mqtt/` (Mosquitto)
3. Couche metier/API: `back/smartfarm/`
4. Couche presentation web: `Front/`
5. Couche presentation mobile: `agromind-mobile/`

### Flux de donnees principal
1. ESP32 lit les capteurs (air, sol, lumiere, gaz).
2. ESP32 publie JSON sur topic MQTT `smartfarm/.../sensors`.
3. Backend consomme MQTT (`mqtt_service.py`), stocke en base SQL.
4. Backend lance analyse IA (regles + ML) et cree alertes/predictions.
5. Front web/mobile interroge les endpoints API (`/api/...`) en polling.
6. UI affiche dashboards, alertes, historique, recommandations.

## 3) Dossiers racine et role
| Dossier/Fichier | Role |
|---|---|
| `Front/` | Application web React (dashboard principal). |
| `back/smartfarm/` | API FastAPI, modeles SQLAlchemy, logique IA, ingestion MQTT. |
| `agromind-mobile/` | Application mobile Expo React Native. |
| `mqtt/` | Configuration broker Mosquitto (Docker compose + conf). |
| `Hard/` | Firmware ESP32 (acquisition + publication MQTT). |
| `START_ALL.bat` / `START_ALL.ps1` / `start_test_system.bat` | Scripts de demarrage local du systeme. |
| `CHECK_PREREQUISITES.bat` | Verification prerequis poste local. |
| `TEST_SIMULATEUR.bat` | Test rapide du simulateur MQTT. |
| `README.md` | Guide rapide global. |

## 4) Backend detaille (`back/smartfarm`)
### Entree et configuration
| Fichier | Role |
|---|---|
| `main.py` | Point d entree FastAPI, CORS, montage des routers, startup/shutdown MQTT. |
| `requirements.txt` | Dependances Python. |
| `.gitignore` | Exclusions git backend. |
| `app/config.py` | Chargement env vars (DB, JWT, MQTT, CORS, serveur). |
| `app/database.py` | Moteur SQLAlchemy, session DB, `get_db()`. |
| `app/logger.py` | Configuration logging. |

### Modele de donnees
| Fichier | Role |
|---|---|
| `app/models.py` | Tables: `User`, `Farm`, `Zone`, `Node`, `Measurement`, `Prediction`, `Alert`, `UserSettings`. |
| `app/schemas.py` | Schemas Pydantic request/response. |

### Securite
| Fichier | Role |
|---|---|
| `app/security.py` | Hash password, JWT token, utilisateur courant, auth optionnelle. |

### API REST
| Fichier | Endpoints principaux |
|---|---|
| `app/routers/auth.py` | `/api/auth/register`, `/api/auth/login` |
| `app/routers/farms.py` | CRUD fermes (`/api/farms...`) |
| `app/routers/zones.py` | CRUD zones (`/api/zones...`) |
| `app/routers/nodes.py` | CRUD noeuds (`/api/nodes...`) |
| `app/routers/measurements.py` | mesures live/historique, analyse IA (`/api/measurements/...`) |
| `app/routers/alerts.py` | alertes par zone, resume, recentes (`/alerts/...`) |
| `app/routers/recommendations.py` | recommandations par zone + rapports mensuels zone/ferme (`/api/recommendations/...`, `/api/reports/monthly/...`) |
| `app/routers/__init__.py` | Package routers. |

### IA et MQTT
| Fichier | Role |
|---|---|
| `app/services/mqtt_service.py` | Client MQTT backend, parse payload, auto-provision node, insertion `Measurement`, lancement IA async. |
| `app/services/ai_rules.py` | Moteur regles metier (seuils, profils culture/sol, criticite). |
| `app/services/ai_models.py` | Moteur ML demo (RandomForest + IsolationForest). |
| `app/services/ai_service.py` | Pipeline analyse complete, creation/resolution alertes, sauvegarde prediction. |

### Outils de test/maintenance backend
| Fichier | Role |
|---|---|
| `mqtt_simulator.py` | Simulation de donnees capteurs MQTT (scenarios demo). |
| `mqtt_sniffer.py` | Ecoute topics MQTT pour debug rapide. |
| `reset_db.py` | Reset base (maintenance). |
| `inspect_db.py` | Inspection rapide contenu DB. |
| `check_users.py` | Check donnees users. |
| `check_farms.py` | Check donnees farms. |
| `check_zones.py` | Check donnees zones. |
| `check_measurements.py` | Check donnees mesures. |

## 5) Frontend web detaille (`Front`)
### Base projet
| Fichier | Role |
|---|---|
| `package.json` / `package-lock.json` | Dependances et scripts CRA. |
| `README.md` | Guide frontend. |
| `structure.io` | Fichier de structure/projet (meta). |
| `.gitignore` | Exclusions git frontend. |

### Public
| Fichier | Role |
|---|---|
| `public/index.html` | Template HTML principal. |
| `public/smartfarm-bg.png` | Fond ecran login/signup. |
| `public/favicon.ico`, `logo192.png`, `logo512.png`, `manifest.json`, `robots.txt` | Assets PWA/SEO standard. |

### Entrypoint et coeur
| Fichier | Role |
|---|---|
| `src/index.js` | Mount React app. |
| `src/App.js` | Routing, layout global, guard auth, error boundary. |
| `src/context/AuthContext.jsx` | Session utilisateur, login/signup/logout, persistence localStorage. |
| `src/config/api.js` | URL API backend (`REACT_APP_API_URL` ou localhost). |

### Hooks metier
| Fichier | Role |
|---|---|
| `src/hooks/useLiveData.js` | Polling live mesures, aggregation par zone, statut zones, alertes locales, sync IA. |
| `src/hooks/useAIAnalysis.js` | Appel analyse IA d une zone. |
| `src/hooks/useNotifications.js` | Notifications navigateur + toasts anti-spam. |
| `src/hooks/useSensorData.js` | Wrapper simple autour `useLiveData`. |

### Composants partages
| Fichier | Role |
|---|---|
| `src/components/Sidebar.jsx` | Navigation laterale (sections dashboard). |
| `src/components/map/FarmMap.jsx` | Carte des zones (Leaflet). |
| `src/components/charts/Charts.jsx` | Composants graphiques Recharts. |
| `src/components/widgets/Toast.jsx` | Affichage toasts alertes. |
| `src/components/ui/AlertRow.jsx` | Ligne UI alerte reusable. |

### Utilitaires
| Fichier | Role |
|---|---|
| `src/utils/helpers.js` | Theme/couleurs/styles globaux + helpers UI. |
| `src/utils/constants.js` | Constantes globales front. |
| `src/utils/sensorHelpers.js` | Calcul statut zone / health score helper. |

### Pages (pattern modulaire)
Note: les fichiers `src/pages/X.jsx` sont surtout des re-export vers `src/pages/X/index.jsx`.

| Fichier/Bloc | Role |
|---|---|
| `src/pages/Login/` + `Login.jsx` | Ecran connexion. |
| `src/pages/Signup/` + `Signup.jsx` | Inscription multi-etapes (ferme + zones). |
| `src/pages/HomeScroll/` + `HomeScroll.jsx` | Page qui assemble toutes sections en scroll vertical. |
| `src/pages/Dashboard/` + `Dashboard.jsx` | Dashboard principal live + IA + map + courbes. |
| `src/pages/AlertsRecommendations/` | Vue alertes + recommandations. |
| `src/pages/History/` + `History.jsx` | Historique mesures + tableau. |
| `src/pages/Reports/` + `Reports.jsx` | KPIs mensuels + export PDF. |
| `src/pages/Nodes/` + `Nodes.jsx` | Vue noeuds ESP32 + metriques par noeud. |
| `src/pages/SettingsFarmSetup/` + `SettingsFarmSetup.jsx` | Gestion ferme/zones/noeuds + parametres utilisateur. |
| `src/pages/FarmerMode/` + `FarmerMode.jsx` | Mode terrain simplifie. |
| `src/pages/Smartfarmlogo/` + `Smartfarmlogo.jsx` | Composant logo visuel. |

## 6) Mobile detaille (`agromind-mobile`)
### Base
| Fichier | Role |
|---|---|
| `package.json` / `package-lock.json` | Dependances mobile. |
| `app.json` | Config Expo app. |
| `index.js` | Entrypoint React Native. |
| `App.js` | Shell principal, auth gating, tabs internes. |
| `global.css` | Styles globaux NativeWind. |
| `babel.config.js`, `metro.config.js`, `tailwind.config.js` | Tooling Expo/Metro/Tailwind. |
| `.gitignore` | Exclusions git mobile. |
| `App.js.test` | Test de base app. |
| `assets/*` | Icones/splash/favicons mobile. |

### Mobile metier
| Fichier | Role |
|---|---|
| `src/api/api.js` | Client API backend mobile. |
| `src/context/AuthContext.js` | Auth mobile. |
| `src/context/ThemeContext.js` | Theme clair/sombre mobile. |
| `src/hooks/useLiveData.js` | Live data mobile. |
| `src/hooks/useAIAnalysis.js` | Analyse IA mobile. |
| `src/utils/constants.js`, `sensorHelpers.js`, `signupConstants.js` | Constantes et helpers mobile. |
| `src/components/Card.js`, `SchematicMap.js` | UI mobile reusable. |
| `src/screens/Dashboard.js` | Dashboard mobile. |
| `src/screens/Alerts.js` | Alertes mobile. |
| `src/screens/Nodes.js` | Noeuds mobile. |
| `src/screens/Reports.js` | Rapports mobile. |
| `src/screens/Settings.js` | Parametres mobile. |
| `src/screens/FarmerMode.js` | Mode terrain mobile. |
| `src/screens/Login.js` | Login mobile. |
| `src/screens/Signup.js` | Signup mobile. |

## 7) MQTT (`mqtt`)
| Fichier | Role |
|---|---|
| `docker-compose.yml` | Lance broker Mosquitto en conteneur. |
| `mosquitto.conf` | Configuration broker (ports/websocket/log/etc). |

## 8) Firmware (`Hard`)
| Fichier | Role |
|---|---|
| `ESP32_FINAL_FIXED.ino` | Firmware complet: WiFi + MQTT + lecture capteurs + publication JSON + boucles reconnect. |

## 9) Fonctionnalites metier cle
1. Authentification JWT (register/login).
2. Gestion multi-ferme / multi-zone / multi-noeud.
3. Ingestion temps reel via MQTT.
4. Stockage historique des mesures capteurs.
5. Analyse IA hybride:
   - regles metier contextuelles (culture + type de sol),
   - modele ML de classification + detection anomalie.
6. Generation et suivi d alertes (criticite, resolution auto).
7. Recommandations d actions agronomiques.
8. Dashboard live web + mode terrain.
9. Ecran noeuds (etat, batterie, metriques capteurs).
10. Rapports mensuels web sur donnees reelles (zone + ferme) + export PDF print natif.
11. Application mobile parallele (React Native Expo).

## 10) Fonctionnement API (resume de bout en bout)
1. Login web/mobile -> token JWT.
2. UI lit fermes/zones/noeuds associes a l utilisateur.
3. UI poll `/api/measurements/latest_all_nodes` toutes les quelques secondes.
4. UI met a jour graphiques, statut zones, alertes visuelles.
5. UI appelle `/api/measurements/analysis/{zone_id}` pour insights IA.
6. Backend calcule recommandations + score de sante.
7. UI affiche action recommandee en priorite.

## 11) Forces du projet pour soutenance
1. Architecture complete IoT -> MQTT -> API -> IA -> UI.
2. Separation claire des responsabilites (services/routers/hooks/pages).
3. Contexte agronomique pris en compte (culture + sol).
4. Double canal front: web + mobile.
5. Capacite demo robuste via simulateur MQTT scenarios.

## 12) Limites connues (honnetes a expliquer au jury)
1. Les modeles ML sont de type demo (entrainement dummy), pas encore modele terrain reel.
2. Polling HTTP (pas websocket) pour le live UI.
3. Certaines preferences settings sont locales front (pas toutes persistantes backend).
4. La consommation eau mensuelle repose sur saisie compteur debut/fin (validation front), pas sur telemetrie compteur automatique.
5. Les tests backend automatises restent a renforcer.

## 13) Rapport mensuel: logique actuelle (mise a jour)
1. L utilisateur choisit un mois (`YYYY-MM`).
2. Backend calcule les indicateurs depuis la base sur la periode:
   - score moyen sante,
   - statut global,
   - alertes totales/critique,
   - recommandations prioritaires.
3. Deux modes:
   - zone (`/api/reports/monthly/{zone_id}`),
   - ferme globale (`/api/reports/monthly/farm/{farm_id}`) avec synthese par zone.
4. Export PDF: rendu `window.print()` + CSS `@media print` pour un resultat propre (graphiques inclus).
5. Partie conservation eau:
   - consommation relevee = compteur fin - compteur debut,
   - comparaison au mois precedent pour visualiser gain/perte.
## 14) Questions jury probables + reponses courtes
1. Pourquoi MQTT?
   - Protocole leger adapte IoT, faible latence, publication/subscription scalable.
2. Pourquoi FastAPI?
   - Rapide, typing fort, documentation auto Swagger, integration simple avec SQLAlchemy.
3. Comment la securite est geree?
   - JWT Bearer + hash password + controle d acces par ferme/zone/noeud.
4. Comment l IA decide?
   - Regles metier contextuelles + score ML + calcul health score global.
5. Que se passe-t-il si un noeud disparait?
   - UI le voit hors ligne, dernieres mesures restent historiques, alertes peuvent signaler ecarts.
6. Comment passer en production?
   - Externaliser secrets/env, base durable, monitoring, CI/CD, vrai modele ML entraine, tests automatises.

## 15) Resume final a retenir
AgroMind est une plateforme IoT agricole modulaire qui collecte des mesures terrain en temps reel, les analyse avec une IA hybride, puis fournit des alertes et recommandations exploitables sur web et mobile.
