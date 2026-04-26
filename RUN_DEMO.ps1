# AgroMind demo launcher (PostgreSQL + local Mosquitto + Backend + Frontend + Simulator)

$projectPath = "c:\Users\samar\OneDrive\Desktop\AgroMind"
$pythonExe = "$projectPath\.venv\Scripts\python.exe"
$backendPath = "$projectPath\back\smartfarm"
$frontendPath = "$projectPath\Front"
$mosquittoExe = "C:\Program Files\mosquitto\mosquitto.exe"
$mosquittoConf = "$projectPath\mqtt\mosquitto.conf"

Write-Host "=== AgroMind Demo Launcher ===" -ForegroundColor Green

if (-not (Test-Path $pythonExe)) {
    Write-Host "Python venv not found: $pythonExe" -ForegroundColor Red
    exit 1
}

# 1) Ensure demo data exists
Write-Host "[1/5] Preparing demo data..." -ForegroundColor Yellow
& $pythonExe "$backendPath\demo_setup.py"

# 2) MQTT broker
Write-Host "[2/5] Starting Mosquitto..." -ForegroundColor Yellow
if (-not (Get-Process -Name mosquitto -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $mosquittoExe -ArgumentList "-c `"$mosquittoConf`"" -WindowStyle Hidden
    Start-Sleep -Seconds 2
}

# 3) Backend
Write-Host "[3/5] Starting backend..." -ForegroundColor Yellow
Start-Process -FilePath $pythonExe -ArgumentList "main.py" -WorkingDirectory $backendPath -WindowStyle Hidden
Start-Sleep -Seconds 2

# 4) Frontend
Write-Host "[4/5] Starting frontend..." -ForegroundColor Yellow
Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm start" -WorkingDirectory $frontendPath -WindowStyle Hidden
Start-Sleep -Seconds 4

# 5) Simulator in critical scenario
Write-Host "[5/5] Starting simulator (chaleur_critique)..." -ForegroundColor Yellow
Start-Process -FilePath $pythonExe -ArgumentList "mqtt_simulator.py --scenario chaleur_critique --zones 2 --nodes 2 --interval 3" -WorkingDirectory $backendPath -WindowStyle Hidden

Write-Host ""
Write-Host "Demo is running:" -ForegroundColor Green
Write-Host "Frontend:  http://localhost:3000" -ForegroundColor Cyan
Write-Host "Backend:   http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host "MQTT:      localhost:1883" -ForegroundColor Cyan
Write-Host ""
Write-Host "Demo login:" -ForegroundColor Green
Write-Host "email: demo@agromind.tn" -ForegroundColor Cyan
Write-Host "password: Demo123456" -ForegroundColor Cyan
