# Plan IA accÃ©lÃ©rÃ© (10 jours) - AgroMind

Objectif: amÃ©liorer rapidement la partie IA pour une version plus rÃ©aliste et dÃ©fendable devant jury, sans lancer les actions maintenant.

Important:
- Ce document contient des commandes Ã  exÃ©cuter plus tard.
- Ne rien dÃ©clencher maintenant.
- Adapter les chemins si ton environnement change.

## PrÃ©paration (Ã  faire avant Jour 1)

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind
```

```powershell
cd back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe --version
```

```powershell
..\..\.venv\Scripts\python.exe -m pip show pandas scikit-learn joblib numpy matplotlib seaborn
```

Livrable:
- Environnement prÃªt et dÃ©pendances vÃ©rifiÃ©es.

---

## Jour 1 - Audit datasets

But:
- Lister datasets disponibles et leur rÃ´le (runtime vs training).

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind
```

```powershell
rg --files back/smartfarm/ai/datasets
```

```powershell
rg -n "train|prepare|dataset|csv|parquet" back/smartfarm -S
```

```powershell
Get-ChildItem -Recurse back\smartfarm\ai\datasets | Select-Object FullName, Length | Out-File docs\dataset_inventory_raw.txt
```

Livrable:
- `docs/dataset_inventory.md` (rÃ©sumÃ© propre: source, type, usage, statut).

CritÃ¨re OK:
- Tu sais exactement quels fichiers servent Ã  lâ€™entraÃ®nement et lesquels servent au runtime.

---

## Jour 2 - Nettoyage data

But:
- Nettoyer valeurs incohÃ©rentes, doublons, colonnes non utiles.

Commandes (exemple pipeline):

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe app\services\prepare_training_data.py
```

Si tu crÃ©es un script dÃ©diÃ©:

```powershell
..\..\.venv\Scripts\python.exe tools\clean_data.py
```

Livrables:
- `back/smartfarm/ai/datasets/processed/dataset_v1_clean.csv`
- `docs/data_quality_report.md`

CritÃ¨re OK:
- Pas de valeurs impossibles majeures (humiditÃ© <0 ou >100, etc.) dans le dataset clean.

---

## Jour 3 - Feature engineering

But:
- GÃ©nÃ©rer features simples mais robustes (moyenne glissante, min/max, delta).

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe tools\build_features.py
```

Livrables:
- `back/smartfarm/ai/datasets/processed/features_v1.parquet`
- `back/smartfarm/ai/datasets/processed/split_manifest.json`

CritÃ¨re OK:
- Features documentÃ©es + split temporel train/val/test prÃªt.

---

## Jour 4 - Training modÃ¨le santÃ©/anomalie

But:
- RÃ©entraÃ®ner modÃ¨le principal utilisÃ© pour Ã©tat zone / anomalies.

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe app\services\train_models.py
```

Si script alternatif:

```powershell
..\..\.venv\Scripts\python.exe ai\plant_disease\train_plant_disease.py
```

Livrables:
- `back/smartfarm/app/services/models/model_health_v1_1.pkl` (ou format existant)
- `docs/training_log_day4.md`

CritÃ¨re OK:
- ModÃ¨le entraÃ®nÃ© sans erreur + sauvegardÃ© avec version.

---

## Jour 5 - Ã‰valuation & mÃ©triques

But:
- Produire mÃ©triques claires pour rapport et jury.

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe tools\evaluate_models.py
```

Livrables:
- `docs/metrics_v1_1.json`
- `docs/confusion_matrix_v1_1.png`
- `docs/ai_results_summary.md`

CritÃ¨re OK:
- Tu as Precision/Recall/F1 + explication lisible.

---

## Jour 6 - Crop recommendation (stratÃ©gie rÃ©aliste)

But:
- Stabiliser `crop_recommendation`: fallback assumÃ© ou mini-modÃ¨le fiable.

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe -c "from app.services.ai_service import build_crop_features; print('OK build_crop_features')"
```

Option mini-train (si dataset suffisant):

```powershell
..\..\.venv\Scripts\python.exe tools\train_crop_model.py
```

Livrables:
- `docs/crop_strategy_note.md`
- modÃ¨le crop (si entraÃ®nÃ©) ou justification fallback propre.

CritÃ¨re OK:
- Comportement crop documentÃ© et dÃ©fendable (pas ambigu en soutenance).

---

## Jour 7 - IntÃ©gration backend + test API

But:
- VÃ©rifier sortie IA en endpoint rÃ©el.

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
..\..\.venv\Scripts\python.exe main.py
```

Dans un autre terminal:

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:8000/docs" -UseBasicParsing
```

Test endpoint sÃ©curisÃ© (script):

```powershell
..\..\.venv\Scripts\python.exe tools\test_zone_recommendation_api.py
```

Livrables:
- `docs/api_validation.md`
- capture JSON avec `crop_recommendation`.

CritÃ¨re OK:
- `/api/recommendations/zone/{id}` retourne bien zone + recommandations + crop.

---

## Jour 8 - ScÃ©narios simulÃ©s

But:
- Tester robustesse (normal, stress hydrique, canicule, mesure aberrante).

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind
```

```powershell
..\.venv\Scripts\python.exe back\smartfarm\simulate_zones_bc.py
```

```powershell
..\.venv\Scripts\python.exe back\smartfarm\demo_multi_farmers_simulation.py
```

Livrables:
- `docs/simulation_results.md`

CritÃ¨re OK:
- Les alertes/rÃ©sultats IA suivent la logique mÃ©tier attendue.

---

## Jour 9 - Stabilisation dÃ©mo/jury

But:
- Ã‰viter bruit/erreurs non critiques (mÃ©tÃ©o, logs).

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind\back\smartfarm
```

```powershell
Copy-Item .env .env.jury.backup
```

Ajouter dans `.env`:

```env
WEATHER_ENABLED=false
```

RedÃ©marrage:

```powershell
..\..\.venv\Scripts\python.exe main.py
```

Livrables:
- `docs/release_notes_v1_demo.md`

CritÃ¨re OK:
- SystÃ¨me stable mÃªme sans accÃ¨s mÃ©tÃ©o externe.

---

## Jour 10 - Packaging final rapport/jury

But:
- Finaliser Ã©lÃ©ments de soutenance.

Commandes:

```powershell
cd c:\Users\samar\OneDrive\Desktop\AgroMind
New-Item -ItemType Directory -Force IA_jury_pack
```

```powershell
Copy-Item docs\metrics_v1_1.json IA_jury_pack\
Copy-Item docs\ai_results_summary.md IA_jury_pack\
Copy-Item docs\api_validation.md IA_jury_pack\
Copy-Item docs\crop_strategy_note.md IA_jury_pack\
```

Livrables:
- Dossier `IA_jury_pack/` complet.

CritÃ¨re OK:
- Tu peux expliquer clairement: donnÃ©es, modÃ¨le, limites, preuves de fonctionnement.

---

## Checklist finale (go/no-go)

- [ ] Endpoint IA rÃ©pond 200
- [ ] `crop_recommendation` prÃ©sent dans JSON
- [ ] ModÃ¨le santÃ©/anomalie Ã©valuÃ© avec mÃ©triques
- [ ] Documentation limites + fallback mÃ©tÃ©o
- [ ] Pack jury prÃªt

---

## Notes importantes

- Le warning mÃ©tÃ©o nâ€™est pas bloquant.
- `WEATHER_ENABLED=false` est recommandÃ© pour dÃ©mo offline/jury.
- Ne pas promettre des variables non mesurÃ©es rÃ©ellement (N/P/K/pH) sans le dire: prÃ©ciser fallback.


