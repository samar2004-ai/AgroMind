// ══════════════════════════════════════════════════
//  ZONES DE LA FERME
// ══════════════════════════════════════════════════
export const ZONES_INIT = [
  {
    id:      "NODE_01",
    label:   "Zone A",
    desc:    "Serre Principale",
    status:  "normal",
    color:   "#22c55e",
    icon:    "🌿",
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
    icon:    "🌾",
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
    desc:    "Élevage",
    status:  "danger",
    color:   "#ef4444",
    icon:    "🐄",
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

// ══════════════════════════════════════════════════
//  STATUTS
// ══════════════════════════════════════════════════
export const STATUS_LABEL = {
  normal:  "Normal",
  warning: "Attention",
  danger:  "Critique",
};

export const STATUS_ICON = {
  normal:  "✅",
  warning: "⚠️",
  danger:  "🚨",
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

// ══════════════════════════════════════════════════
//  SEUILS CAPTEURS
// ══════════════════════════════════════════════════
export const THRESHOLDS = {
  temperature: { low: 10, high: 36, critical: 40 },
  humidity:    { low: 30, high: 85, critical: 95 },
  humiditeSol:    { low: 30, high: 80, critical: 15 },
  airQuality:     { warning: 500, danger: 700 },
  luminosite:     { low: 3000, high: 25000 },
  soilTemperature:{ low: 10, high: 30, critical: 40 },
  soilEC:         { low: 0.8, high: 1.8, critical: 2.5 },
};

// ══════════════════════════════════════════════════
//  TOOLTIPS D'AIDE CAPTEURS
// ══════════════════════════════════════════════════
export const CAPTEUR_HELP = {
  temperature: "Température ambiante (DHT22). Optimal : 10–36°C. Au-delà de 40°C → danger culture.",
  humiditeAir: "Humidité relative de l'air (DHT22). Idéal : 30–85%. Trop élevé → risque moisissures.",
  humiditeSol:     "Humidité du sol (capteur résistif). En dessous de 30% → irrigation requise.",
  soilTemperature: "Température du sol (capteur de sol). Idéal : 10–30°C.",
  soilEC:          "Conductivité électrique du sol (EC). 0.8–1.8 mS/cm recommandé.",
  luminosite:      "Luminosité en klux (BH1750). Photosynthèse optimale : 3–25 klux.",
  qualiteAir:      "Qualité de l'air via MQ135 (CO₂/NH₃ en ppm). Au-dessus de 700 → ventilation requise.",
};

// ══════════════════════════════════════════════════
//  MQTT CONFIG
// ══════════════════════════════════════════════════
export const MQTT_CONFIG = {
  broker:   "192.168.1.41",
  port:     1883,
  topic:    "smartfarm/sensors",
  interval: 3000,
};

// ══════════════════════════════════════════════════
//  CARTE
// ══════════════════════════════════════════════════
export const MAP_CONFIG = {
  center: [35.8260, 10.6385],
  zoom:   16,
};

// ══════════════════════════════════════════════════
//  ALERTES INITIALES
// ══════════════════════════════════════════════════
export const INITIAL_ALERTS = [
  { id: 1, type: "danger",  msg: "Zone C — Température critique 38.1°C",      time: "09:12" },
  { id: 2, type: "warning", msg: "Zone B — Humidité sol faible (28%)",         time: "09:05" },
  { id: 3, type: "warning", msg: "Zone C — Qualité air dégradée (820 ppm)",    time: "08:58" },
  { id: 4, type: "info",    msg: "Zone B — Irrigation automatique déclenchée", time: "08:45" },
  { id: 5, type: "success", msg: "Tous les nœuds connectés",                   time: "08:30" },
];
