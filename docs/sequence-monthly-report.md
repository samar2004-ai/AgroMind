# Diagramme de Sequence - Rapport Mensuel (AgroMind)

## PlantUML

```plantuml
@startuml
title AgroMind - Diagramme de Sequence (Rapport Mensuel)
autonumber

actor "Agriculteur" as User
participant "MonthlyReport.jsx" as Front
participant "API /api/reports" as API
participant "Security get_current_user" as Auth
database "DB (Users/Farms/Zones/Measurements/Predictions/Alerts)" as DB
participant "Navigateur (window.print)" as Browser

User -> Front: Choisir mois + cliquer "Generer rapport"
Front -> Front: Lire token (sf_token/access_token)

alt Scope ferme
  Front -> API: GET /monthly/farm/{farm_id}?month=YYYY-MM + Bearer token
else Scope zone
  Front -> API: GET /monthly/{zone_id}?month=YYYY-MM + Bearer token
end

API -> Auth: Verifier JWT + utilisateur courant
Auth -> DB: Charger utilisateur
DB --> Auth: user / none

alt Token invalide/expire
  Auth --> API: 401 Unauthorized
  API --> Front: 401
  Front -> Front: logout()
  Front --> User: "Session expiree. Reconnecte-toi."
else Token valide
  API -> DB: Verifier acces (zone/farm appartient au user)
  alt Acces refuse
    DB --> API: mismatch
    API --> Front: 403 Access denied
    Front --> User: Message erreur
  else Ressource introuvable
    DB --> API: none
    API --> Front: 404 Not found
    Front --> User: Message erreur
  else OK
    API -> DB: Requetes predictions+alertes du mois
    API -> API: Calcul KPI (score, status, alertes, ressources, recommandations)
    API --> Front: 200 JSON rapport
    Front -> Front: setReport(report)
    Front --> User: Affichage dashboard rapport
  end
end

== Export PDF ==
User -> Front: Cliquer "Exporter PDF"
Front -> Front: Verifier compteurs eau (mois courant + precedent)
alt Donnees eau incompletes
  Front --> User: Export desactive
else Donnees valides
  Front -> Browser: window.print()
  Browser --> User: Boite impression / PDF
end

@enduml
```

## Fichier source lie

- `docs/sequence-monthly-report.puml`
