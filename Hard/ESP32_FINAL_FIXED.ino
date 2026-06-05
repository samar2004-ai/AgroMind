#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ModbusMaster.h>
#include <Wire.h>
#include <BH1750.h>
#include "DHT.h"
#include <ArduinoJson.h>
#include <ctime>
#include <time.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

// -----------------------------------------------------------------------------
// CONFIGURATION WiFi + MQTT
// -----------------------------------------------------------------------------
// JURY: Le PC n'est pas necessaire apres l'upload. L'ESP32 peut etre alimente
// par powerbank, se connecter au WiFi, puis publier vers HiveMQ Cloud.
const char* ssid = "TOPNET_80D0";
const char* password = "7r97fju3ik";
const char* mqtt_server = "3c0624706f164ab3bb17a965ade1a8ca.s1.eu.hivemq.cloud";
const int mqtt_port = 8883;
const bool MQTT_USE_TLS = true;
const char* mqtt_user = "agromind-device";
const char* mqtt_password = "Azerty456&";

const int FARM_ID = 4;
const int ZONE_ID = 6; // OnesPeace - Zone A dans la base Render
const char* ZONE_LOCATION = "zone_6";


#define DE_PIN 18
#define RE_PIN 19
#define RX_PIN 16
#define TX_PIN 17

ModbusMaster node;



#define DHTPIN 14
#define DHTTYPE DHT22
DHT dht(DHTPIN, DHTTYPE);

#define MQ135PIN 34
BH1750 lightMeter;

// CLIENTS WiFi + MQTT


WiFiClient plainClient;
WiFiClientSecure secureClient;
PubSubClient client(plainClient);

Client& mqttNetworkClient() {
 return MQTT_USE_TLS ? (Client&)secureClient : (Client&)plainClient;
}


// VARIABLES GLOBALES

const char* DEVICE_ID = "ESP32-F4-Z6";
String clientID = DEVICE_ID; // Device ID unique (stable)
String baseTopic = "smartfarm/" + String(DEVICE_ID); // smartfarm/{clientID}

// Donnees des capteurs
float soilHum = 0, soilTemp = 0, ec = 0;
float airTemp = 0, airHum = 0;
float airPPM = 0;
float co2PPM = 0;
float gasPPM = 0;
float lux = 0;
int mq135Raw = 0;

// Timers
unsigned long lastSensorRead = 0;
unsigned long lastMQTTPublish = 0;
unsigned long lastMQTTReconnect = 0;
unsigned long lastWiFiReconnect = 0;

const unsigned long SENSOR_READ_INTERVAL = 2000; // 2 secondes
const unsigned long MQTT_PUBLISH_INTERVAL = 10000; // 10 secondes
const unsigned long MQTT_RECONNECT_INTERVAL = 5000; // 5 secondes
const unsigned long WIFI_RECONNECT_INTERVAL = 10000; // 10 secondes


// FONCTIONS RS485

void preTransmission() {
 digitalWrite(DE_PIN, HIGH);
 digitalWrite(RE_PIN, HIGH);
}

void postTransmission() {
 digitalWrite(DE_PIN, LOW);
 digitalWrite(RE_PIN, LOW);
}

// FONCTION: Convertir MQ135 en PPM


float mq135ToPPM(int raw) {
 // Indice gaz MQ135 base sur la lecture brute. Ce n'est pas un vrai CO2 ppm:
 // l'alerte feu utilise surtout la montee rapide, pas la valeur absolue.
 float ppm = 400.0f + (raw * 3.0f);
 if (ppm > 6000) ppm = 6000;
 if (ppm < 400) ppm = 400;
 return ppm;
}

float mq135ToCO2Estimate(int raw) {
 float ppm = 400.0f + (raw * 0.4f);
 if (ppm > 2000) ppm = 2000;
 if (ppm < 400) ppm = 400;
 return ppm;
}


// FONCTION: Lire les capteurs


