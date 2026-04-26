#include <WiFi.h>
#include <PubSubClient.h>
#include <ModbusMaster.h>
#include <Wire.h>
#include <BH1750.h>
#include "DHT.h"
#include <ArduinoJson.h>
#include <ctime>
#include <time.h>

// ═══════════════════════════════════════════════════════════════════════════
// CONFIGURATION WiFi + MQTT
// ═══════════════════════════════════════════════════════════════════════════

const char* ssid = "TOPNET_80D0";
const char* password = "7r97fju3ik";
const char* mqtt_server = "192.168.1.11";
const int mqtt_port = 1883;

// ═══════════════════════════════════════════════════════════════════════════
// CONFIGURATION RS485 (Modbus)
// ═══════════════════════════════════════════════════════════════════════════

#define DE_PIN 18
#define RE_PIN 19
#define RX_PIN 16
#define TX_PIN 17

ModbusMaster node;

// ═══════════════════════════════════════════════════════════════════════════
// CONFIGURATION CAPTEURS LOCAUX
// ═══════════════════════════════════════════════════════════════════════════

#define DHTPIN    14
#define DHTTYPE   DHT22
DHT dht(DHTPIN, DHTTYPE);

#define MQ135PIN  34
BH1750 lightMeter;

// ═══════════════════════════════════════════════════════════════════════════
// CLIENTS WiFi + MQTT
// ═══════════════════════════════════════════════════════════════════════════

WiFiClient espClient;
PubSubClient client(espClient);

// ═══════════════════════════════════════════════════════════════════════════
// VARIABLES GLOBALES
// ═══════════════════════════════════════════════════════════════════════════

String clientID = "";  // Device ID unique
String baseTopic = "";  // smartfarm/{clientID}

// Données des capteurs
float soilHum = 0, soilTemp = 0, ec = 0;
float airTemp = 0, airHum = 0;
float airPPM = 0;
float lux = 0;

// Timers
unsigned long lastSensorRead = 0;
unsigned long lastMQTTPublish = 0;
unsigned long lastMQTTReconnect = 0;

const unsigned long SENSOR_READ_INTERVAL = 2000;      // 2 secondes
const unsigned long MQTT_PUBLISH_INTERVAL = 10000;    // 10 secondes
const unsigned long MQTT_RECONNECT_INTERVAL = 5000;   // 5 secondes

// ═══════════════════════════════════════════════════════════════════════════
// FONCTIONS RS485
// ═══════════════════════════════════════════════════════════════════════════

void preTransmission() {
  digitalWrite(DE_PIN, HIGH);
  digitalWrite(RE_PIN, HIGH);
}

void postTransmission() {
  digitalWrite(DE_PIN, LOW);
  digitalWrite(RE_PIN, LOW);
}

// ═══════════════════════════════════════════════════════════════════════════
// FONCTION: Convertir MQ135 en PPM
// ═══════════════════════════════════════════════════════════════════════════

float mq135ToPPM(int raw) {
  float voltage = raw * (3.3f / 4095.0f);
  if (voltage <= 0) return 400;  // Valeur par défaut
  
  float ppm = 116.6f * pow((voltage / 3.3f), -2.77f);
  
  // Limiter les valeurs à une plage raisonnable
  if (ppm > 5000) ppm = 5000;
  if (ppm < 300) ppm = 400;
  
  return ppm;
}

// ═══════════════════════════════════════════════════════════════════════════
// FONCTION: Lire les capteurs
// ═══════════════════════════════════════════════════════════════════════════

