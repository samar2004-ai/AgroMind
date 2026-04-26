@echo off
REM Vérification rapide que le simulateur fonctionne

cls

echo.
echo ====================================
echo  Test du Simulateur MQTT
echo ====================================
echo.

REM Aller au bon répertoire
cd back\smartfarm

REM Vérifier que le fichier existe
if not exist mqtt_simulator.py (
    echo ❌ ERREUR: mqtt_simulator.py non trouvé!
    pause
    exit /b 1
)

echo ✓ mqtt_simulator.py trouvé
echo.
echo Test d'importation du module...
echo.

python -c "
try:
    import mqtt_simulator
    print('✓ Module importé avec succès')
    print('')
    print('Le simulateur est prêt à être utilisé!')
    print('')
    print('Utilisez:')
    print('  python mqtt_simulator.py')
    print('  python mqtt_simulator.py --zones 5 --nodes 3')
    print('  python mqtt_simulator.py --interval 2')
except Exception as e:
    print(f'❌ Erreur: {e}')
"

echo.
pause
