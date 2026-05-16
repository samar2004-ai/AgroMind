#include <WiFi.h>
#include <PubSubClient.h>
#include <ModbusMaster.h>
#include <Wire.h>
#include <BH1750.h>
#include "DHT.h"
#include <ArduinoJson.h>
#include <ctime>
#include <time.h>

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CONFIGURATION WiFi + MQTT
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

const char* ssid = "TOPNET_80D0";
const char* password = "7r97fju3ik";
const char* mqtt_server = "192.168.1.11";
const int mqtt_port = 1883;

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CONFIGURATION RS485 (Modbus)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

#define DE_PIN 18
#define RE_PIN 19
#define RX_PIN 16
#define TX_PIN 17

ModbusMaster node;

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CONFIGURATION CAPTEURS LOCAUX
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

#define DHTPIN    14
#define DHTTYPE   DHT22
DHT dht(DHTPIN, DHTTYPE);

#define MQ135PIN  34
BH1750 lightMeter;

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CLIENTS WiFi + MQTT
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

WiFiClient espClient;
PubSubClient client(espClient);

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// VARIABLES GLOBALES
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

const char* DEVICE_ID = "ESP32-GreenHouse-01";
String clientID = DEVICE_ID;  // Device ID unique (stable)
String baseTopic = "smartfarm/" + String(DEVICE_ID);  // smartfarm/{clientID}

// DonnÃ©es des capteurs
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

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// FONCTIONS RS485
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void preTransmission() {
  digitalWrite(DE_PIN, HIGH);
  digitalWrite(RE_PIN, HIGH);
}

