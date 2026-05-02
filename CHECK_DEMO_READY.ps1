$ErrorActionPreference = "Stop"

$projectPath = Split-Path -Parent $MyInvocation.MyCommand.Path
$pythonExe = Join-Path $projectPath ".venv\Scripts\python.exe"
$checkScript = Join-Path $projectPath "back\smartfarm\pre_demo_healthcheck.py"

Write-Host "=== AgroMind Demo Readiness Check ===" -ForegroundColor Green

if (-not (Test-Path $pythonExe)) {
    Write-Host "Python venv introuvable: $pythonExe" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $checkScript)) {
    Write-Host "Script introuvable: $checkScript" -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = Join-Path $projectPath "back\smartfarm"

& $pythonExe $checkScript
$code = $LASTEXITCODE

if ($code -ne 0) {
    Write-Host "Readiness check FAILED." -ForegroundColor Red
    exit $code
}

Write-Host "Readiness check PASSED." -ForegroundColor Green
exit 0

