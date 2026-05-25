# AgroMind - Reponses rapides pour le jury

Ce fichier sert de fiche de revision. Il resume quoi dire si le jury pose des questions sur le code, le deploiement, le mobile ou la partie hardware.

## 1. Architecture globale

**Question possible:** comment l'application est organisee ?

**Reponse courte:**  
AgroMind est separe en quatre parties:
- Front web React deploye sur Vercel.
- Backend FastAPI deploye sur Render.
- Base PostgreSQL cloud sur Neon.
- Mobile Expo/React Native construit en APK avec EAS.
- Hardware ESP32 qui publie les mesures via MQTT vers HiveMQ Cloud.

**Phrase jury:**  
"J'ai choisi une architecture decouplee: l'interface, l'API, la base et l'IoT peuvent evoluer independamment. Cela rend le systeme plus stable en deploiement et plus simple a maintenir."

## 2. Pourquoi Vercel, Render et Neon ?

**Question possible:** pourquoi ces services ?

**Reponse courte:**  
Parce qu'ils proposent des offres gratuites et suffisantes pour une demonstration professionnelle:
- Vercel heberge le front React.
- Render heberge l'API FastAPI.
- Neon fournit PostgreSQL cloud.

**Phrase jury:**  
"Le but etait de sortir d'un fonctionnement local. Meme si mon PC est eteint, le web, l'API et la base restent accessibles."

## 3. Web: comment le front appelle le backend ?

**Fichiers:**  
- `Front/src/config/api.js`
- `Front/vercel.json`

**Reponse courte:**  
En production, le front appelle `/api/...`. Vercel redirige automatiquement ces routes vers le backend Render grace aux rewrites dans `vercel.json`.

**Phrase jury:**  
"Cote navigateur, je garde des appels propres vers `/api`. Vercel joue le role de proxy vers Render, ce qui evite les problemes d'URL et simplifie le CORS."

## 4. Mobile: pourquoi l'APK fonctionne PC eteint ?

**Fichiers:**  
- `agromind-mobile/eas.json`
- `agromind-mobile/src/api/api.js`

**Reponse courte:**  
L'APK contient l'URL du backend Render dans `EXPO_PUBLIC_API_URL`. Donc l'application mobile communique directement avec l'API cloud.

**Phrase jury:**  
"Expo Go sert au test rapide, mais l'APK EAS est une vraie application Android installee. Apres installation, elle n'a plus besoin de mon PC."

## 5. Authentification et roles

**Fichier:**  
- `back/smartfarm/app/routers/auth.py`

**Reponse courte:**  
Le backend gere login, inscription, validation email, reset password et roles. Les droits changent selon `role`: admin ou farmer.

**Phrase jury:**  
"L'inscription publique est reservee aux agriculteurs. Le role admin n'est pas cree publiquement pour eviter qu'un utilisateur s'attribue des privileges sensibles."

## 6. Pourquoi le reset password renvoie une reponse generique ?

**Fichier:**  
- `back/smartfarm/app/routers/auth.py`

**Reponse courte:**  
Pour ne pas reveler si un email existe dans la base. C'est une bonne pratique de securite.

**Phrase jury:**  
"Meme si l'email n'existe pas, l'API retourne un message neutre. Cela evite l'enumeration des comptes utilisateurs."

## 7. Email: pourquoi Brevo au lieu de SMTP Gmail ?

**Fichiers:**  
- `back/smartfarm/app/services/notification_service.py`
- `back/smartfarm/app/config.py`

**Reponse courte:**  
Render free peut bloquer les ports SMTP. Brevo utilise une API HTTPS, donc l'envoi des codes email est plus fiable en production.

**Phrase jury:**  
"J'ai garde une logique flexible: si `BREVO_API_KEY` existe, le backend utilise Brevo; sinon il peut revenir au SMTP en environnement local."

## 8. MQTT: pourquoi HiveMQ Cloud ?

