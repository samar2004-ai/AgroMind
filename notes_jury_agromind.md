# Notes Jury - AgroMind

## Note 1 - Gestion des comptes Admin vs Farmer
- Dans AgroMind, l'inscription est reservee aux agriculteurs (farmer).
- Le compte administrateur n'est pas cree via un parcours public pour des raisons de securite.
- L'administrateur dispose uniquement d'un parcours d'authentification (login) dans l'application.
- La creation d'un compte admin est controlee (hors auto-inscription), afin de proteger les droits sensibles.

### Reponse type devant le jury
"Dans notre systeme, l'inscription est reservee aux agriculteurs. Les comptes administrateurs ne sont pas auto-crees pour des raisons de securite et de gouvernance. L'administrateur existe deja dans le systeme via un processus controle, puis il s'authentifie pour gerer la plateforme."

### Reponse complete devant le jury
Dans notre architecture, l'inscription publique est volontairement limitee aux agriculteurs.
Un compte administrateur ne peut pas etre cree depuis l'interface publique pour eviter qu'un utilisateur externe puisse s'attribuer le role admin.
L'admin est cree par une procedure interne cote backend, executee une seule fois lors de l'installation du systeme.
Cette procedure insere l'utilisateur avec le role "admin" dans la base de donnees et stocke uniquement le mot de passe hashe, jamais le mot de passe en clair.
Ensuite, l'admin peut se connecter depuis la meme page de login, mais il aura des droits differents grace au champ "role".

C'est une decision de securite: le role admin est sensible, donc il ne doit pas etre accessible par le formulaire public.

Farmer: inscription publique -> pending_review -> validation admin -> active
Admin: provisioning interne serveur -> role admin -> acces dashboard admin

### Justification courte
1. Securite: eviter qu'un utilisateur non autorise obtienne des privileges admin.
2. Controle d'acces: les droits admin sont critiques (utilisateurs, noeuds, configuration).
3. Gouvernance: la creation admin suit une procedure interne maitrisee.

## Note 2 - Politique de stockage des rapports mensuels
Dans notre architecture, nous avons fait le choix de ne pas stocker le rapport mensuel comme document fige dans la base de donnees, mais de stocker uniquement les donnees metier historisees (mesures capteurs, alertes, scans IA, demandes, etc.) avec leurs dates. Cette approche est plus fiable et plus evolutive: a tout moment, on peut regenerer un rapport pour n importe quel mois (ex. janvier meme si on est en mai), avec les regles de calcul les plus a jour, sans risque d incoherence entre un ancien rapport statique et les donnees reelles. En pratique, la base conserve la verite metier, et le rapport est une vue dynamique produite a la demande.

## Note 3 - Alertes (explication champs)
- `parameter` : indique la variable capteur concernee par l alerte (ex: `temperature`, `soilHumidity`, `ec_sol`, `air_quality_ppm`).
- `issue` : indique la nature du probleme detecte sur cette variable (ex: `Too high`, `Too low`, `Out of range`, `Valeur incoherente`).

### Reponse courte jury
`parameter` = quelle variable pose probleme.
`issue` = quel type d anomalie est detecte.

## Note 4 - Nature du service de notification (interne vs externe)
Dans AgroMind, le service de notification est de nature hybride:
- Interne: la logique de declenchement et d orchestration est implemente dans le backend (module notification_service).
- Externe: l envoi effectif passe par des fournisseurs tiers (SMTP pour email, Twilio pour SMS) selon la configuration.

### Reponse jury
Le module de notification est interne sur le plan applicatif, mais il consomme des services externes pour la diffusion des messages. C est pourquoi, dans le use case global, il est pertinent de representer un acteur externe generique "Service de notification".

## Note 5 - Cohérence métier des résultats IA
Cette regle signifie que le systeme verifie si le resultat donne par l IA est logique par rapport au contexte agricole de la zone.

### Exemples concrets
- Si l utilisateur declare une culture de tomate, l IA ne doit pas retourner une maladie qui concerne uniquement le ble.
- Si une zone possede un sol sec et des mesures normales, l IA ne doit pas signaler un risque critique sans raison coherente.
- Si l image analysee ne correspond pas au type de culture declare, le systeme peut signaler une incoherence.

## Note 6 - Signification du topic MQTT `smartfarm/+/sensors`
- `smartfarm` : racine des topics du projet.
- `+` : wildcard MQTT sur un seul niveau (n importe quel `device_id`).
- `sensors` : canal des mesures capteurs.

Concretement, le backend s abonne une seule fois a `smartfarm/+/sensors` et recoit automatiquement:
- `smartfarm/ESP32-GREENHOUSE-AB12CD34/sensors`
- `smartfarm/NODE_01/sensors`
- `smartfarm/SIM_NODE_X/sensors`

### Reponse courte jury
`smartfarm/+/sensors` permet d ecouter les mesures de tous les noeuds sans creer un abonnement par noeud.

## Note 7 - Que se passe-t-il si le broker MQTT est indisponible ?
Si le broker MQTT est arrete (ou inaccessible reseau), le backend FastAPI continue de fonctionner pour les routes REST (authentification, historiques, rapports, gestion des fermes/zones/noeuds, etc.).
En revanche, l ingestion temps reel est suspendue: aucune nouvelle mesure capteur n est recue tant que la connexion MQTT n est pas retablie.

### Reponse courte jury
API REST disponibles, mais flux capteurs temps reel en pause jusqu au retour du broker MQTT.

## Note 8 - Signification de "migrations add-only au demarrage"
L expression "migrations add-only" signifie que, au demarrage du backend, la fonction `_ensure_schema_migrations` applique des mises a jour non destructives du schema:
- elle ajoute des colonnes manquantes si necessaire ;
- elle ne supprime pas les tables/colonnes existantes.

Objectif: faire evoluer la base sans casser les donnees deja en production.

### Reponse courte jury
`add-only` = migration par ajout uniquement, pour proteger les donnees existantes.