void postTransmission() {
  digitalWrite(DE_PIN, LOW);
  digitalWrite(RE_PIN, LOW);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// FONCTION: Convertir MQ135 en PPM
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

float mq135ToPPM(int raw) {
  float voltage = raw * (3.3f / 4095.0f);
  if (voltage <= 0) return 400;  // Valeur par dÃ©faut
  
  float ppm = 116.6f * pow((voltage / 3.3f), -2.77f);
  
  // Limiter les valeurs Ã  une plage raisonnable
  if (ppm > 5000) ppm = 5000;
  if (ppm < 300) ppm = 400;
  
  return ppm;
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// FONCTION: Lire les capteurs
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void readAllSensors() {
  Serial.println("â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•");
  Serial.println("ðŸ“Š LECTURE DES CAPTEURS");
  Serial.println("â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•");
  
  // 1. RS485 - CAPTEUR SOL
  uint8_t result = node.readHoldingRegisters(0x0000, 3);
  
  if (result == node.ku8MBSuccess) {
    soilHum  = node.getResponseBuffer(0) / 10.0;
    soilTemp = node.getResponseBuffer(1) / 10.0;
    ec       = node.getResponseBuffer(2);
    
    Serial.print("ðŸŒ± Sol HumiditÃ©: ");
    Serial.print(soilHum);
    Serial.println(" %");
    Serial.print("ðŸŒ¡ï¸ Sol Temp: ");
    Serial.print(soilTemp);
    Serial.println(" Â°C");
    Serial.print("âš¡ Sol EC: ");
    Serial.println(ec);
    
  } else {
    Serial.print("âš ï¸ RS485 Erreur: 0x");
    Serial.println(result, HEX);
    soilHum = -1;
    soilTemp = -1;
    ec = -1;
  }
  
  // 2. DHT22 - CAPTEUR AIR
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  
  if (isnan(t) || isnan(h)) {
    Serial.println("âŒ DHT22 Erreur");
    airTemp = -1;
    airHum = -1;
  } else {
    airTemp = t;
    airHum = h;
    
    Serial.print("ðŸŒ¡ï¸ Air Temp: ");
    Serial.print(airTemp);
    Serial.println(" Â°C");
    Serial.print("ðŸ’§ Air HumiditÃ©: ");
    Serial.print(airHum);
    Serial.println(" %");
  }
  
  // 3. MQ135 - QUALITÃ‰ AIR
  int raw = analogRead(MQ135PIN);
  airPPM = mq135ToPPM(raw);
  
  Serial.print("ðŸŒ«ï¸ Air PPM: ");
  Serial.print(airPPM);
  Serial.println(" ppm");
  
  // 4. BH1750 - LUMIÃˆRE
  lux = lightMeter.readLightLevel();
  
  Serial.print("ðŸŒž LumiÃ¨re: ");
  Serial.print(lux);
  Serial.println(" lux");
  
  Serial.println("â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n");
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// FONCTION: Publier les donnÃ©es JSON (NOUVEAU FORMAT)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void publishSensorData() {
  if (!client.connected()) {
    return;
  }
  
  // CrÃ©er JSON
  StaticJsonDocument<512> doc;
  
  doc["device"]["id"] = clientID;
  doc["device"]["location"] = "zone_1";
  
  doc["soil"]["humidity"] = soilHum;
  doc["soil"]["temperature"] = soilTemp;
  doc["soil"]["ec"] = ec;
  
  doc["air"]["temperature"] = airTemp;
  doc["air"]["humidity"] = airHum;
  doc["air"]["co2_ppm"] = airPPM;
  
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
  bool ok = client.publish(topic.c_str(), buffer);
  
  Serial.println(ok ? "✅ Données publiées via MQTT" : "❌ Publish MQTT FAILED");
  Serial.print("   Topic: ");
  Serial.println(topic);
  Serial.print("   Payload: ");
  Serial.println(buffer);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CALLBACK MQTT
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void callback(char* topic, byte* payload, unsigned int length) {
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  
  Serial.print("ðŸ“¨ Message reÃ§u: [");
  Serial.print(topic);
  Serial.print("]: ");
  Serial.println(message);
  
  // Traiter les commandes
  String topicCommand = baseTopic + "/command";
  if (String(topic) == topicCommand) {
    if (message == "RESET") {
      Serial.println("ðŸ”„ RESET du systÃ¨me");
      ESP.restart();
    }
  }
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// FONCTION: Reconnecter MQTT
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void reconnectMQTT() {
  if (millis() - lastMQTTReconnect < MQTT_RECONNECT_INTERVAL) {
    return;
  }
  
  lastMQTTReconnect = millis();
  
  if (!client.connected()) {
    Serial.print("ðŸ”— Tentative MQTT... ");
    
    if (client.connect(clientID.c_str())) {
      Serial.println("âœ… MQTT ConnectÃ©!");
      
      // S'abonner aux commandes
      String topicCommand = baseTopic + "/command";
      client.subscribe(topicCommand.c_str());
      
      // Publier le statut
      String topicStatus = baseTopic + "/status";
      client.publish(topicStatus.c_str(), "ONLINE");
      
    } else {
      Serial.print("âŒ Erreur: ");
      Serial.println(client.state());
    }
  }
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// SETUP
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void setup() {
  Serial.begin(115200);
  delay(2000);
  
  Serial.println("\n\nâ•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—");
  Serial.println("â•‘  ðŸŒ¿ SYSTÃˆME SERRE - VERSION FINALE     â•‘");
  Serial.println("â•‘  WiFi + MQTT + JSON Format             â•‘");
  Serial.println("â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n");
  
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
  
  Serial.println("âœ… RS485 prÃªt\n");
  
  // 2. DHT22
  Serial.println("Initialisation DHT22...");
  dht.begin();
  Serial.println("âœ… DHT22 prÃªt\n");
  
  // 3. BH1750
  Serial.println("Initialisation BH1750...");
  Wire.begin(21, 22);
  
  if (lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE)) {
    Serial.println("âœ… BH1750 prÃªt\n");
  } else {
    Serial.println("âŒ BH1750 Erreur!\n");
  }
  
  // 4. MQ135
  Serial.println("Initialisation MQ135...");
  pinMode(MQ135PIN, INPUT);
  Serial.println("âœ… MQ135 prÃªt");
  Serial.println("â³ Chauffe MQ135 (5 secondes)...");
  delay(5000);
  Serial.println("âœ… MQ135 prÃªt\n");
  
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
    Serial.println("\nâœ… WiFi ConnectÃ©!");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nâŒ WiFi Ã‰chouÃ©!");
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
  
  Serial.println("\nâ° NTP synchronisÃ©!");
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
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
  client.setKeepAlive(60);
  client.setSocketTimeout(10);
  client.setBufferSize(512);
  
  for (int i = 0; i < 5; i++) {
    if (client.connect(clientID.c_str())) {
      Serial.println("âœ… MQTT ConnectÃ©!");
      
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
  
  Serial.println("\nâ•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—");
  Serial.println("â•‘  âœ… SYSTÃˆME PRÃŠT!                      â•‘");
  Serial.println("â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•\n");
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// LOOP
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

void loop() {
  
  // Maintenir connexions
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("âš ï¸ WiFi perdu!");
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
  
  // Publier donnÃ©es
  if (millis() - lastMQTTPublish > MQTT_PUBLISH_INTERVAL) {
    lastMQTTPublish = millis();
    publishSensorData();
  }
  
  delay(100);
}