void readAllSensors() {
 Serial.println("");
 Serial.println(" LECTURE DES CAPTEURS");
 Serial.println("");
 
 // 1. RS485 - CAPTEUR SOL
 uint8_t result = node.readHoldingRegisters(0x0000, 3);
 
 if (result == node.ku8MBSuccess) {
 soilHum = node.getResponseBuffer(0) / 10.0;
 soilTemp = node.getResponseBuffer(1) / 10.0;
 ec = node.getResponseBuffer(2);
 
 Serial.print(" Sol Humidite: ");
 Serial.print(soilHum);
 Serial.println(" %");
 Serial.print(" Sol Temp: ");
 Serial.print(soilTemp);
 Serial.println(" C");
 Serial.print(" Sol EC: ");
 Serial.println(ec);
 
 } else {
 Serial.print(" RS485 Erreur: 0x");
 Serial.println(result, HEX);
 soilHum = -1;
 soilTemp = -1;
 ec = -1;
 }
 
 // 2. DHT22 - CAPTEUR AIR
 float h = dht.readHumidity();
 float t = dht.readTemperature();
 
 if (isnan(t) || isnan(h)) {
 Serial.println(" DHT22 Erreur");
 airTemp = -1;
 airHum = -1;
 } else {
 airTemp = t;
 airHum = h;
 
 Serial.print(" Air Temp: ");
 Serial.print(airTemp);
 Serial.println(" C");
 Serial.print(" Air Humidite: ");
 Serial.print(airHum);
 Serial.println(" %");
 }

 // 3. MQ135 - QUALITE AIR
 mq135Raw = analogRead(MQ135PIN);
 gasPPM = mq135ToPPM(mq135Raw);
 co2PPM = mq135ToCO2Estimate(mq135Raw);
 airPPM = co2PPM;

 Serial.print(" MQ135 raw: ");
 Serial.println(mq135Raw);
 Serial.print(" CO2 estime: ");
 Serial.print(co2PPM);
 Serial.println(" ppm");
 Serial.print(" Gaz: ");
 Serial.print(gasPPM);
 Serial.println(" ppm");
 
 // 4. BH1750 - LUMIERE
 lux = lightMeter.readLightLevel();
 
 Serial.print(" LUMIERE: ");
 Serial.print(lux);
 Serial.println(" lux");
 
 Serial.println("\n");
}

// FONCTION: Publier les Donnees JSON (NOUVEAU FORMAT)


void publishSensorData() {
 Serial.println("Tentative publication MQTT JSON...");

 if (WiFi.status() != WL_CONNECTED) {
 Serial.println("Publication impossible: WiFi non connecte");
 return;
 }

 if (!client.connected()) {
 Serial.print("Publication impossible: MQTT non connecte. State=");
 Serial.println(client.state());
 return;
 }
 
 // Creer JSON
 JsonDocument doc;
 
 doc["device"]["id"] = clientID;
 doc["device"]["farm_id"] = FARM_ID;
 doc["device"]["zone_id"] = ZONE_ID;
 doc["device"]["location"] = ZONE_LOCATION;
 
 doc["soil"]["humidity"] = soilHum;
 doc["soil"]["temperature"] = soilTemp;
 doc["soil"]["ec"] = ec;
 
 doc["air"]["temperature"] = airTemp;
 doc["air"]["humidity"] = airHum;
 doc["air"]["co2_ppm"] = co2PPM;
 doc["air"]["gas_ppm"] = gasPPM;
 doc["air"]["mq135_ppm"] = gasPPM;
 doc["air"]["mq135_raw"] = mq135Raw;
 
 doc["light"]["lux"] = lux;
 
 // Timestamp
 time_t now = time(nullptr);
 if (now > 24 * 3600) {
 char timestamp[30];
 strftime(timestamp, sizeof(timestamp), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));
 doc["timestamp"] = timestamp;
 }
 
 // JURY: Topic unique par noeud. Le backend ecoute smartfarm/+/sensors,
 // donc il recoit automatiquement tous les ESP32 sans configuration par noeud.
 // Publier sur smartfarm/{clientID}/sensors
 char buffer[512];
 serializeJson(doc, buffer);
 
 String topic = baseTopic + "/sensors";
 bool ok = client.publish(topic.c_str(), buffer);
 
 Serial.println(ok ? " Donnees publiees via MQTT" : " Publish MQTT FAILED");
 Serial.print(" Topic: ");
 Serial.println(topic);
 Serial.print(" Payload: ");
 Serial.println(buffer);
}