void readAllSensors() {
  Serial.println("══════════════════════════════════════");
  Serial.println("📊 LECTURE DES CAPTEURS");
  Serial.println("══════════════════════════════════════");
  
  // 1. RS485 - CAPTEUR SOL
  uint8_t result = node.readHoldingRegisters(0x0000, 3);
  
  if (result == node.ku8MBSuccess) {
    soilHum  = node.getResponseBuffer(0) / 10.0;
    soilTemp = node.getResponseBuffer(1) / 10.0;
    ec       = node.getResponseBuffer(2);
    
    Serial.print("🌱 Sol Humidité: ");
    Serial.print(soilHum);
    Serial.println(" %");
    Serial.print("🌡️ Sol Temp: ");
    Serial.print(soilTemp);
    Serial.println(" °C");
    Serial.print("⚡ Sol EC: ");
    Serial.println(ec);
    
  } else {
    Serial.print("⚠️ RS485 Erreur: 0x");
    Serial.println(result, HEX);
    soilHum = -1;
    soilTemp = -1;
    ec = -1;
  }
  
  // 2. DHT22 - CAPTEUR AIR
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  
  if (isnan(t) || isnan(h)) {
    Serial.println("❌ DHT22 Erreur");
    airTemp = -1;
    airHum = -1;
  } else {
    airTemp = t;
    airHum = h;
    
    Serial.print("🌡️ Air Temp: ");
    Serial.print(airTemp);
    Serial.println(" °C");
    Serial.print("💧 Air Humidité: ");
    Serial.print(airHum);
    Serial.println(" %");
  }
  
  // 3. MQ135 - QUALITÉ AIR
  int raw = analogRead(MQ135PIN);
  airPPM = mq135ToPPM(raw);
  
  Serial.print("🌫️ Air PPM: ");
  Serial.print(airPPM);
  Serial.println(" ppm");
  
  // 4. BH1750 - LUMIÈRE
  lux = lightMeter.readLightLevel();
  
  Serial.print("🌞 Lumière: ");
  Serial.print(lux);
  Serial.println(" lux");
  
  Serial.println("══════════════════════════════════════\n");
}

// ═══════════════════════════════════════════════════════════════════════════
// FONCTION: Publier les données JSON (NOUVEAU FORMAT)
// ═══════════════════════════════════════════════════════════════════════════

void publishSensorData() {
  if (!client.connected()) {
    return;
  }
  
  // Créer JSON
  StaticJsonDocument<512> doc;
  
  doc["device"]["id"] = clientID;
  doc["device"]["location"] = "zone_1";
  
  doc["soil"]["humidity"] = soilHum;
  doc["soil"]["temperature"] = soilTemp;
  doc["soil"]["ec"] = ec;
  
  doc["air"]["temperature"] = airTemp;
  doc["air"]["humidity"] = airHum;
  doc["air"]["ppm"] = airPPM;
  
  doc["light"]["lux"] = lux;
  
  // Timestamp
  time_t now = time(nullptr);
  char timestamp[30];
  strftime(timestamp, sizeof(timestamp), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));
  doc["timestamp"] = timestamp;
  
  // Publier sur smartfarm/{clientID}/sensors
  char buffer[512];
  serializeJson(doc, buffer);
  
  String topic = baseTopic + "/sensors";
  client.publish(topic.c_str(), buffer);
  
  Serial.println("✅ Données publiées via MQTT");
  Serial.print("   Topic: ");
  Serial.println(topic);
  Serial.print("   Payload: ");
  Serial.println(buffer);
}

// ═══════════════════════════════════════════════════════════════════════════
// CALLBACK MQTT
// ═══════════════════════════════════════════════════════════════════════════

