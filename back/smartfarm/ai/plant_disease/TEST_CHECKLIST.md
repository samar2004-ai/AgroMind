# Test Checklist - Scan Maladies (AgroMind)

Objectif: verifier que le scan mobile est fiable avant demo/PFE.

## A. Test technique (dataset val)

Commande:

```powershell
cd back/smartfarm
python ai/plant_disease/sanity_check.py --samples 30
```

Critere minimum:
- au moins 24/30 correct (80%+)

## B. Test reel mobile (obligatoire)

Faire 30 tests manuels avec le mobile:
- 10 images non-feuille
- 10 images feuille claire (cultures supportees)
- 10 images difficiles (flou, sombre, angle mauvais)

## Tableau de test (a remplir)

| ID | Type test | Image | Zone/Culture | Attendu | Obtenu | Confiance | Verdict app | OK/KO | Note |
|---|---|---|---|---|---|---|---|---|---|
| NF-01 | Non-feuille | verre/clavier | Zone A / tomate | Non valide |  |  |  |  |  |
| NF-02 | Non-feuille | table/mur | Zone B / pomme de terre | Non valide |  |  |  |  |  |
| NF-03 | Non-feuille | ecran PC | Zone C / vigne | Non valide |  |  |  |  |  |
| NF-04 | Non-feuille | main/objet | Zone A / tomate | Non valide |  |  |  |  |  |
| NF-05 | Non-feuille | route/sol | Zone B / pomme de terre | Non valide |  |  |  |  |  |
| NF-06 | Non-feuille | chaise | Zone C / vigne | Non valide |  |  |  |  |  |
| NF-07 | Non-feuille | ciel | Zone A / tomate | Non valide |  |  |  |  |  |
| NF-08 | Non-feuille | mur blanc | Zone B / pomme de terre | Non valide |  |  |  |  |  |
| NF-09 | Non-feuille | tasse | Zone C / vigne | Non valide |  |  |  |  |  |
| NF-10 | Non-feuille | bureau | Zone A / tomate | Non valide |  |  |  |  |  |
| FC-01 | Feuille claire | feuille tomate | Zone A / tomate | Diagnostic logique |  |  |  |  |  |
| FC-02 | Feuille claire | feuille tomate | Zone A / tomate | Diagnostic logique |  |  |  |  |  |
| FC-03 | Feuille claire | feuille tomate | Zone A / tomate | Diagnostic logique |  |  |  |  |  |
| FC-04 | Feuille claire | feuille pomme de terre | Zone B / pomme de terre | Diagnostic logique |  |  |  |  |  |
| FC-05 | Feuille claire | feuille pomme de terre | Zone B / pomme de terre | Diagnostic logique |  |  |  |  |  |
| FC-06 | Feuille claire | feuille pomme de terre | Zone B / pomme de terre | Diagnostic logique |  |  |  |  |  |
| FC-07 | Feuille claire | feuille vigne | Zone C / vigne | Diagnostic logique |  |  |  |  |  |
| FC-08 | Feuille claire | feuille vigne | Zone C / vigne | Diagnostic logique |  |  |  |  |  |
| FC-09 | Feuille claire | feuille vigne | Zone C / vigne | Diagnostic logique |  |  |  |  |  |
| FC-10 | Feuille claire | feuille au soleil net | Zone selon culture | Diagnostic logique |  |  |  |  |  |
| DF-01 | Difficile | feuille floue | Zone A / tomate | Non concluant |  |  |  |  |  |
| DF-02 | Difficile | feuille sombre | Zone B / pomme de terre | Non concluant |  |  |  |  |  |
| DF-03 | Difficile | feuille loin | Zone C / vigne | Non concluant |  |  |  |  |  |
| DF-04 | Difficile | contre-jour | Zone A / tomate | Non concluant |  |  |  |  |  |
| DF-05 | Difficile | angle extreme | Zone B / pomme de terre | Non concluant |  |  |  |  |  |
| DF-06 | Difficile | feuille coupee | Zone C / vigne | Non concluant |  |  |  |  |  |
| DF-07 | Difficile | bruit/ombre | Zone A / tomate | Non concluant |  |  |  |  |  |
| DF-08 | Difficile | faible lumiere | Zone B / pomme de terre | Non concluant |  |  |  |  |  |
| DF-09 | Difficile | mouvement | Zone C / vigne | Non concluant |  |  |  |  |  |
| DF-10 | Difficile | feuille partielle | Zone selon culture | Non concluant |  |  |  |  |  |

## C. Regles de validation finale

Le module est valide si:
- Non-feuille: au moins 9/10 = "Non valide"
- Feuille claire: au moins 8/10 = resultat logique
- Difficile: au moins 7/10 = "Non concluant" (pas faux diagnostic fort)

## D. Si les scores ne passent pas

Ordre de correction:
1. Augmenter seuil confiance min (ex: 70 -> 85)
2. Forcer filtre par culture de zone (tomate/pomme de terre/vigne)
3. Ajouter blocage "non-feuille" plus strict
4. Refaire les 30 tests