// -----------------------------------------------------------------------------
// CALLBACK MQTT
// -----------------------------------------------------------------------------
void callback(char* topic, byte* payload, unsigned int length) {
 String message = "";
 for (int i = 0; i < length; i++) {
 message += (char)payload[i];
 }
 
 Serial.print(" Message recu: [");
 Serial.print(topic);
 Serial.print("]: ");
 Serial.println(message);
 
 // Traiter les commandes
 String topicCommand = baseTopic + "/command";
 if (String(topic) == topicCommand) {
 if (message == "RESET") {
 Serial.println(" RESET du systeme");
 ESP.restart();
 }
 }
}

// -----------------------------------------------------------------------------
// FONCTION: Reconnecter MQTT
// -----------------------------------------------------------------------------
void reconnectMQTT() {
 if (WiFi.status() != WL_CONNECTED) {
 Serial.println("MQTT impossible: WiFi non connecte");
 return;
 }

 if (millis() - lastMQTTReconnect < MQTT_RECONNECT_INTERVAL) {
 return;
 }
 
 lastMQTTReconnect = millis();
 
 if (!client.connected()) {
 Serial.print("Test TCP MQTT ");
 Serial.print(mqtt_server);
 Serial.print(":");
 Serial.print(mqtt_port);
 Serial.print(" ... ");

 Client& testClient = mqttNetworkClient();
 if (testClient.connect(mqtt_server, mqtt_port)) {
 Serial.println("OK");
 testClient.stop();
 } else {
 Serial.println("FAILED");
 Serial.print("ESP32 IP: ");
 Serial.println(WiFi.localIP());
 Serial.print("WiFi RSSI: ");
 Serial.println(WiFi.RSSI());
 return;
 }

 client.disconnect();
 mqttNetworkClient().stop();
 delay(200);

 Serial.print("Tentative MQTT vers ");
 Serial.print(mqtt_server);
 Serial.print(":");
 Serial.print(mqtt_port);
 Serial.print(" avec clientID=");
 Serial.println(clientID);
 
 String topicStatus = baseTopic + "/status";

 bool connected;
 if (strlen(mqtt_user) > 0 && strlen(mqtt_password) > 0) {
 connected = client.connect(clientID.c_str(), mqtt_user, mqtt_password, topicStatus.c_str(), 0, true, "OFFLINE");
 } else {
 connected = client.connect(clientID.c_str(), topicStatus.c_str(), 0, true, "OFFLINE");
 }

 if (connected) {
 Serial.println("MQTT Connecte!");
 
 // S'abonner aux commandes
 String topicCommand = baseTopic + "/command";
 client.subscribe(topicCommand.c_str());
 
 // Publier le statut
 client.publish(topicStatus.c_str(), "ONLINE", true);
 
 } else {
 Serial.print(" Erreur: ");
 Serial.println(client.state());
 }
 }
}

// -----------------------------------------------------------------------------
// FONCTION: Connecter WiFi avec la methode validee
// -----------------------------------------------------------------------------
const char* wifiStatusLabel(int status) {
 switch (status) {
 case WL_IDLE_STATUS: return "IDLE";
 case WL_NO_SSID_AVAIL: return "NO_SSID_AVAIL";
 case WL_SCAN_COMPLETED: return "SCAN_COMPLETED";
 case WL_CONNECTED: return "CONNECTED";
 case WL_CONNECT_FAILED: return "CONNECT_FAILED";
 case WL_CONNECTION_LOST: return "CONNECTION_LOST";
 case WL_DISCONNECTED: return "DISCONNECTED";
 default: return "UNKNOWN";
 }
}