void callback(char* topic, byte* payload, unsigned int length) {
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  
  Serial.print("📨 Message reçu: [");
  Serial.print(topic);
  Serial.print("]: ");
  Serial.println(message);
  
  // Traiter les commandes
  String topicCommand = baseTopic + "/command";
  if (String(topic) == topicCommand) {
    if (message == "RESET") {
      Serial.println("🔄 RESET du système");
      ESP.restart();
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// FONCTION: Reconnecter MQTT
// ═══════════════════════════════════════════════════════════════════════════

void reconnectMQTT() {
  if (millis() - lastMQTTReconnect < MQTT_RECONNECT_INTERVAL) {
    return;
  }
  
  lastMQTTReconnect = millis();
  
  if (!client.connected()) {
    Serial.print("🔗 Tentative MQTT... ");
    
    if (client.connect(clientID.c_str())) {
      Serial.println("✅ MQTT Connecté!");
      
      // S'abonner aux commandes
      String topicCommand = baseTopic + "/command";
      client.subscribe(topicCommand.c_str());
      
      // Publier le statut
      String topicStatus = baseTopic + "/status";
      client.publish(topicStatus.c_str(), "ONLINE");
      
    } else {
      Serial.print("❌ Erreur: ");
      Serial.println(client.state());
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SETUP
// ═══════════════════════════════════════════════════════════════════════════

void setup() {
  Serial.begin(115200);
  delay(2000);
  
  Serial.println("\n\n╔════════════════════════════════════════╗");
  Serial.println("║  🌿 SYSTÈME SERRE - VERSION FINALE     ║");
  Serial.println("║  WiFi + MQTT + JSON Format             ║");
  Serial.println("╚════════════════════════════════════════╝\n");
  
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
  
  Serial.println("✅ RS485 prêt\n");
  
  // 2. DHT22
  Serial.println("Initialisation DHT22...");
  dht.begin();
  Serial.println("✅ DHT22 prêt\n");
  
  // 3. BH1750
  Serial.println("Initialisation BH1750...");
  Wire.begin(21, 22);
  
  if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
    Serial.println("✅ BH1750 prêt\n");
  } else {
    Serial.println("❌ BH1750 Erreur!\n");
  }
  
  // 4. MQ135
  Serial.println("Initialisation MQ135...");
  pinMode(MQ135PIN, INPUT);
  Serial.println("✅ MQ135 prêt");
  Serial.println("⏳ Chauffe MQ135 (5 secondes)...");
  delay(5000);
  Serial.println("✅ MQ135 prêt\n");
  
  // 5. WiFi
  Serial.println("Connexion WiFi...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(1000);
  WiFi.begin(ssid, password);
  
  int wifi_attempts = 0;
  while (WiFi.status() != WL_CONNECTED && wifi_attempts < 20) {
    delay(500);
    Serial.print(".");
    wifi_attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi Connecté!");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n❌ WiFi Échoué!");
  }
  Serial.println();
  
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
  
  Serial.println("\n⏰ NTP synchronisé!");
  Serial.println();
  
  // 7. MQTT
  clientID = "ESP32-GREENHOUSE-" + String(random(10000, 99999));
  baseTopic = "smartfarm/" + clientID;
  
  Serial.print("Device ID: ");
  Serial.println(clientID);
  Serial.print("Base Topic: ");
  Serial.println(baseTopic);
  Serial.println();
  
  Serial.println("Connexion MQTT...");
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
  
  for (int i = 0; i < 5; i++) {
    if (client.connect(clientID.c_str())) {
      Serial.println("✅ MQTT Connecté!");
      
      String topicCommand = baseTopic + "/command";
      client.subscribe(topicCommand.c_str());
      
      String topicStatus = baseTopic + "/status";
      client.publish(topicStatus.c_str(), "STARTUP");
      break;
    } else {
      Serial.print(".");
      delay(2000);
    }
  }
  
  Serial.println("\n╔════════════════════════════════════════╗");
  Serial.println("║  ✅ SYSTÈME PRÊT!                      ║");
  Serial.println("╚════════════════════════════════════════╝\n");
}

// ═══════════════════════════════════════════════════════════════════════════
// LOOP
// ═══════════════════════════════════════════════════════════════════════════

void loop() {
  
  // Maintenir connexions
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("⚠️ WiFi perdu!");
    WiFi.reconnect();
  }
  
  if (!client.connected()) {
    reconnectMQTT();
  } else {
    client.loop();
  }
  
  // Lire capteurs
  if (millis() - lastSensorRead > SENSOR_READ_INTERVAL) {
    lastSensorRead = millis();
    readAllSensors();
  }
  
  // Publier données
  if (millis() - lastMQTTPublish > MQTT_PUBLISH_INTERVAL) {
    lastMQTTPublish = millis();
    publishSensorData();
  }
  
  delay(100);
}
