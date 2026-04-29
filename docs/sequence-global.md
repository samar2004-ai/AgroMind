# Diagramme de Sequence Global - AgroMind

## PlantUML

```plantuml
@startuml
title AgroMind - Diagramme de Sequence Global
autonumber

actor Agriculteur as User
participant "Frontend React" as Front
participant "API FastAPI" as API
participant "Service MQTT" as MQTTService
participant "Broker MQTT" as Broker
database "PostgreSQL/SQLite" as DB
participant "Moteur IA" as AI

== Authentification ==
User -> Front: Saisir email/mot de passe
Front -> API: POST /api/auth/login
API -> DB: Verifier utilisateur
DB --> API: Utilisateur valide
API --> Front: JWT + profil
Front --> User: Acces dashboard

== Ingestion capteurs ==
participant "ESP32" as ESP32
ESP32 -> Broker: Publish mesures
MQTTService -> Broker: Subscribe topic capteurs
Broker --> MQTTService: Message mesure
MQTTService -> DB: Inserer Measurement

== Consultation temps reel ==
loop Toutes les 3 secondes
  Front -> API: GET /api/measurements/latest?zone_id=...
  API -> DB: Lire derniere mesure
  DB --> API: Measurement
  API --> Front: JSON mesure
end
Front --> User: Affichage dashboard

== Analyse IA et alertes ==
API -> AI: Evaluer etat zone
AI --> API: Score + recommandations
API -> DB: Inserer Prediction / Alert
Front -> API: GET /api/alerts + /api/recommendations
API -> DB: Lire alertes/recommandations
DB --> API: Resultats
API --> Front: JSON
Front --> User: Alertes + conseils

== Rapport mensuel ==
User -> Front: Demander rapport (mois)
Front -> API: GET /api/reports/monthly/{zone_id}?month=YYYY-MM
API -> DB: Agreger mesures/predictions/alertes
DB --> API: Donnees consolidees
API --> Front: Rapport mensuel JSON
Front --> User: Vue rapport + Export PDF

@enduml
```

## Fichier source lie

- `docs/sequence-global.puml`
