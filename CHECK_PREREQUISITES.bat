@echo off
REM Script de verification des prerequis pour AgroMind

setlocal enabledelayedexpansion

echo.
echo ====================================
echo   VERIFICATION DES PREREQUIS
echo ====================================
echo.

set ERRORS=0
set WARNINGS=0

REM 1. Docker
echo [1/8] Verification de Docker...
docker --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK Docker trouve
    for /f "tokens=*" %%i in ('docker --version') do echo     %%i
) else (
    echo     WARNING Docker non trouve (optionnel si Mosquitto local)
    echo       Installer Docker Desktop: https://www.docker.com/products/docker-desktop
    set /a WARNINGS=!WARNINGS!+1
)
echo.

REM 2. Docker Compose
echo [2/8] Verification de Docker Compose...
docker compose version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK Docker Compose trouve
    for /f "tokens=*" %%i in ('docker compose version') do echo     %%i
) else (
    docker-compose --version >nul 2>&1
    if %ERRORLEVEL% equ 0 (
        echo     OK Docker Compose trouve
        for /f "tokens=*" %%i in ('docker-compose --version') do echo     %%i
    ) else (
        echo     ERREUR Docker Compose non trouve
        echo       Voir: https://docs.docker.com/compose/install/
        set /a ERRORS=!ERRORS!+1
    )
)
echo.

REM 3. Python
echo [3/8] Verification de Python...
python --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK Python trouve
    for /f "tokens=*" %%i in ('python --version') do echo     %%i
) else (
    echo     ERREUR Python non trouve
    echo       Installer Python 3.10+: https://www.python.org/
    set /a ERRORS=!ERRORS!+1
)
echo.

REM 4. Environnement virtuel
echo [4/8] Verification de l'environnement virtuel Python...
if exist "back\.venv\Scripts\Activate.ps1" (
    echo     OK Environnement virtuel trouve
) else (
    echo     WARNING Environnement virtuel non trouve
    echo       Creer: cd back ^&^& python -m venv .venv
    set /a WARNINGS=!WARNINGS!+1
)
echo.

REM 5. paho-mqtt
echo [5/8] Verification de paho-mqtt...
python -c "import paho.mqtt" >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK paho-mqtt trouve
) else (
    echo     WARNING paho-mqtt non trouve
    echo       Installer: cd back ^&^& .venv\Scripts\Activate.ps1 ^&^& pip install paho-mqtt
    set /a WARNINGS=!WARNINGS!+1
)
echo.

REM 6. Node.js
echo [6/8] Verification de Node.js...
node --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK Node.js trouve
    for /f "tokens=*" %%i in ('node --version') do echo     %%i
) else (
    echo     ERREUR Node.js non trouve
    echo       Installer: https://nodejs.org/
    set /a ERRORS=!ERRORS!+1
)
echo.

REM 7. npm
echo [7/8] Verification de npm...
npm --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo     OK npm trouve
    for /f "tokens=*" %%i in ('npm --version') do echo     %%i
) else (
    echo     WARNING npm non trouve
    echo       Reinstaller Node.js
    set /a WARNINGS=!WARNINGS!+1
)
echo.

REM 8. Fichiers necessaires
echo [8/8] Verification des fichiers...

if exist "back\smartfarm\mqtt_simulator.py" (
    echo     OK mqtt_simulator.py trouve
) else (
    echo     ERREUR mqtt_simulator.py non trouve
    set /a ERRORS=!ERRORS!+1
)

if exist "back\smartfarm\main.py" (
    echo     OK backend main.py trouve
) else (
    echo     ERREUR backend main.py non trouve
    set /a ERRORS=!ERRORS!+1
)

if exist "mqtt\docker-compose.yml" (
    echo     OK mqtt\docker-compose.yml trouve
) else (
    echo     ERREUR mqtt\docker-compose.yml non trouve
    set /a ERRORS=!ERRORS!+1
)

if exist "back\smartfarm\docker-compose.mysql.yml" (
    echo     OK Fichier compose historique trouve
) else (
    echo     ERREUR back\smartfarm\docker-compose.mysql.yml non trouve
    set /a ERRORS=!ERRORS!+1
)

if exist "Front\package.json" (
    echo     OK Front\package.json trouve
) else (
    echo     ERREUR Front\package.json non trouve
    set /a ERRORS=!ERRORS!+1
)

echo.
echo ====================================

REM Resume
if %ERRORS% equ 0 if %WARNINGS% equ 0 (
    echo SUCCES: tous les prerequis sont satisfaits
    echo.
    echo Vous pouvez maintenant:
    echo   1. Lancer: start_test_system.bat
    echo   2. Lire: README.md
    echo   3. Lire: DOSSIER_PROJET_AGROMIND.md
) else (
    if %ERRORS% gtr 0 (
        echo ECHEC: %ERRORS% erreur(s) detectee(s)
        echo Corrige ces erreurs avant de tester
    )
    if %WARNINGS% gtr 0 (
        if %ERRORS% equ 0 (
            echo ATTENTION: %WARNINGS% avertissement(s)
            echo Tu peux tester mais il manque des elements
        ) else (
            echo ATTENTION: %WARNINGS% avertissement(s) en plus
        )
    )
)

echo ====================================
echo.
pause
