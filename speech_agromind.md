# Speech de soutenance - AgroMind

## Version orale principale

Bonjour Mesdames et Monssieurs les membres du jury.

Je me presente, Samar Ben Abderrahmen, etudiante en Licence Systemes Embarques et Internet des Objets a l'Institut Superieur d'Informatique et des Technologies de Communication de Hammam Sousse.

Aujourd'hui, je vais vous presenter mon projet de fin d'etudes intitule **AgroMind**

On va commencer par le plan de presentation.

### Plan de presentation

Dfrom slide.

### Introduction

Avant d'entrer dans les details techniques, il est important de rappeler que l'agriculture est un domaine tres sensible aux conditions environnementales.

La temperature, l'humidite du sol, la lumiere, la qualite de l'air et l'etat des plantes peuvent influencer directement la production. Donc, pour prendre de bonnes decisions, l'agriculteur a besoin d'informations fiables, continues et faciles a comprendre.

### Organisme d'accueil et cadre academique

Ce projet de fin d'etudes est realise dans le cadre de ma formation en Licence Systemes Embarques et Internet des Objets a l'Institut Superieur d'Informatique et des Technologies de Communication de Hammam Sousse, ISITCOM.

Ce cadre academique est directement lie au sujet du projet, puisqu'AgroMind combine les systemes embarques, l'IoT, le developpement logiciel et l'intelligence artificielle appliquee a l'agriculture.

### Contexte du projet

Aujourd'hui, l'agriculture fait face a une pression climatique importante et a un stress hydrique. En meme temps, le suivi reste souvent manuel et non continu, donc les anomalies ou les maladies peuvent etre detectees trop tard, ce qui peut causer un risque de baisse de production.

C'est pour cela qu'il y a un besoin d'une surveillance en temps reel.

### Etude de l'existant

Dans l'existant, il y a des methodes traditionnelles comme l'observation visuelle et les mesures manuelles. Elles sont simples, mais elles ne permettent pas un suivi continu.

Il existe aussi des solutions plus avancees, comme les stations meteorologiques et les systemes IoT, mais elles peuvent etre couteuses ou complexes. Le suivi des equipements et des demandes de maintenance n'est pas toujours centralise ou simple a gerer.

Donc, il faut une solution plus accessible, complete et adaptee au contexte local.

Cela nous amene a la problematique suivante : comment concevoir un systeme IoT intelligent, fiable et accessible, capable d'ameliorer la surveillance agricole et l'aide a la decision en temps reel ?

### Solution proposee

La solution proposee est AgroMind une plateforme de smart farming composee de plusieurs parties. D'abord, un noeud IoT contenant plusieurs capteurs collecte les mesures du terrain. Ces donnees sont ensuite envoyees via le protocole MQTT vers le backend, qui les stocke et lance une analyse intelligente.

Les resultats sont affiches selon le profil : le dashboard web pour la supervision par l'administrateur, et l'application mobile pour le suivi de l'agriculteur.

### Architecture globale

L’architecture d’AgroMind est organisée en plusieurs couches.

D’abord, la couche terrain contient les nœuds des capteurs qui collectent les mesures agricoles.

Ensuite, la couche communication repose sur MQTT. Le nœud envoie les données sous forme JSON vers le backend.

La couche traitement et stockage contient FastAPI et PostgreSQL. Elle gère les utilisateurs, les fermes, les zones, les mesures, les alertes et les rapports.

Après, la couche IA analyse les données capteurs et les images foliaires pour détecter les anomalies, évaluer l’état de la zone et proposer des recommandations.

Enfin, la couche présentation affiche les résultats dans le dashboard web et l’application mobile.

Après cette architecture globale, je passe aux outils et technologies utilisés pour réaliser chaque partie du système.

### Outils et technologies

Pour le developpement, j'ai utilise VS Code, Git/GitHub et Postman pour les tests API.

Cote backend, j'ai utilise Python avec FastAPI, SQLAlchemy et PostgreSSQL. Pour la communication IoT, j'ai utilise MQTT avec Mosquitto, et les messages sont transmis au format JSON.

Cote frontend web, j'ai utilise React, JavaScript, HTML et CSS. Pour l'application mobile, j'ai utilise React Native avec Expo.

Pour la partie materielle, j'ai utilise un ESP32 avec plusieurs capteurs. Pour l'intelligence artificielle, j'ai integre des modeles comme RandomForest, IsolationForest et MobileNetV2 pour le diagnostic foliaire.

### Realisation materielle du noeud

Apres cette vue globale des technologies, je passe a la realisation materielle du noeud IoT.
 Le noeud est base sur un ESP32, connecte a plusieurs capteurs : DHT22 pour la temperature et l'humidite de l'air, BH1750 pour la luminosite, MQ135 pour la qualite de l'air, et un capteur de sol RS-485.

