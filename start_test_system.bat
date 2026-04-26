@echo off
REM Script de demarrage complet du systeme de test
REM Lance tous les composants dans des fenetres PowerShell separees

echo.
echo ====================================
echo  AgroMind - Test Temps Reel
echo ====================================
echo.

REM Verifier la disponibilite de PowerShell
where pwsh >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo PowerShell Core non trouve. Utilisation de PowerShell classique...
    set PS_CMD=powershell
) else (
    set PS_CMD=pwsh
)

REM Get base directory
set BASE_DIR=%~dp0
set "DC=docker-compose"
docker compose version >nul 2>&1
if %ERRORLEVEL% equ 0 set "DC=docker compose"

echo 1) Verification PostgreSQL local...
echo Verifie que PostgreSQL est actif sur localhost:5432

timeout /t 2 /nobreak

echo 2) Demarrage de Mosquitto...
start "Mosquitto" %PS_CMD% -NoExit -Command "cd '%BASE_DIR%mqtt'; %DC% up"

timeout /t 3 /nobreak

echo 3) Demarrage du Backend (FastAPI)...
start "Backend - FastAPI" %PS_CMD% -NoExit -Command "cd '%BASE_DIR%back'; .venv\Scripts\Activate.ps1; cd smartfarm; python main.py"

timeout /t 3 /nobreak

echo 4) Demarrage du Simulateur MQTT...
start "Simulateur MQTT" %PS_CMD% -NoExit -Command "cd '%BASE_DIR%back'; .venv\Scripts\Activate.ps1; cd smartfarm; python mqtt_simulator.py"

timeout /t 3 /nobreak

echo 5) Demarrage du Frontend (React)...
start "Frontend - React" %PS_CMD% -NoExit -Command "cd '%BASE_DIR%Front'; npm start"

echo.
echo ====================================
echo Tous les services demarres!
echo ====================================
echo.
echo Frontend (si npm est installe): http://localhost:3000
echo API Backend: http://localhost:8000
echo Docs API: http://localhost:8000/docs
echo PostgreSQL: localhost:5432
echo.
echo Fermez chaque fenetre pour arreter le service.
echo.
pause
