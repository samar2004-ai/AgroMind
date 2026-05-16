param(
    [int]$MaxMinutes = 0,
    [int]$HeadEpochs = 8,
    [int]$FineTuneEpochs = 4,
    [int]$BatchSize = 16,
    [int]$MaxTrainPerClass = 1200,
    [int]$MaxValPerClass = 300
)

$ErrorActionPreference = "Stop"

$smartfarmRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$backRoot = (Resolve-Path (Join-Path $smartfarmRoot "..")).Path
$venvPython = Join-Path $backRoot ".venv\Scripts\python.exe"
$pythonCmd = if (Test-Path $venvPython) { $venvPython } else { "python" }

$modelsDir = Join-Path $smartfarmRoot "app\services\models"
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $modelsDir ("backup_farm_essential_" + $timestamp)
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

foreach ($name in @("plant_disease_model.h5", "class_labels.json", "plant_disease_best.keras")) {
    $source = Join-Path $modelsDir $name
    if (Test-Path $source) {
        Copy-Item -LiteralPath $source -Destination (Join-Path $backupDir $name) -Force
    }
}

Write-Host "[INFO] Backup created:" $backupDir
Write-Host "[INFO] Python:" $pythonCmd
Write-Host "[INFO] Building essential dataset subset..."

& $pythonCmd "ai/plant_disease/prepare_essential_subset.py" `
    "--clear-output" `
    "--mode" "hardlink" `
    "--include-crops" "tomato,potato,pepper,olive" `
    "--max-train-per-class" "$MaxTrainPerClass" `
    "--max-val-per-class" "$MaxValPerClass"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Failed to prepare essential subset."
    exit $LASTEXITCODE
}

Write-Host "[INFO] Training essential model started..."
$trainArgs = @(
    "ai/plant_disease/train_model.py",
    "--dataset-root", "ai/datasets/processed/agromind_essential",
    "--include-crops", "tomato,potato,pepper,olive",
    "--epochs-head", "$HeadEpochs",
    "--epochs-finetune", "$FineTuneEpochs",
    "--batch-size", "$BatchSize"
)

$proc = Start-Process -FilePath $pythonCmd -ArgumentList $trainArgs -WorkingDirectory $smartfarmRoot -NoNewWindow -PassThru
if ($MaxMinutes -gt 0) {
    $timeoutMs = $MaxMinutes * 60 * 1000
    if (-not $proc.WaitForExit($timeoutMs)) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction Stop } catch {}
        Write-Host "[CANCELLED] Training stopped after $MaxMinutes minutes."
        Write-Host "[INFO] Previous model remains backed up in:" $backupDir
        exit 124
    }
} else {
    Write-Host "[INFO] No timeout configured. Waiting for training to finish..."
    $proc.WaitForExit()
}

if ($proc.ExitCode -ne 0) {
    Write-Host "[ERROR] Training failed with exit code:" $proc.ExitCode
    exit $proc.ExitCode
}

Write-Host "[INFO] Running quick sanity check (20 samples on essential val set)..."
& $pythonCmd "ai/plant_disease/sanity_check.py" `
    "--dataset-root" "ai/datasets/processed/agromind_essential/val" `
    "--samples" "20"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] Sanity check exited with code:" $LASTEXITCODE
}

Write-Host "[OK] Essential model training flow finished."
Write-Host "[NEXT] Restart backend to load the new model."
