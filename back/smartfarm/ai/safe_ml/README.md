# Safe ML Pack (PC 12GB RAM)

This folder is an isolated and low-risk ML workflow for local training on a CPU-only laptop.

## Files
- `config.py`: safe hyperparameters for your machine
- `train.py`: trains RandomForest + IsolationForest + imputer
- `evaluate.py`: evaluates saved models on any dataset
- `predict_service.py`: load-once service for inference
- `models/`: output artifacts
- `reports/`: metrics and evaluation reports

## Install (inside venv)
```bash
pip install scikit-learn pandas numpy joblib psutil
```

## 1) Optional RAM check
```bash
python -c "import psutil;print(f'RAM free: {psutil.virtual_memory().available/1024**3:.1f} GB')"
```

## 2) Train safely (first run with 10%)
```bash
cd back/smartfarm/ai/safe_ml
python train.py --sample-frac 0.1
```

## 3) Full train
```bash
python train.py
```

## 4) Evaluate
```bash
python evaluate.py --dataset ..\datasets\generated\health_training_data_realistic.csv
```

## 5) Quick inference test
```bash
python predict_service.py
```

## Output artifacts
- `models/health_rf_safe.pkl`
- `models/health_iso_safe.pkl`
- `models/health_imputer_safe.pkl`
- `reports/metrics_safe.json`
- `reports/evaluation_safe.json`

## Recommended acceptance thresholds
- `test_f1_macro >= 0.80`
- `test_recall_macro >= 0.80`
- anomaly rate coherent with field expectations (often 1% to 5%)
