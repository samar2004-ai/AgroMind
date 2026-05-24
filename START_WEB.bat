@echo off
REM Demarrage WEB uniquement: PostgreSQL + MQTT + Backend + Frontend

cls
title AgroMind - Demarrage Web
color 0A

set "projectPath=%~dp0"
if "%projectPath:~-1%"=="\" set "projectPath=%projectPath:~0,-1%"
set "DC=docker-compose"
docker compose version >nul 2>&1
if %ERRORLEVEL% equ 0 set "DC=docker compose"

echo.
echo ========================================
echo   AgroMind - Demarrage Web Uniquement
echo ========================================
echo.

echo [1/4] Verification PostgreSQL local...
echo Verifie que PostgreSQL est actif sur localhost:5432
timeout /t 2 /nobreak >nul

echo [2/4] Demarrage du Broker MQTT...
rem Preferer le mosquitto local si installe en tant que service Windows
sc query "mosquitto" >nul 2>&1
if %ERRORLEVEL% equ 0 (
	echo Mosquitto service trouve, demarrage...
	net start mosquitto >nul 2>&1
	if %ERRORLEVEL% equ 0 (
		echo Mosquitto demarre en tant que service.
	) else (
		echo Le service Mosquitto est deja en cours ou n'a pas pu demarrer.
	)
) else (
	if exist "C:\Program Files\mosquitto\mosquitto.exe" (
		start "Mosquitto Local" "C:\Program Files\mosquitto\mosquitto.exe" -c "%projectPath%\mqtt\mosquitto.conf"
	) else (
		start "MQTT Broker" cmd /k "cd /d %projectPath%\mqtt && %DC% up -d"
	)
)
timeout /t 3 /nobreak >nul

echo [3/4] Demarrage du Backend...
start "Backend Python" powershell -NoExit -ExecutionPolicy Bypass -Command "cd '%projectPath%'; .\.venv\Scripts\Activate.ps1; cd back\smartfarm; python main.py"
timeout /t 3 /nobreak >nul

echo [4/4] Demarrage du Frontend...
start "Frontend React" cmd /k "cd /d %projectPath%\Front && npm start"

echo.
echo ========================================
echo   Services web en cours de demarrage
echo ========================================
echo Frontend: http://localhost:3000
echo Backend:  http://localhost:8000
echo Swagger:  http://localhost:8000/docs
echo MQTT:     localhost:1883
echo PostgreSQL: localhost:5432
echo.
