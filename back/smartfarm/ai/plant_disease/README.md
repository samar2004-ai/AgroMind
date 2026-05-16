# Module IA Maladies (AgroMind)

Ce dossier sert a entrainer **le modele de scan maladie** utilise par le backend AgroMind.

## Objectif
- Utiliser un dataset prepare (`agromind_26`) construit depuis:
  - PlantVillage (tomate, pomme de terre, vigne, poivron, pomme)
  - Dataset olive (archive (3))
- Entrainer un modele propre (MobileNetV2 transfer learning).
- Exporter directement:
  - `back/smartfarm/app/services/models/plant_disease_model.h5`
  - `back/smartfarm/app/services/models/class_labels.json`

## Prerequis
- Datasets raw presents dans:
  - `back/smartfarm/ai/datasets/raw/PlantVillage/{train,val}`
  - `back/smartfarm/ai/datasets/raw/archive (3)/dataset/{train,test}`
- Python env avec TensorFlow installe.

## 0) Preparer le dataset combine (inclut olive)
```powershell
cd back/smartfarm
python ai/plant_disease/prepare_agromind_dataset.py --mode hardlink
```

## 0-bis) Preparer un subset "essentiel" (plus stable pour demo ferme)
Ce subset garde seulement les cultures les plus utiles en ferme AgroMind
(tomate, pomme de terre, piment, olivier) et limite les classes tres sur-representees.

```powershell
cd back/smartfarm
python ai/plant_disease/prepare_essential_subset.py --clear-output --mode hardlink --include-crops tomato,potato,pepper,olive --max-train-per-class 1200 --max-val-per-class 300
```

## 1) Verifier le dataset
```powershell
cd back/smartfarm
python ai/plant_disease/inspect_dataset.py
```

## 2) Entrainer le modele
```powershell
cd back/smartfarm
python ai/plant_disease/train_model.py
# ou (launcher rapide)
python ai/plant_disease/train_plant_disease.py
```

Pour entrainer sur le subset essentiel:
```powershell
python ai/plant_disease/train_model.py --dataset-root ai/datasets/processed/agromind_essential --include-crops tomato,potato,pepper,olive
```

Par defaut, le training garde seulement les cultures:
- tomate
- pomme de terre
- vigne
- poivron
- pomme
- olivier

Tu peux changer:
```powershell
python ai/plant_disease/train_model.py --include-crops tomato,potato,grape,pepper,apple,olive
```

Smoke test rapide (debug):
```powershell
python ai/plant_disease/train_model.py --epochs-head 1 --epochs-finetune 0 --max-train-batches 40 --max-val-batches 10
```

Training conseille (qualite):
```powershell
python ai/plant_disease/train_model.py --epochs-head 10 --epochs-finetune 15 --batch-size 32
```

Training safe potato-only (demo rapide, timeout auto):
```powershell
cd back/smartfarm
powershell -ExecutionPolicy Bypass -File ai/plant_disease/train_potato_only_safe.ps1 -MaxMinutes 55 -HeadEpochs 4 -FineTuneEpochs 2 -BatchSize 16
```

Training safe "ferme essentielle" (tomate/pomme de terre/piment/olivier):
```powershell
cd back/smartfarm
powershell -ExecutionPolicy Bypass -File ai/plant_disease/train_farm_essential_safe.ps1 -MaxMinutes 60 -HeadEpochs 8 -FineTuneEpochs 4 -BatchSize 16
```

## 3) Redemarrer le backend
Apres export modele/labels:
```powershell
cd back/smartfarm
py -3.12 -m uvicorn main:app --host 0.0.0.0 --port 8000
```

## Notes
- Le dataset prepare par defaut est `back/smartfarm/ai/datasets/processed/agromind_26`.
- Les classes olive integrees sont:
  - `Olive___healthy`
  - `Olive___Peacock_spot`
  - `Olive___Aculus_olearius`
- Le script force `KERAS_HOME` vers `back/smartfarm/ai/.keras_cache` pour eviter les erreurs de droits Windows.
- Si ImageNet ne peut pas etre telecharge, le script tente un bootstrap via `app/services/models/plant_disease_model.h5`.
- Le script sauvegarde aussi un checkpoint `plant_disease_best.keras` puis recharge automatiquement le meilleur avant export final.
- Le script `train_potato_only_safe.ps1` cree un backup modele/labels avant entrainement et stoppe automatiquement apres le timeout.
- Le script `train_farm_essential_safe.ps1` prepare d'abord un subset essentiel equilibre puis lance le training avec timeout.
