# AgroMind - Fiche Complete Soutenance

## 1) Vision simple du projet
AgroMind est une plateforme Smart Farming qui:
- collecte les donnees des capteurs (IoT),
- analyse l'etat des zones (regles + IA),
- genere alertes et recommandations,
- affiche le suivi sur Web et Mobile.

## 2) Architecture globale
- `back/smartfarm`: Backend FastAPI (API, logique metier, IA, DB).
- `Front`: Frontend React (interface Web).
- `agromind-mobile`: application mobile React Native.
- `mqtt`: broker Mosquitto (communication capteurs).
- `Hard`: code ESP32.

Flux end-to-end:
1. Le capteur envoie une mesure via MQTT.
2. Le backend recoit et stocke la mesure (`measurements`).
3. Le service IA analyse la mesure.
4. Le backend cree des `alerts` + `predictions`.
5. Le Front/Mobile appelle l'API et affiche dashboard + rapports.

## 3) Backend guide (fichier par fichier)
### Fichiers coeur
- `back/smartfarm/main.py`
  - point d'entree FastAPI
  - enregistre les routers
  - demarre/arrete MQTT client
  - initialise schema DB

- `back/smartfarm/app/config.py`
  - lit la configuration `.env` (DB, JWT, MQTT, CORS)

- `back/smartfarm/app/database.py`
  - connexion SQLAlchemy
  - `SessionLocal`, `Base`, `get_db()`

- `back/smartfarm/app/models.py`
  - tables DB (`users`, `farms`, `zones`, `measurements`, ...)

- `back/smartfarm/app/schemas.py`
  - validation formats input/output API

- `back/smartfarm/app/security.py`
  - auth JWT, verification utilisateur courant

### Routers (equivalent controller en pratique)
- `app/routers/auth.py`: login/signup/check.
- `app/routers/farms.py`: gestion fermes.
- `app/routers/zones.py`: gestion zones.
- `app/routers/nodes.py`: gestion noeuds capteurs.
- `app/routers/measurements.py`: historique mesures.
- `app/routers/alerts.py`: alertes.
- `app/routers/recommendations.py`: recommandations + rapports mensuels.

### Services metier
- `app/services/mqtt_service.py`: abonnement MQTT, parsing message.
- `app/services/ai_service.py`: pipeline IA complet.
- `app/services/weather_service.py`: contexte meteo.
- `app/services/report_prompt.py`: texte rapport mensuel.

### Fichiers utilitaires (pas coeur runtime)
- `check_*.py`, `inspect_db.py`, `list_users.py`, `list_user_zones.py`, `mqtt_sniffer.py`, `mqtt_simulator.py`
- role: debug/verification locale, pas flux principal.

## 4) Comment fonctionne l'IA (simple)
Point d'entree: `app/services/ai_service.py`
1. lire la mesure.
2. charger contexte zone/ferme (culture, sol, meteo).
3. evaluer regles agronomiques (`evaluate_rules`).
4. detecter risques maladies (`detect_disease_risk`).
5. predire etat via modele (`ml_engine.predict_state`).
6. calculer score global (`health_score`).
7. enregistrer resultat dans `predictions`.
8. creer alertes utiles dans `alerts` (avec anti-spam cooldown).

## 5) Base de donnees - tables a retenir
- `users`: comptes.
- `farms`: fermes utilisateur.
- `zones`: divisions de ferme.
- `nodes`: capteurs/noeuds.
- `measurements`: mesures IoT brutes.
- `alerts`: incidents detectes.
- `predictions`: score/statut/conseils IA.
- `monthly_water_entries`: saisie eau mensuelle.

Pourquoi `monthly_water_entries` est separee?
- ce sont des donnees mensuelles manuelles (pas capteur brut).
- scope flexible (`farm` ou `zone`).
- facilite reporting propre et evolutif.

## 6) Rapports mensuels: ou et comment
Les rapports ne sont pas stockes comme fichiers statiques.
Ils sont calcules dynamiquement depuis:
- `predictions`
- `alerts`
- `monthly_water_entries`

Endpoints:
- `GET /api/reports/monthly/{zone_id}?month=YYYY-MM`
- `GET /api/reports/monthly/farm/{farm_id}?month=YYYY-MM`
- `GET|PUT|DELETE /api/reports/monthly-water`

## 7) Frontend: comment l'expliquer sans confusion
En React, on n'a pas "controllers" comme backend.
- `App.js`: routes front (`react-router`).
- `pages/`: ecrans.
- `components/`: blocs UI reutilisables.
- `hooks/`: logique de donnees.
- `context/`: etat global (auth).

Donc:
- "controller" = surtout cote backend (`routers` + `services`).

## 8) Securite (question prof tres probable)
### Deja implemente
1. Authentification JWT.
2. Autorisation par appartenance (user ne voit que ses fermes/zones).
3. Validation backend des parametres.
4. Separation Front/Back (pas acces direct DB depuis front).
5. ORM SQLAlchemy (reduction risque injection SQL).

### Limites a reconnaitre (reponse pro)
1. secret par defaut a externaliser en prod.
2. pas de rate limiting anti brute-force.
3. JWT simple sans mecanisme refresh avance.
4. CORS a durcir en production.

Reponse orale prete:
"Pour la securite, j'ai mis JWT, controle d'acces par proprietaire, validations serveur et separation stricte front/back. Pour une version production, je prevois rate limiting, gestion forte des secrets et cycle access/refresh token."

## 9) Submodule Front - probleme Git (important)
Constat:
- `Front` etait traite comme submodule (gitlink), ce qui bloque souvent les collaborateurs.

Risque:
- quelqu'un clone le repo principal sans recuperer `Front` correctement.

Solution recommandee:
- convertir `Front` en dossier Git normal dans le repo principal.

## 10) Questions techniques + reponses courtes
Q: Objectif principal du projet?
A: Transformer la data IoT en decisions actionnables pour le fermier.

Q: Pourquoi FastAPI?
A: performance, typing, structure claire, docs auto.

Q: Difference alerts/predictions?
A: alert = incident immediat; prediction = etat global intelligent.

Q: Comment eviter le spam alertes?
A: cooldown + verification alertes non resolues.

Q: Si meteo externe tombe?
A: systeme continue avec regles locales + capteurs (degradation gracieuse).

Q: Ou sont les rapports?
A: en DB (agregation depuis `alerts`, `predictions`, `monthly_water_entries`).

Q: Que faire avec 1 semaine de plus?
A: plus de tests automatiques + monitoring/observabilite.

## 11) Pitch 45 secondes
"AgroMind collecte les donnees capteurs via MQTT, les centralise dans un backend FastAPI, puis applique une analyse hybride regles + IA pour evaluer la sante des zones. Les alertes et predictions sont historisees en base, ce qui permet des rapports mensuels fiables par zone et par ferme. Le frontend web/mobile consomme ces APIs pour donner une supervision temps reel et des recommandations pratiques."

## 12) Plan oral pour repondre sans stress
1. commencer par l'objectif metier (1 phrase).
2. decrire le flux capteur -> API -> IA -> UI.
3. citer 3 fichiers backend coeur.
4. expliquer difference alert/prediction.
5. terminer par securite + limites + ameliorations.
