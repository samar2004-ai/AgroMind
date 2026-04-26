# AI Assets Folder

This folder contains machine-learning assets used by the backend.

## Structure
- `datasets/raw/`: original datasets (source files, read-only reference)
- `datasets/processed/`: cleaned/feature-engineered datasets
- `models/`: trained model artifacts (`.pkl`, `.joblib`, `.onnx`)
- `notebooks/`: exploration and experiments
- `scripts/`: preprocessing/training scripts

## Current datasets
- `datasets/raw/crop_recommendation.csv`
- `datasets/raw/plant_monitor_health_data.csv`

## Naming convention
- Use lowercase + snake_case for files and folders.
- Keep raw files immutable; create processed versions in `processed/`.

## Notes
- Runtime AI service code is in `app/services/ai_models.py`, `app/services/ai_rules.py`, and `app/services/ai_service.py`.
- This folder is for data/model assets only.
