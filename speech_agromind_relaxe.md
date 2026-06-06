# Speech AgroMind - version relaxee

## Remarque maintenance

Dans l'etude de l'existant, il vaut mieux ne pas dire: "il n'y a pas de maintenance".

Dis plutot:

```text
Dans certaines solutions, le suivi des equipements et des demandes de maintenance n'est pas toujours centralise ou simple a gerer.
```

Cette phrase est plus correcte et plus professionnelle.

## Speech complet

Bonjour Mesdames et Messieurs les membres du jury.

Je me presente, Samar Ben Abderrahmen, etudiante en Licence Systemes Embarques et Internet des Objets a l'Institut Superieur d'Informatique et des Technologies de Communication de Hammam Sousse.

Aujourd'hui, je vais vous presenter mon projet de fin d'etudes intitule AgroMind, une plateforme intelligente de surveillance et de recommandation agricole.

On va commencer par le plan de presentation.

Dans cette presentation, je vais suivre une logique simple : d'abord le cadre general du projet, ensuite la solution proposee, puis l'architecture et la conception. Apres, je passerai a la realisation technique, a l'intelligence artificielle, a la demonstration, et enfin aux limites, perspectives et conclusion.

Avant d'entrer dans les details techniques, il est important de rappeler que l'agriculture est un domaine tres sensible aux conditions environnementales. La temperature, l'humidite du sol, la lumiere, la qualite de l'air et l'etat des plantes peuvent influencer directement la production.

Ce projet est realise dans le cadre de ma formation a l'ISITCOM, en Licence Systemes Embarques et Internet des Objets. Ce cadre est coherent avec le sujet, car AgroMind combine l'IoT, les systemes embarques, le developpement logiciel et l'intelligence artificielle appliquee a l'agriculture.

Concernant le contexte du projet, l'agriculture fait aujourd'hui face a une pression climatique importante et a un stress hydrique. En meme temps, le suivi reste souvent manuel et non continu. Les anomalies ou les maladies peuvent donc etre detectees trop tard, ce qui peut entrainer une baisse de production.

C'est pour cela qu'il y a un besoin d'une surveillance en temps reel.

Dans l'existant, on trouve des methodes traditionnelles comme l'observation visuelle et les mesures manuelles. Elles sont simples, mais elles ne permettent pas un suivi continu.

Il existe aussi des solutions plus avancees, comme les stations meteorologiques ou les systemes IoT. Elles peuvent offrir des mesures et des alertes, mais elles restent parfois couteuses, complexes, ou limitees a certains besoins. Dans certaines solutions, le suivi des equipements et des demandes de maintenance n'est pas toujours centralise ou simple a gerer.

Ces limites nous amenent a la problematique suivante : comment concevoir un systeme IoT intelligent, fiable et accessible, capable d'ameliorer la surveillance agricole et l'aide a la decision en temps reel ?

### La solution proposee est AgroMind.

AgroMind est une plateforme de smart farming composee de plusieurs parties. D'abord, un noeud IoT contenant plusieurs capteurs collecte les mesures du terrain. Ces donnees sont ensuite envoyees via MQTT vers le backend, qui les stocke dans la base de donnees et lance une analyse intelligente.

Les resultats sont affiches dans un dashboard web et dans une application mobile. L'agriculteur peut consulter les mesures en temps reel, recevoir des alertes, obtenir des recommandations, consulter l'historique, generer des rapports et effectuer un diagnostic foliaire a partir d'une image.

L'architecture d'AgroMind est organisee en plusieurs couches. La couche terrain contient les noeuds ESP32 et les capteurs. La couche communication repose sur MQTT. La couche traitement et stockage contient le backend FastAPI et PostgreSQL. Ensuite, la couche intelligence artificielle analyse les mesures et les images. Enfin, la couche presentation permet l'affichage des resultats sur web et mobile.

Pour les outils et technologies, j'ai utilise VS Code, Git/GitHub et Postman pour le developpement et les tests API. Cote backend, j'ai utilise Python, FastAPI, SQLAlchemy et PostgreSQL. Pour la communication IoT, j'ai utilise MQTT avec Mosquitto et des messages au format JSON. Cote interface, j'ai utilise React pour le web et React Native avec Expo pour le mobile. Pour l'IA, j'ai integre RandomForest, IsolationForest et MobileNetV2.

Pour la realisation materielle, le noeud IoT est base sur un ESP32. Il est connecte a plusieurs capteurs : DHT22 pour la temperature et l'humidite de l'air, BH1750 pour la luminosite, MQ135 pour la qualite de l'air, et un capteur de sol RS-485. Le module MAX485 permet la communication entre l'ESP32 et le capteur RS-485.

Apres la lecture des mesures, l'ESP32 prepare les donnees et les envoie au backend via MQTT.

Dans l'analyse des besoins, l'acteur principal est l'agriculteur. Il peut consulter les mesures, recevoir les alertes et recommandations, effectuer un diagnostic foliaire, consulter l'historique et generer des rapports.

L'administrateur intervient pour valider les inscriptions, superviser les fermes, les zones et les noeuds IoT, et gerer les demandes des agriculteurs, comme les demandes d'installation ou de maintenance.

Le noeud IoT, le service de notification et le module IA participent aussi au fonctionnement du systeme. Le module IA n'est pas un acteur externe, mais un composant interne qui analyse les donnees et aide a generer des decisions.

Dans la conception, le diagramme de classes represente les principales entites du systeme : utilisateur, ferme, zone, noeud, mesure, alerte, prediction, scan de maladie et demandes. Cette structure permet d'organiser la base de donnees et de garder une logique claire.

La partie IA combine plusieurs modeles. RandomForest classe l'etat de la zone en normal, surveillance ou critique. IsolationForest detecte les valeurs anormales dans les mesures IoT. MobileNetV2 analyse les images des feuilles pour identifier une maladie avec un score de confiance.

Le pipeline IA commence par le pretraitement des donnees, puis la prediction, et enfin une decision metier basee sur le contexte agricole, comme le type de culture et le type de sol. Le resultat final est affiche sous forme d'alertes, recommandations, score de sante et diagnostic foliaire.

Les interfaces web et mobile rendent les resultats exploitables. Le dashboard web donne une vision globale de la ferme, tandis que l'application mobile permet a l'agriculteur d'acceder rapidement aux informations depuis le terrain.

Pour valider le projet, j'ai teste la chaine complete : acquisition des donnees, publication MQTT, reception par le backend, stockage en base, analyse IA et affichage dans les interfaces. J'ai aussi teste les endpoints API, les alertes, les recommandations et les rapports.

Comme limites, les modeles IA doivent encore etre ameliores avec plus de donnees reelles. Le temps reel cote interface peut aussi etre renforce avec WebSocket, et les tests automatises peuvent etre enrichis.

Comme perspectives, on peut entrainer les modeles avec des donnees agricoles reelles, ajouter plus de cultures et de maladies, deployer la solution en cloud, et connecter des actionneurs comme une pompe ou une electrovanne pour automatiser l'irrigation.

Pour conclure, AgroMind est une plateforme qui relie le terrain agricole aux outils numeriques modernes. Elle permet de collecter des mesures, les transmettre via MQTT, les analyser avec l'IA, puis les afficher sur web et mobile sous forme d'informations utiles.

Ce projet m'a permis de mettre en pratique plusieurs competences : systemes embarques, communication IoT, backend, base de donnees, frontend web, mobile et intelligence artificielle.

Merci pour votre attention. Je suis maintenant prete a repondre a vos questions.
