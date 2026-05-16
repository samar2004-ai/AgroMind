/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\constants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

// 
//  ZONES DE LA FERME
// 
export const ZONES_INIT = [
  {
    id:      "NODE_01",
    label:   "Zone A",
    desc:    "Serre Principale",
    status:  "normal",
    color:   "#22c55e",
    icon:    "",
    coords: [
      [35.8265, 10.6355],
      [35.8275, 10.6375],
      [35.8260, 10.6390],
      [35.8248, 10.6375],
      [35.8252, 10.6358],
    ],
    capteurs: { temperature: 24.5, humidity: 68, airQuality: 320, lux: 15000 },
  },
  {
    id:      "NODE_02",
    label:   "Zone B",
    desc:    "Champ Nord",
    status:  "warning",
    color:   "#f97316",
    icon:    "",
    coords: [
      [35.8275, 10.6375],
      [35.8285, 10.6395],
      [35.8270, 10.6410],
      [35.8260, 10.6395],
      [35.8260, 10.6390],
    ],
    capteurs: { temperature: 31.2, humidity: 28, airQuality: 510, lux: 42000 },
  },
  {
    id:      "NODE_03",
    label:   "Zone C",
    desc:    "levage",
    status:  "danger",
    color:   "#ef4444",
    icon:    "",
    coords: [
      [35.8248, 10.6375],
      [35.8260, 10.6390],
      [35.8260, 10.6395],
      [35.8248, 10.6408],
      [35.8235, 10.6390],
      [35.8238, 10.6372],
    ],
    capteurs: { temperature: 38.1, humidity: 85, airQuality: 820, lux: 5000 },
  },
];

// 
//  STATUTS
// 
export const STATUS_LABEL = {
  normal:  "Normal",
  warning: "Attention",
  danger:  "Critique",
};

export const STATUS_ICON = {
  normal:  "",
  warning: "",
  danger:  "",
};

export const STATUS_COLOR = {
  normal:  "#22c55e",
  warning: "#f97316",
  danger:  "#ef4444",
};

export const STATUS_BG = {
  normal:  "#22c55e18",
  warning: "#f9731618",
  danger:  "#ef444418",
};

// 
//  SEUILS CAPTEURS
// 
export const THRESHOLDS = {
  temperature: { low: 10, high: 36, critical: 40 },
  humidity:    { low: 30, high: 85, critical: 95 },
  humiditeSol:    { low: 30, high: 80, critical: 15 },
  airQuality:     { warning: 500, danger: 700 },
  luminosite:     { low: 3000, high: 25000 },
  soilTemperature:{ low: 10, high: 30, critical: 40 },
  soilEC:         { low: 0.8, high: 1.8, critical: 2.5 },
};

// 
//  TOOLTIPS D'AIDE CAPTEURS
// 
export const CAPTEUR_HELP = {
  temperature: "Temprature ambiante (DHT22). Optimal : 1036C. Au-del de 40C  danger culture.",
  humiditeAir: "Humidit relative de l'air (DHT22). Idal : 3085%. Trop lev  risque moisissures.",
  humiditeSol:     "Humidit du sol (capteur rsistif). En dessous de 30%  irrigation requise.",
  soilTemperature: "Temprature du sol (capteur de sol). Idal : 1030C.",
  soilEC:          "Conductivit lectrique du sol (EC). 0.81.8 mS/cm recommand.",
  luminosite:      "Luminosit en klux (BH1750). Photosynthse optimale : 325 klux.",
  qualiteAir:      "Qualit de l'air via MQ135 (CO/NH en ppm). Au-dessus de 700  ventilation requise.",
};

// 
//  MQTT CONFIG
// 
export const MQTT_CONFIG = {
  broker:   "192.168.1.41",
  port:     1883,
  topic:    "smartfarm/sensors",
  interval: 3000,
};

// 
//  CARTE
// 
export const MAP_CONFIG = {
  center: [35.8260, 10.6385],
  zoom:   16,
};

// 
//  ALERTES INITIALES
// 
export const INITIAL_ALERTS = [
  { id: 1, type: "danger",  msg: "Zone C  Temprature critique 38.1C",      time: "09:12" },
  { id: 2, type: "warning", msg: "Zone B  Humidit sol faible (28%)",         time: "09:05" },
  { id: 3, type: "warning", msg: "Zone C  Qualit air dgrade (820 ppm)",    time: "08:58" },
  { id: 4, type: "info",    msg: "Zone B  Irrigation automatique dclenche", time: "08:45" },
  { id: 5, type: "success", msg: "Tous les nuds connects",                   time: "08:30" },
];