Le module MAX485 permet de faire l'interface entre l'ESP32 et le capteur de sol RS-485.

### Analyse des besoins et conception



Pour les acteurs humains, l'agriculteur doit pouvoir consulter les mesures en temps reel, recevoir des alertes et recommandations, effectuer un diagnostic foliaire, consulter l'historique et generer des rapports.

L'administrateur intervient pour valider les inscriptions, superviser les utilisateurs, les fermes, les zones et les noeuds, ainsi que gerer les demandes liees aux equipements.

Pour securiser l'acces, l'inscription de l'agriculteur ne donne pas directement acces a la plateforme. Elle passe d'abord par une verification email, puis par une validation administrateur, et le compte n'est active qu'apres l'installation reelle du materiel.

Ensuite, on a les composants du systeme. Le noeud IoT mesure les parametres du terrain et transmet automatiquement les donnees vers la plateforme.

Le service de notification sert a acheminer les alertes et les decisions vers les utilisateurs.

Enfin, le module IA est un composant interne du systeme. Il analyse les donnees des capteurs, detecte les anomalies, diagnostique les maladies foliaires et genere des recommandations adaptees.
#### diagramme de use case
Apres avoir identifie les acteurs et leurs besoins, j'ai represente les principales interactions dans un diagramme de cas d'utilisation global.

### presenatation de use case

Ensuite, pour mieux expliquer certains scenarios importants, j'ai utilise des diagrammes de sequence.

### sequence de generer rapport 
Ce diagramme montre la gestion du rapport mensuel par l’agriculteur.

L’agriculteur ouvre la page des rapports. L’interface demande au backend de charger le rapport et les compteurs, puis le backend récupère les données du mois depuis PostgreSQL.

Ensuite, l’agriculteur saisit les valeurs du compteur : début, fin, et les ajouts d’eau si nécessaire. Ces valeurs permettent de calculer la consommation d’eau du mois.

Deux cas sont possibles. Si les données sont incomplètes, le système affiche une erreur et demande de compléter les champs manquants. Si les données sont complètes, le backend valide les valeurs du compteur, enregistre les compteurs mensuels dans la base, puis recalcule le rapport.

Après validation, l’agriculteur peut cliquer sur Exporter. Si le rapport n’est pas encore validé, le système demande de le valider d’abord. Sinon, le système génère le PDF et le téléchargement devient disponible.


### sequence de supervisoon 
Ce diagramme de séquence montre la supervision des nœuds IoT par l’administrateur.
L’administrateur ouvre l’interface de supervision. L’interface demande au backend la liste des nœuds avec leur état technique.

Le backend récupère depuis PostgreSQL les informations nécessaires : ferme, zone, statut, batterie et dernière mesure reçue. À partir de ces données, le système indique si le nœud est en ligne, hors ligne ou à vérifier.

En plus de cette consultation, un service de monitoring fonctionne en arriere-plan. Il verifie periodiquement la derniere mesure recue de chaque noeud. Si un noeud deja installe ne transmet plus de donnees pendant une periode definie, le systeme le marque comme en erreur, cree une alerte technique et peut generer automatiquement une demande de maintenance.

Quand l’administrateur clique sur un nœud, le backend renvoie ses détails pour faciliter le suivi et la maintenance.

### class bDiagramm
Ce diagramme représente les principales classes du système AgroMind et leurs relations.

On a d’abord la classe User, qui représente l’utilisateur du système. Elle peut avoir deux rôles : Farmer ou Admin.
Le Farmer gère une ferme. Chaque Farm contient plusieurs Zones, et chaque zone peut contenir plusieurs Nœuds IoT. Ces nœuds collectent les mesures du terrain, comme l’humidité, la luminosité et la qualité de l’air.

À partir des Measurements, le système peut générer des Alertes, lorsqu’il y a une anomalie ou une violation agronomique, et des Prédictions, qui représentent les résultats de l’analyse intelligente.

L’Admin intervient pour valider les demandes d’inscription et traiter les demandes de service.

Enfin, la classe Scan de maladie représente le diagnostic foliaire à partir d’une image de feuille, avec la maladie prédite et le score de confiance.




### Analyse intelligente

La partie IA d'AgroMind combine plusieurs approches.

RandomForest permet de classer l'etat d'une zone : normal, surveillance ou critique selon les donnees capteurs.

IsolationForest permet de detecter les valeurs anormales dans les mesures IoT.

MobileNetV2 est utilise pour analyser les images des feuilles et identifier une maladie foliaire avec un score de confiance.

Le pipeline IA commence par le pretraitement des donnees : validation du format, nettoyage et redimensionnement des images si necessaire. Ensuite, les modeles effectuent leurs predictions. Enfin, une couche metier interprete les resultats selon le type de culture, le type de sol et les seuils definis.