**Fichiers:**  
- `back/smartfarm/app/services/mqtt_service.py`
- `Hard/ESP32_FINAL_FIXED.ino`

**Reponse courte:**  
HiveMQ Cloud remplace Mosquitto local. Le broker ne depend plus du PC ni du reseau local.

**Phrase jury:**  
"Avant, le broker MQTT etait local, donc fragile pour une demo. Maintenant l'ESP32 publie vers HiveMQ Cloud et Render s'abonne au meme broker."

## 9. Topic MQTT `smartfarm/+/sensors`

**Fichier:**  
- `back/smartfarm/app/services/mqtt_service.py`

**Reponse courte:**  
Le `+` signifie "n'importe quel noeud". Le backend ecoute tous les capteurs avec un seul abonnement.

**Phrase jury:**  
"Chaque noeud publie sur `smartfarm/{deviceId}/sensors`. Le backend s'abonne a `smartfarm/+/sensors`, donc il recoit automatiquement les mesures de tous les noeuds."

## 10. Flux d'une mesure capteur

**Question possible:** que se passe-t-il quand l'ESP32 envoie une mesure ?

**Reponse courte:**  
1. L'ESP32 lit les capteurs.
2. Il construit un JSON avec `device`, `soil`, `air`, `light`.
3. Il publie le JSON vers HiveMQ Cloud.
4. Le backend Render recoit le message MQTT.
5. Il cree une `Measurement` dans PostgreSQL Neon.
6. Le web/mobile lisent les donnees via l'API.

**Phrase jury:**  
"Le broker MQTT sert uniquement au temps reel. La verite durable est stockee dans PostgreSQL."

## 11. Hardware avec powerbank

**Fichier:**  
- `Hard/ESP32_FINAL_FIXED.ino`

**Reponse courte:**  
Apres upload du code, l'ESP32 peut fonctionner sur powerbank. Il a seulement besoin du WiFi configure.

**Phrase jury:**  
"Le PC sert uniquement a flasher la carte. Pendant la demo, l'ESP32 peut etre alimente par powerbank et envoyer les donnees directement au cloud."

## 12. Si le WiFi ou MQTT tombe ?

**Reponse courte:**  
Le backend reste disponible pour le web/mobile. Seules les nouvelles mesures temps reel s'arretent jusqu'au retour de la connexion.

**Phrase jury:**  
"Le systeme degrade proprement: les historiques, comptes, rapports et tableaux de bord restent accessibles; seul le flux temps reel est suspendu."

## 13. IA et alertes

**Question possible:** ou intervient l'IA ?

**Reponse courte:**  
Apres insertion d'une mesure, le backend lance une analyse pour detecter anomalies, risques et recommandations.

**Phrase jury:**  
"L'IA ne remplace pas l'agriculteur; elle assiste la decision en transformant les donnees capteurs en alertes et recommandations."

## 14. Ce que je montre en demo

Ordre conseille:
1. Ouvrir le web Vercel.
2. Login admin.
3. Montrer farmers, zones, nodes, mesures.
4. Montrer inscription farmer + verification email.
5. Montrer mot de passe oublie.
6. Ouvrir mobile APK.
7. Montrer que mobile et web lisent la meme base.
8. Allumer ESP32 sur powerbank ou lancer le simulateur MQTT backup.
9. Montrer les mesures qui arrivent.

## 15. Commandes utiles

Backend local:
```powershell
cd C:\Users\samar\Desktop\AgroMind\back\smartfarm
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Web local:
```powershell
cd C:\Users\samar\Desktop\AgroMind\Front
npm start
```

Mobile APK:
```powershell
cd C:\Users\samar\Desktop\AgroMind\agromind-mobile
npx eas build -p android --profile preview
```

MQTT simulator backup:
```powershell
cd C:\Users\samar\Desktop\AgroMind\back\smartfarm
python mqtt_simulator.py --host HOST_HIVEMQ --port 8883 --username USER --password PASS --tls --node-map 6:ESP32-F4-Z6 --scenario normal --interval 5
```

