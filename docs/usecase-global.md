# Diagramme de Cas d'Utilisation Global - AgroMind

Ce fichier contient la version texte du diagramme global.

## PlantUML

```plantuml
@startuml
left to right direction
skinparam packageStyle rectangle
skinparam shadowing false

title AgroMind - Diagramme de Cas d'Utilisation Global

actor "Agriculteur" as Farmer
actor "Capteur ESP32" as ESP32
actor "Broker MQTT" as MQTT

rectangle "Système AgroMind" {
  usecase "S'inscrire / Se connecter" as UC1
  usecase "Configurer ferme et zones" as UC2
  usecase "Ajouter / gérer noeuds" as UC3
  usecase "Consulter dashboard temps réel" as UC4
  usecase "Voir historique des mesures" as UC5
  usecase "Recevoir alertes" as UC6
  usecase "Consulter recommandations IA" as UC7
  usecase "Générer rapport mensuel" as UC8
  usecase "Exporter rapport PDF" as UC9
  usecase "Gérer paramètres utilisateur" as UC10

  usecase "Publier mesures capteurs" as UC11
  usecase "Ingestion MQTT -> Base de données" as UC12
  usecase "Analyser mesures IA" as UC13
  usecase "Déclencher alertes automatiques" as UC14
}

Farmer --> UC1
Farmer --> UC2
Farmer --> UC3
Farmer --> UC4
Farmer --> UC5
Farmer --> UC6
Farmer --> UC7
Farmer --> UC8
Farmer --> UC9
Farmer --> UC10

ESP32 --> UC11
MQTT --> UC12

UC11 --> UC12
UC12 --> UC4
UC12 --> UC5
UC12 --> UC13
UC13 --> UC7
UC13 --> UC14
UC14 --> UC6
UC8 --> UC9

@enduml
```

## Fichier source lié

- `docs/usecase-global.puml`