void printWiFiScan() {
 Serial.println("Scan WiFi disponible...");
 int networks = WiFi.scanNetworks(false, true);
 if (networks <= 0) {
 Serial.println(" Aucun reseau WiFi detecte par l'ESP32");
 WiFi.scanDelete();
 return;
 }

 bool targetFound = false;
 for (int i = 0; i < networks; i++) {
 String foundSsid = WiFi.SSID(i);
 if (foundSsid == ssid) targetFound = true;
 Serial.print(" - ");
 Serial.print(foundSsid);
 Serial.print(" | RSSI=");
 Serial.print(WiFi.RSSI(i));
 Serial.print(" dBm | canal=");
 Serial.print(WiFi.channel(i));
 Serial.print(" | ");
 Serial.println((WiFi.encryptionType(i) == WIFI_AUTH_OPEN) ? "open" : "secure");
 }

 if (targetFound) {
 Serial.println(" SSID cible trouve dans le scan.");
 } else {
 Serial.print(" SSID cible introuvable: ");
 Serial.println(ssid);
 Serial.println(" Verifier nom WiFi exact, 2.4GHz active, distance routeur, et hotspot/routeur allume.");
 }
 WiFi.scanDelete();
}

void connectWiFi() {
 Serial.println("Connexion WiFi...");

 WiFi.mode(WIFI_STA);
 WiFi.setSleep(false);
 WiFi.setAutoReconnect(true);
 WiFi.persistent(false);
 WiFi.setTxPower(WIFI_POWER_19_5dBm);
 WiFi.disconnect(false);
 delay(1000);
 Serial.print("SSID cible: ");
 Serial.println(ssid);
 WiFi.begin(ssid, password);

 int wifi_attempts = 0;
 while (WiFi.status() != WL_CONNECTED && wifi_attempts < 30) {
 delay(500);
 Serial.print(".");
 Serial.print(" status=");
 Serial.print(WiFi.status());
 Serial.print(" ");
 Serial.println(wifiStatusLabel(WiFi.status()));
 wifi_attempts++;
 }

 if (WiFi.status() == WL_CONNECTED) {
 Serial.println("\n WiFi Connecte!");
 Serial.print("IP ESP32: ");
 Serial.println(WiFi.localIP());
 Serial.print("RSSI: ");
 Serial.println(WiFi.RSSI());
 } else {
 Serial.println("\n WiFi non connecte. Reconnexion automatique active.");
 Serial.print("Status final: ");
 Serial.print(WiFi.status());
 Serial.print(" ");
 Serial.println(wifiStatusLabel(WiFi.status()));
 printWiFiScan();
 }
 Serial.println();
}

// -----------------------------------------------------------------------------
// FONCTION: Tester si le broker MQTT est accessible depuis ESP32
// -----------------------------------------------------------------------------
void testMosquittoPort() {
 if (WiFi.status() != WL_CONNECTED) {
 Serial.println("Test MQTT impossible: WiFi non connecte");
 return;
 }

 Serial.print("Test TCP vers MQTT ");
 Serial.print(mqtt_server);
 Serial.print(":");
 Serial.println(mqtt_port);

 Client& testClient = mqttNetworkClient();
 if (testClient.connect(mqtt_server, mqtt_port)) {
 Serial.println("OK: broker MQTT accessible depuis ESP32");
 testClient.stop();
 } else {
 Serial.println("ERREUR: broker MQTT inaccessible depuis ESP32");
 }
}

