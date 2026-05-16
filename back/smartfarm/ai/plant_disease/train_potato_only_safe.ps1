param(
    [int]$MaxMinutes = 55,
    [int]$HeadEpochs = 4,
    [int]$FineTuneEpochs = 2,
    [int]$BatchSize = 16
)

$ErrorActionPreference = "Stop"

$smartfarmRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$backRoot = (Resolve-Path (Join-Path $smartfarmRoot "..")).Path
$venvPython = Join-Path $backRoot ".venv\Scripts\python.exe"
$pythonCmd = if (Test-Path $venvPython) { $venvPython } else { "python" }

$modelsDir = Join-Path $smartfarmRoot "app\services\models"
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $modelsDir ("backup_potato_only_" + $timestamp)
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

foreach ($name in @("plant_disease_model.h5", "class_labels.json", "plant_disease_best.keras")) {
    $source = Join-Path $modelsDir $name
    if (Test-Path $source) {
        Copy-Item -LiteralPath $source -Destination (Join-Path $backupDir $name) -Force
    }
}

Write-Host "[INFO] Backup created:" $backupDir
Write-Host "[INFO] Python:" $pythonCmd
Write-Host "[INFO] Training potato-only started..."

$trainArgs = @(
    "ai/plant_disease/train_model.py",
    "--include-crops", "potato",
    "--epochs-head", "$HeadEpochs",
    "--epochs-finetune", "$FineTuneEpochs",
    "--batch-size", "$BatchSize"
)

$proc = Start-Process -FilePath $pythonCmd -ArgumentList $trainArgs -WorkingDirectory $smartfarmRoot -NoNewWindow -PassThru
$timeoutMs = $MaxMinutes * 60 * 1000

if (-not $proc.WaitForExit($timeoutMs)) {
    try { Stop-Process -Id $proc.Id -Force -ErrorAction Stop } catch {}
    Write-Host "[CANCELLED] Training stopped after $MaxMinutes minutes."
    Write-Host "[INFO] Previous model remains backed up in:" $backupDir
    exit 124
}

if ($proc.ExitCode -ne 0) {
    Write-Host "[ERROR] Training failed with exit code:" $proc.ExitCode
    exit $proc.ExitCode
}

Write-Host "[INFO] Running quick sanity check (20 samples)..."
& $pythonCmd "ai/plant_disease/sanity_check.py" "--samples" "20"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] Sanity check exited with code:" $LASTEXITCODE
}

Write-Host "[OK] Potato-only model training flow finished."
Write-Host "[NEXT] Restart backend to load the new model."
