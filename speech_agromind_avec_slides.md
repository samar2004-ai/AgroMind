# Speech AgroMind - version avec slides

Objectif: ne pas repeter tout ce qui est deja ecrit dans les slides.  
Tu lis les titres et quelques mots cles de la slide, puis tu ajoutes ces phrases a l'oral.

## Slide 1 - Page de garde

Bonjour Mesdames et Messieurs les membres du jury.

Je me presente, Samar Ben Abderrahmen, etudiante en Licence Systemes Embarques et Internet des Objets a l'ISITCOM de Hammam Sousse.

Aujourd'hui, je vais vous presenter mon projet de fin d'etudes intitule AgroMind, une plateforme intelligente de surveillance et de recommandation agricole.

## Slide 2 - Plan de presentation

On va commencer par le plan de presentation.

Comme vous pouvez le voir, la presentation suit la logique complete du projet : d'abord le cadre general, ensuite la conception, puis la realisation technique, et enfin la validation et la conclusion.

## Slide 3 - Introduction

Avant de presenter la solution, je commence par situer le sujet.

L'agriculture depend fortement des conditions du terrain : humidite du sol, temperature, lumiere, qualite de l'air et etat des plantes. Si ces informations ne sont pas suivies regulierement, l'agriculteur peut detecter les problemes trop tard.

## Slide 4 - Organisme d'accueil / cadre academique

Cette slide presente le cadre academique du projet.

Le projet est realise dans le cadre de ma formation a l'Institut Superieur d'Informatique et des Technologies de Communication de Hammam Sousse, dans la specialite Systemes Embarques et Internet des Objets.

Ce cadre est coherent avec le sujet, car AgroMind combine justement l'IoT, les systemes embarques, le developpement logiciel et l'intelligence artificielle appliquee a l'agriculture.

## Slide 5 - Contexte du projet

Cette slide resume le contexte du projet.

Aujourd'hui, l'agriculture fait face a une pression climatique importante et au stress hydrique. En meme temps, le suivi reste souvent manuel et non continu, donc les anomalies ou les maladies peuvent etre detectees trop tard.

C'est pour cela qu'il y a un besoin de surveillance en temps reel, afin de reduire les risques et aider l'agriculteur a agir plus rapidement.

## Slide 6 - Etude de l'existant

Dans l'existant, on trouve des methodes simples comme l'observation visuelle et les mesures manuelles. Elles sont faciles a utiliser, mais elles ne permettent pas un suivi continu.

Il existe aussi des solutions plus avancees, comme les stations meteorologiques ou les plateformes de smart farming, mais elles peuvent etre couteuses, complexes ou limitees a certains besoins.

Cette etude montre donc l'interet de proposer une solution plus accessible, plus complete et adaptee au contexte local.

## Slide 7 - Problematique

A partir de ce contexte, la problematique principale est la suivante.

Comment concevoir un systeme IoT intelligent, fiable et accessible, capable d'ameliorer la surveillance agricole et l'aide a la decision en temps reel ?

Autrement dit, il ne suffit pas de collecter des donnees. Il faut aussi les transmettre, les analyser et les transformer en alertes et recommandations utiles.

## Slide 8 - Solution proposee

Pour repondre a cette problematique, j'ai propose AgroMind.

AgroMind est une solution complete qui relie le terrain agricole a une plateforme numerique. Le noeud IoT collecte les mesures, le backend les traite, le module IA les analyse, puis les resultats sont affiches dans les interfaces web et mobile.

L'objectif est d'aider l'agriculteur a suivre ses zones, detecter les anomalies et prendre des decisions plus rapidement.

## Slide 9 - Architecture globale

Cette architecture montre la chaine complete du systeme.

En bas, on trouve la couche terrain avec les noeuds ESP32 et les capteurs. Les donnees sont ensuite transmises via MQTT vers le backend FastAPI. Le backend stocke les donnees dans PostgreSQL et lance l'analyse IA. Enfin, les resultats sont consultes depuis le dashboard web et l'application mobile.

L'interet de cette architecture est la separation des responsabilites : chaque couche a un role clair.

## Slide 10 - Analyse des besoins : acteurs humains

Ici, on presente les acteurs humains principaux.

L'agriculteur utilise la plateforme pour consulter les mesures, recevoir les alertes, suivre les recommandations, faire un diagnostic foliaire et consulter les rapports.

L'administrateur intervient plutot dans la supervision : validation des inscriptions, gestion des fermes, zones et noeuds, et suivi des demandes.

## Slide 11 - Systemes et module interne

Cette slide montre les composants non humains qui participent au fonctionnement.