// -----------------------------------------------------------------------------
// SETUP
// -----------------------------------------------------------------------------
void setup() {
 WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
 Serial.begin(115200);
 delay(2000);
 
 Serial.println("\n\n");
 Serial.println(" systeme SERRE - VERSION FINALE ");
 Serial.println(" WiFi + MQTT + JSON Format ");
 Serial.println("\n");
 
 // 1. RS485
 Serial.println("Initialisation RS485...");
 pinMode(DE_PIN, OUTPUT);
 pinMode(RE_PIN, OUTPUT);
 digitalWrite(DE_PIN, LOW);
 digitalWrite(RE_PIN, LOW);
 
 Serial2.begin(4800, SERIAL_8N1, RX_PIN, TX_PIN);
 node.begin(1, Serial2);
 node.preTransmission(preTransmission);
 node.postTransmission(postTransmission);
 
 Serial.println(" RS485 pret\n");
 
 // 2. DHT22
 Serial.println("Initialisation DHT22...");
 dht.begin();
 Serial.println(" DHT22 pret\n");
 
 // 3. BH1750
 Serial.println("Initialisation BH1750...");
 Wire.begin(21, 22);
 
 if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
 Serial.println(" BH1750 pret\n");
 } else {
 Serial.println(" BH1750 Erreur!\n");
 }
 
 // 4. MQ135
 Serial.println("Initialisation MQ135...");
 pinMode(MQ135PIN, INPUT);
 Serial.println(" MQ135 pret");
 Serial.println(" Chauffe MQ135 (5 secondes)...");
 delay(5000);
 Serial.println(" MQ135 pret\n");
 
 // 5. WiFi
 connectWiFi();
 
 // 6. NTP
 Serial.println("Synchronisation NTP...");
 configTime(0, 0, "pool.ntp.org", "time.nist.gov");
 
 time_t now = time(nullptr);
 int ntp_attempts = 0;
 while (now < 24 * 3600 && ntp_attempts < 20) {
 delay(500);
 Serial.print(".");
 now = time(nullptr);
 ntp_attempts++;
 }
 
 if (now > 24 * 3600) {
 Serial.println("\n NTP synchronise!");
 } else {
 Serial.println("\n NTP non disponible, le serveur utilisera son heure.");
 }
 Serial.println();
 
 // 7. MQTT
 clientID = DEVICE_ID;
 baseTopic = "smartfarm/" + clientID;
 
 Serial.print("Device ID: ");
 Serial.println(clientID);
 Serial.print("Base Topic: ");
 Serial.println(baseTopic);
 Serial.println();
 
 Serial.println("Connexion MQTT...");
 if (MQTT_USE_TLS) {
 secureClient.setInsecure();
 client.setClient(secureClient);
 } else {
 client.setClient(plainClient);
 }
 client.setServer(mqtt_server, mqtt_port);
 client.setCallback(callback);
 client.setKeepAlive(60);
 client.setSocketTimeout(10);
 client.setBufferSize(512);

 testMosquittoPort();
 reconnectMQTT();
 
 Serial.println("\n");
 Serial.println(" systeme pret! ");
 Serial.println("\n");
}

// -----------------------------------------------------------------------------
// LOOP
// -----------------------------------------------------------------------------
void loop() {
 
 // Maintenir connexions
 if (WiFi.status() != WL_CONNECTED) {
 if (millis() - lastWiFiReconnect > WIFI_RECONNECT_INTERVAL) {
 lastWiFiReconnect = millis();
 Serial.println(" WiFi perdu!");
 connectWiFi();
 }
 }
 
 if (WiFi.status() == WL_CONNECTED && !client.connected()) {
 reconnectMQTT();
 }

 if (WiFi.status() == WL_CONNECTED && client.connected()) {
 client.loop();
 }
 
 // Lire capteurs
 if (millis() - lastSensorRead > SENSOR_READ_INTERVAL) {
 lastSensorRead = millis();
 readAllSensors();
 }
 
 // Publier Donnees
 if (millis() - lastMQTTPublish > MQTT_PUBLISH_INTERVAL) {
 lastMQTTPublish = millis();
 publishSensorData();
 }
 
 delay(100);
}




