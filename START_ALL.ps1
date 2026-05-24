# Script PowerShell pour demarrer tous les services AgroMind
# Lance automatiquement: PostgreSQL local, Broker MQTT, Backend Python, Frontend React, Mobile Expo

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  AgroMind - Demarrage Automatique" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$projectPath = $PSScriptRoot
$composeCmd = if (Get-Command docker-compose -ErrorAction SilentlyContinue) { "docker-compose" } else { "docker compose" }

# 1. PostgreSQL local
Write-Host "[1/4] Verification PostgreSQL local..." -ForegroundColor Yellow
Write-Host "Verifie que PostgreSQL est actif sur localhost:5432" -ForegroundColor Cyan
Start-Sleep -Seconds 2

# 2. MQTT Broker (Docker Compose)
Write-Host "[2/4] Demarrage du Broker MQTT..." -ForegroundColor Yellow
# Preferer le mosquitto local si installe en tant que service Windows
$mosqService = Get-Service -Name mosquitto -ErrorAction SilentlyContinue
if ($mosqService) {
	Write-Host "Mosquitto service trouve, demarrage..." -ForegroundColor Green
	if ($mosqService.Status -ne 'Running') { Start-Service -Name mosquitto }
	Start-Sleep -Seconds 1
	Write-Host "Mosquitto service status: $($mosqService.Status)" -ForegroundColor Cyan
} elseif (Test-Path "C:\Program Files\mosquitto\mosquitto.exe") {
	Write-Host "Executable Mosquitto trouve, demarrage local..." -ForegroundColor Green
	Start-Process -FilePath "C:\Program Files\mosquitto\mosquitto.exe" -ArgumentList "-c `"$projectPath\mqtt\mosquitto.conf`"" -NoNewWindow
} else {
	# Fallback: Docker Compose
	Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$projectPath\mqtt' ; $composeCmd up -d"
}
Start-Sleep -Seconds 3

# 3. Backend Python
Write-Host "[3/4] Demarrage du Backend Python..." -ForegroundColor Yellow
$backendPath = Join-Path $projectPath "back\smartfarm"
$backendVenv = Join-Path $backendPath ".venv\Scripts\Activate.ps1"
if (Test-Path $backendVenv) {
	Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backendPath' ; . '.\.venv\Scripts\Activate.ps1' ; python main.py"
} else {
	Write-Host "Venv backend introuvable: $backendVenv" -ForegroundColor Red
	Write-Host "Creez-le avec: cd back\smartfarm ; python -m venv .venv ; .\.venv\Scripts\pip install -r requirements.txt" -ForegroundColor Yellow
}
Start-Sleep -Seconds 3

# 4. Frontend React
Write-Host "[4/4] Demarrage du Frontend React..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$projectPath\Front' ; npm start"
Start-Sleep -Seconds 3

# 5. Mobile Expo
Write-Host "[Bonus] Demarrage du Mobile Expo..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$projectPath\agromind-mobile' ; npx expo start"

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "Tous les services sont en cours de demarrage!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Mobile: http://localhost:8081" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:3000" -ForegroundColor Cyan
Write-Host "Backend: http://localhost:8000" -ForegroundColor Cyan
Write-Host "MQTT: localhost:1883" -ForegroundColor Cyan
Write-Host "PostgreSQL: localhost:5432" -ForegroundColor Cyan
Write-Host ""
