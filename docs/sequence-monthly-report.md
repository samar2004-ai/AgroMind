# Diagramme de Sequence - Rapport Mensuel (AgroMind)

## PlantUML

```plantuml
@startuml
title AgroMind - Diagramme de Sequence (Rapport Mensuel)
autonumber

actor "Agriculteur" as User
participant "Web MonthlyReport.jsx / Mobile Reports.js" as Front
participant "API /api/reports" as API
participant "Security get_current_user" as Auth
database "DB (Farms/Zones/Measurements/Alerts/Predictions/MonthlyWater)" as DB
participant "Export Web\nhtml2canvas + jsPDF" as WebPdf
participant "Export Mobile\nExpo Print + Sharing" as MobilePdf

User -> Front: Choisir un mois
Front -> Front: Lire token et ferme/zone
Front -> API: GET /monthly-water?month=YYYY-MM&farm_id=...
Front -> API: GET /monthly/farm/{farm_id}?month=YYYY-MM&include_text=true

API -> Auth: Verifier JWT + utilisateur courant
Auth -> DB: Charger utilisateur
DB --> Auth: user / none

alt Token invalide/expire
  Auth --> API: 401 Unauthorized
  API --> Front: 401
  Front --> User: Session expiree
else Token valide
  API -> DB: Verifier acces ferme/zone
  API -> DB: Charger mesures, alertes, predictions, compteurs eau
  API -> API: Calcul KPI, alertes, eau, recommandations
  API --> Front: 200 JSON rapport + compteurs
  Front --> User: Affichage du rapport mensuel
end

== Validation compteurs eau ==
alt Mois passe deja valide
  Front --> User: Champs verrouilles, consultation/export uniquement
else Mois courant ou mois passe non valide
  User -> Front: Saisir debut, fin, ajouts eau
  Front -> API: PUT /monthly-water
  API -> DB: Enregistrer compteurs mensuels
  API --> Front: Compteurs valides
end

== Export PDF ==
User -> Front: Cliquer Exporter le rapport
alt Mois courant/futur ou compteurs invalides
  Front --> User: Export final indisponible
else Mois passe + compteurs valides
  alt Web
    Front -> WebPdf: Capturer le rapport et generer PDF
    WebPdf --> User: Telechargement PDF
  else Mobile
    Front -> MobilePdf: Generer PDF depuis HTML puis partager
    MobilePdf --> User: Partage du PDF
  end
end

@enduml
```

## Fichier source lie

- `docs/sequence-monthly-report.puml`
