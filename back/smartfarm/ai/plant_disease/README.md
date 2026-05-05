# Module IA Maladies (AgroMind)

Ce dossier sert a entrainer **le modele de scan maladie** utilise par le backend AgroMind.

## Objectif
- Utiliser le dataset `PlantVillage` local.
- Entrainer un modele propre (MobileNetV2 transfer learning).
- Exporter directement:
  - `back/smartfarm/app/services/models/plant_disease_model.h5`
  - `back/smartfarm/app/services/models/class_labels.json`

## Prerequis
- Dataset present dans:
  - `back/smartfarm/ai/datasets/raw/PlantVillage/train`
  - `back/smartfarm/ai/datasets/raw/PlantVillage/val`
- Python env avec TensorFlow installe.

## 1) Verifier le dataset
```powershell
cd back/smartfarm
python ai/plant_disease/inspect_dataset.py
```

## 2) Entrainer le modele
```powershell
cd back/smartfarm
python ai/plant_disease/train_model.py
```

Par defaut, le training garde seulement les cultures:
- tomate
- pomme de terre
- vigne
- poivron
- pomme

Tu peux changer:
```powershell
python ai/plant_disease/train_model.py --include-crops tomato,potato,grape,pepper,apple
```

Smoke test rapide (debug):
```powershell
python ai/plant_disease/train_model.py --epochs-head 1 --epochs-finetune 0 --max-train-batches 40 --max-val-batches 10
```

## 3) Redemarrer le backend
Apres export modele/labels:
```powershell
cd back/smartfarm
py -3.12 -m uvicorn main:app --host 0.0.0.0 --port 8000
```

## Notes
- `olive` est prevu dans la config, mais absent du PlantVillage standard.
- Si tu ajoutes un dataset olive plus tard, il suffit de l'ajouter dans `train/` et `val/` avec prefixe `Olive___`.
- Le script force `KERAS_HOME` vers `back/smartfarm/ai/.keras_cache` pour eviter les erreurs de droits Windows.
- Si ImageNet ne peut pas etre telecharge, le script tente un bootstrap via `app/services/models/plant_disease_model.h5`.
