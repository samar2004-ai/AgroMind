# Plan Presentation PFE - AgroMind

## Objectif

Construire une presentation claire, professionnelle et adaptee au temps de soutenance.
La logique generale doit montrer la valeur du projet:

Besoin reel -> conception -> realisation materielle -> backend -> IA -> interfaces -> validation.

## Plan final conseille - 22 slides maximum

1. Page de garde
2. Plan de presentation
3. Introduction courte
4. Organisme d'accueil / Cadre academique: ISITCOM
5. Contexte du projet
6. Etude de l'existant
7. Problematique
8. Solution proposee
9. Architecture globale d'AgroMind
10. Analyse des besoins: acteurs humains
11. Analyse des besoins: systemes et module interne
12. Cas d'utilisation global
13. Diagramme de classes
14. Realisation materielle: noeud IoT ESP32
15. Communication MQTT et format JSON
16. Backend FastAPI et base de donnees
17. Pipeline IA
18. Diagnostic foliaire par image
19. Interfaces Web & Mobile
20. Tests et validation
21. Limites et perspectives
22. Conclusion

## Slide 4 - Organisme d'accueil / Cadre academique

Contenu propose:

```text
Organisme d'accueil / Cadre academique

Institut Superieur d'Informatique et des Technologies de Communication de Hammam Sousse

Formation : Licence en Systemes Embarques et Internet des Objets

Cadre du projet : Projet de Fin d'Etudes oriente IoT, developpement logiciel et intelligence artificielle appliquee a l'agriculture.
```

Remarque:
L'introduction generale sur l'agriculture et le smart farming peut etre dite oralement.
La slide doit surtout montrer ISITCOM et le cadre academique.

## Slides 10-11 - Analyse des besoins

Au lieu de garder 5 slides separees pour chaque acteur, il vaut mieux compresser en 2 slides.

### Slide 10 - Acteurs humains et besoins fonctionnels

```text
Acteurs humains et besoins fonctionnels

Agriculteur
Suivi temps reel des mesures
Alertes, recommandations et rapports
Diagnostic foliaire par image

Administrateur
Validation des inscriptions
Supervision des fermes, zones et noeuds
Gestion des demandes et incidents
```

### Slide 11 - Systemes et composant interne

```text
Systemes et composant interne

Noeud IoT
Mesure des parametres terrain
Transmission automatique via MQTT

Service de notification
Acheminement des alertes et decisions

Module IA interne
Analyse des donnees capteurs
Detection d'anomalies
Diagnostic foliaire et recommandations
```

Note importante:
Le module IA est un composant interne du systeme AgroMind. Il ne doit pas etre presente comme un acteur externe.

## Slides a garder depuis la partie technique

Garder les idees suivantes, sans repeter les slides deja presentes:

- Architecture physique
- Flux de donnees / MQTT
- Noeud ESP32
- Backend FastAPI
- Pipeline IA
- Resultats IA
- Interfaces web/mobile
- Tests
- Perspectives
- Conclusion

## Slides qui valorisent le plus le projet devant le jury

Ces slides doivent absolument etre presentes ou bien visibles dans la presentation:

- Architecture globale
- Analyse des besoins
- Cas d'utilisation global
- Diagramme de classes
- Noeud IoT reel
- Backend + MQTT
- Pipeline IA
- Diagnostic foliaire
- Interfaces Web/Mobile
- Tests et validation

## Corrections importantes avant finalisation

Corriger les titres:

```text
Problematique -> Problematique avec accent si possible: Problematique
diagramme de class -> Diagramme de classes
Solution Proposee -> Solution proposee
```

Verifier aussi la numerotation des slides:

```text
Eviter les mentions comme "SLIDE 3 / 12" sur plusieurs slides.
La numerotation doit correspondre au nombre final de slides.
```

## Conseil de presentation orale

Ne pas lire tout le contenu du rapport.
La presentation doit raconter une progression simple:

```text
Nous sommes partis d'un besoin agricole reel.
Nous avons identifie les acteurs et les besoins fonctionnels.
Nous avons concu le systeme avec UML.
Ensuite, nous avons realise une solution complete: noeud IoT, MQTT, backend, IA, web et mobile.
Enfin, nous avons valide la chaine par des tests et des scenarios de demonstration.
```