Le resultat final est presente a l'utilisateur sous forme d'etat de zone, alertes hierarchisees, recommandations et diagnostic foliaire.

### Demonstration

Dans la demonstration, je montre le fonctionnement global de la plateforme.

On peut voir comment l'agriculteur consulte les mesures, les alertes, les recommandations, l'historique, les rapports et le diagnostic foliaire.

On peut aussi voir la partie administration, notamment la supervision des fermes, des zones, des noeuds IoT et le traitement des demandes d'installation ou de maintenance.

L'objectif est de montrer que la chaine fonctionne depuis la collecte des donnees terrain jusqu'a l'affichage des resultats dans l'interface.

### Conclusion et perspectives

Pour conclure, AgroMind est une plateforme intelligente qui relie le terrain agricole aux outils numeriques modernes.

Elle permet de collecter les mesures via IoT, de les transmettre avec MQTT, de les traiter avec un backend FastAPI, de les analyser avec l'intelligence artificielle, puis de les presenter a l'utilisateur a travers une interface web et mobile.

Comme perspectives, on peut collecter plus de donnees terrain sur plusieurs saisons pour ameliorer les modeles IA, enrichir le diagnostic foliaire avec plus de cultures et de maladies, automatiser l'irrigation avec une pompe ou une electrovanne, et ajouter un mode hors-ligne mobile avec synchronisation automatique.

Ce projet m'a permis de mettre en pratique plusieurs competences : systemes embarques, communication IoT, developpement backend, frontend web, mobile, base de donnees et intelligence artificielle.

Merci pour votre attention. Je suis maintenant prete a repondre a vos questions.

## Version courte si le temps est limite

Bonjour, je suis Samar Ben Abderrahmen et je vais vous presenter mon PFE intitule AgroMind, une plateforme intelligente de surveillance et de recommandation agricole.

Le probleme traite est le manque de suivi en temps reel dans les exploitations agricoles. Les anomalies liees a l'humidite, la temperature, la lumiere, la qualite de l'air ou les maladies foliaires peuvent etre detectees trop tard.

AgroMind repond a ce besoin avec une solution complete. Un noeud ESP32 collecte les donnees des capteurs, les envoie via MQTT, puis le backend FastAPI les stocke dans PostgreSQL et lance une analyse IA. Les resultats sont affiches dans un dashboard web et une application mobile.

L'architecture est organisee en couches : terrain IoT, communication MQTT, backend et stockage, module IA, puis interfaces utilisateur.

L'IA utilise RandomForest pour classer l'etat des zones, IsolationForest pour detecter les anomalies, et MobileNetV2 pour le diagnostic foliaire par image.

Les tests ont valide la chaine complete : capteurs ou simulateur, MQTT, backend, base de donnees, analyse IA, alertes, recommandations et affichage.

En conclusion, AgroMind montre comment l'IoT et l'IA peuvent aider l'agriculteur a prendre des decisions plus rapides et plus fiables.

## Reponses rapides pour le jury

**Pourquoi MQTT ?**  
Parce que MQTT est leger, rapide et adapte aux objets connectes. Il permet une communication publish/subscribe efficace entre les noeuds IoT et le backend.

**Pourquoi FastAPI ?**  
Parce que FastAPI est rapide, structure, type et fournit automatiquement une documentation Swagger pour tester les endpoints.

**Comment l'IA decide ?**  
Elle combine les mesures capteurs, les modeles de classification, la detection d'anomalies et des regles metier basees sur la culture et le type de sol.

**Pourquoi l'admin ne s'inscrit pas depuis l'interface publique ?**  
Pour des raisons de securite. Le compte admin est cree de maniere controlee, alors que l'inscription publique est reservee aux agriculteurs.

**Pourquoi l'inscription agriculteur passe par validation ?**  
Pour eviter les comptes non verifies ou sans installation reelle. L'agriculteur confirme son email, puis l'administrateur valide la demande et suit l'installation du materiel avant activation.

**Comment fonctionne la maintenance automatique ?**  
Un service de monitoring verifie periodiquement la derniere mesure recue de chaque noeud. Si un noeud reste silencieux trop longtemps, le systeme le marque en erreur, cree une alerte technique et peut generer une demande de maintenance.

**Que se passe-t-il si MQTT est indisponible ?**  
Le backend REST continue de fonctionner, mais les nouvelles mesures temps reel ne sont plus recues jusqu'au retour du broker MQTT.

**Le rapport mensuel est-il stocke ?**  
Non, il est genere a la demande a partir des donnees reelles historisees. Cela permet d'avoir un rapport toujours coherent avec les donnees en base.
