# AgroMind datasets

This folder intentionally keeps heavy image datasets out of Git.

The backend demo and disease scan do not need the training images at runtime. They use the exported model files in:

- `back/smartfarm/app/services/models/plant_disease_model.h5`
- `back/smartfarm/app/services/models/plant_disease_best.keras`
- `back/smartfarm/app/services/models/class_labels.json`

## What stays in Git

- `generated/health_training_data.csv`
- `generated/health_training_data_realistic.csv`

These CSV files are small and are used by the sensor-health RandomForest / safe ML training flows.

## What stays outside Git

- `raw/`
- `processed/`

These folders contain image datasets such as PlantVillage, olive images, and prepared train/val splits. Keep them locally, on Google Drive, or in Colab storage.

## Expected image dataset layout

For full plant-disease retraining, place the raw datasets like this:

```text
back/smartfarm/ai/datasets/raw/PlantVillage/train/<class_name>/*.jpg
back/smartfarm/ai/datasets/raw/PlantVillage/val/<class_name>/*.jpg
back/smartfarm/ai/datasets/raw/archive (3)/dataset/train/<olive_class>/*.jpg
back/smartfarm/ai/datasets/raw/archive (3)/dataset/test/<olive_class>/*.jpg
```

Then prepare and train from `back/smartfarm`:

```powershell
python ai/plant_disease/prepare_agromind_dataset.py --mode hardlink
python ai/plant_disease/train_model.py --epochs-head 10 --epochs-finetune 15 --batch-size 32
```

For the lighter demo-quality training flow:

```powershell
powershell -ExecutionPolicy Bypass -File ai/plant_disease/train_farm_essential_safe.ps1 -MaxMinutes 60 -HeadEpochs 8 -FineTuneEpochs 4 -BatchSize 16
```

After training, commit only the exported model/label files, not `raw/` or `processed/`.
