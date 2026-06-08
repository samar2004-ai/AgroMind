# AgroMind - Plan Simulation Demain (Simple et Pro)

## Objectif
Montrer clairement tous les cas:
- etat `NORMAL`
- etat `WARNING`
- etat `CRITICAL`
- risque `MALADIE` (mildiou)
- `PANNE NOEUD/CAPTEUR` (offline)

Sans spam d'alertes, avec une demo propre.

## Prerequis
1. Backend actif: `http://localhost:8000/docs`
2. Broker MQTT actif sur `localhost:1883`
3. Front actif: `http://localhost:3000`
4. Depuis le dossier `back/smartfarm`

## Commande complete (recommandee)
Cette commande fait tout: normal + secheresse + critique + maladie + panne noeud.

```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --duration 50 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C" --offline-node "SIM_NODE_B" --offline-duration 210
```

Notes:
- `duration 50` = 50s par scenario (rythme calme).
- `offline-duration 210` = 3min30 pour laisser le noeud passer offline (timeout backend = 3 min).

## Commandes scenario par scenario (une seule chose a la fois)

1. Normal
```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --only normal --duration 45 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C"
```

2. Secheresse
```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --only secheresse --duration 45 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C"
```

3. Chaleur critique
```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --only chaleur_critique --duration 45 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C"
```

4. Maladie (mildiou)
```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --only maladie_mildiou --duration 45 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C"
```

5. Panne noeud (offline)
```powershell
..\..\.venv\Scripts\python.exe demo_scenario_runner.py --only normal --duration 30 --interval 4 --node-map "1:NODE_01,2:SIM_NODE_B,3:SIM_NODE_C" --offline-node "SIM_NODE_B" --offline-duration 210
```

## Partie Rapports (important)
Apres les simulations, prepare automatiquement les compteurs eau du mois pour que le rapport soit complet:

```powershell
..\..\.venv\Scripts\python.exe demo_report_helper.py --month 2026-04 --farm-id 1 --zone-ids "1,2,3" --apply-to both --start 8 --end 4 --added 4
```

Si ton `farm_id` ou `zone_ids` changent, adapte juste ces valeurs.

Ensuite dans le Front:
1. Ouvre `Rapports mensuels`
2. Choisis le mois (ex: `avril 2026`)
3. Clique `Generer rapport`
4. Clique `Exporter le rapport` pour obtenir le PDF

## Resultat attendu par scenario
1. `normal`
- Peu ou pas d'alertes critiques.
- Score sante plutot eleve.

2. `secheresse`
- Alertes humidite sol basse / stress hydrique.
- Score baisse vers `WARNING`.

3. `chaleur_critique`
- Alertes temperature et stress thermique.
- Plus de `high`, statut souvent `CRITICAL`.

4. `maladie_mildiou`
- Risque maladie detecte (mildiou) via combinaison humidite + temperature + lumiere.
- Alertes et recommandations maladie.

5. `offline`
- Le noeud cible passe `OFF` dans l'etat de sante des noeuds.
- Alerte `Sensor offline` attendue.

## Verification rapide pendant demo
1. Dashboard:
- courbes vivent en temps reel.
- statut global change selon le scenario.

2. Alertes:
- nouvelles alertes coherentes avec le scenario.

3. Rapports:
- resume mensuel coherent avec incidents generes.

## Reponses courtes pretes au prof
Q: Comment vous testez les etats?
A: "J'utilise des scenarios MQTT controles: normal, secheresse, chaleur critique, maladie, puis panne noeud."

Q: Comment vous simulez la panne capteur?
A: "Je coupe les publications d'un noeud > 3 minutes, le backend le detecte offline et declenche l'alerte."

Q: Pourquoi c'est fiable?
A: "Chaque scenario cible des combinaisons capteurs precises reliees aux regles IA/metier, puis je valide alerts + predictions + UI."