Le noeud IoT collecte les mesures terrain et les envoie automatiquement. Le service de notification aide a transmettre les alertes. Le module IA, lui, est un composant interne du systeme : il analyse les donnees, detecte les anomalies et propose des recommandations.

## Slide 12 - Cas d'utilisation global

Le diagramme de cas d'utilisation resume les principales interactions entre les acteurs et le systeme.

Il permet de verifier que les besoins identifies sont bien couverts : authentification, gestion des fermes et zones, consultation des mesures, alertes, recommandations, diagnostic foliaire et rapports.

## Slide 13 - Diagramme de classes

Le diagramme de classes represente la structure logique de l'application.

On retrouve les entites principales comme utilisateur, ferme, zone, noeud, mesure, alerte, prediction et scan de maladie. Cette conception facilite l'organisation de la base de donnees et la liaison entre les differentes parties du systeme.

## Slide 14 - Realisation materielle : noeud IoT ESP32

Passons maintenant a la realisation technique.

Le noeud IoT est base sur un ESP32. Son role est de lire les valeurs des capteurs, comme la temperature, l'humidite, la lumiere, la qualite de l'air et les donnees du sol.

Ensuite, il prepare ces donnees et les envoie vers le broker MQTT.

## Slide 15 - Communication MQTT et format JSON

Pour la communication, j'ai utilise MQTT parce que c'est un protocole leger et adapte aux objets connectes.

Les donnees sont envoyees sous forme JSON, ce qui facilite leur lecture, leur validation et leur traitement par le backend.

Le topic `smartfarm/+/sensors` permet au backend de recevoir les mesures de tous les noeuds sans creer un abonnement separe pour chaque device.

## Slide 16 - Backend FastAPI et base de donnees

Le backend est developpe avec FastAPI.

Il gere l'authentification, les fermes, les zones, les noeuds, les mesures, les alertes, les recommandations et les rapports. Les donnees sont stockees dans PostgreSQL, ce qui permet de garder un historique exploitable.

La securite est assuree par JWT et par le hashage des mots de passe.

## Slide 17 - Pipeline IA

La partie IA ne donne pas seulement une prediction brute.

Elle commence par verifier et nettoyer les donnees, puis elle applique les modeles IA. Ensuite, une couche metier interprete les resultats selon le contexte agricole, comme le type de culture et le type de sol.

Le resultat final est plus utile pour l'utilisateur : etat de zone, alertes, score de sante et recommandations.

## Slide 18 - Diagnostic foliaire par image

Pour le diagnostic foliaire, l'utilisateur peut envoyer une image de feuille.

Le systeme analyse l'image avec un modele IA, puis retourne une maladie probable avec un score de confiance. Ce score est important parce qu'il permet de limiter les diagnostics incertains.

## Slide 19 - Interfaces web et mobile

Les interfaces permettent de rendre les resultats exploitables.

Le dashboard web donne une vision globale : mesures, alertes, historique, rapports et gestion des noeuds. L'application mobile est plus pratique pour l'agriculteur sur le terrain, car elle donne acces aux informations essentielles rapidement.

## Slide 20 - Tests et validation

Pour valider le projet, j'ai teste la chaine complete.

Les donnees partent du noeud IoT ou du simulateur, passent par MQTT, arrivent au backend, sont stockees en base, analysees par l'IA, puis affichees dans les interfaces.

J'ai aussi teste les endpoints API, les alertes, les recommandations et les rapports.

## Slide 21 - Limites et perspectives

Comme tout projet, AgroMind presente certaines limites.

Les modeles IA doivent etre renforces avec plus de donnees reelles. Le temps reel cote interface peut aussi etre ameliore avec WebSocket. On peut egalement ajouter plus de tests automatises, renforcer la securite et deployer la plateforme en cloud.

Comme perspective, on peut aussi connecter des actionneurs, par exemple pour l'irrigation automatique.

## Slide 22 - Conclusion

Pour conclure, AgroMind est une plateforme qui combine IoT, backend, intelligence artificielle et interfaces web/mobile pour aider l'agriculteur a surveiller ses zones agricoles.

Ce projet m'a permis de mettre en pratique plusieurs competences : systemes embarques, communication MQTT, developpement backend, base de donnees, web, mobile et intelligence artificielle.

Merci pour votre attention. Je suis prete a repondre a vos questions.

## Mini transitions utiles

Si la slide contient beaucoup de texte, ne lis pas tout. Dis seulement :

"Je ne vais pas lire toute la slide, mais l'idee principale est..."

"Les points importants ici sont..."

"Cette slide montre surtout..."

"Ce qu'il faut retenir, c'est..."

"Je passe maintenant a la partie suivante..."
