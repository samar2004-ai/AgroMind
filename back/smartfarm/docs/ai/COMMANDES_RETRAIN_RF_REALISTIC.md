# Commandes - Retrain RandomForest (Realistic)

Exécuter depuis:

`c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm`

## 1) Activer l'environnement Python

```powershell
..\..\..\.venv\Scripts\activate
```

## 2) Lancer le ré-entraînement réaliste (RF + matrice)

```powershell
python tools\retrain_health_rf_realistic.py
```

## 3) Vérifier les fichiers générés

```powershell
Get-Item ai\datasets\generated\health_training_data_realistic.csv
Get-Item ai\models\health_rf_model.pkl
Get-Item ai\models\health_rf_model_backup_before_realistic.pkl
Get-Item docs\images\figure_confusion_matrix_health_rf_realistic.csv
Get-Item docs\images\figure_confusion_matrix_health_rf_realistic.png
Get-Item docs\ai\health_rf_realistic_report.txt
Get-Item docs\ai\health_rf_realistic_metrics.json
```

## 4) Re-export de la matrice sur le dataset standard (optionnel)

```powershell
python tools\export_confusion_matrix_health.py
```

## Notes importantes

- Le script conserve les colonnes de ton projet:
  `temperature, humidity, soilHumidity, soilTemperature, soilEC, light, ppm, target`.
- Ordre des classes utilisé:
  `NORMAL, WARNING, CRITICAL`.
- Le script crée un backup du modèle précédent avant remplacement.
