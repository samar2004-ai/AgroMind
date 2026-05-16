/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\sensorHelpers.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { THRESHOLDS } from "./constants";

export const sColor = (v, lo, hi) =>
  v < lo ? "#f97316" : v > hi ? "#ef4444" : "#22c55e";

export const airLabel = (v) =>
  v < 300 ? { label: "Excellent", color: "#22c55e" } :
  v < 500 ? { label: "Bon",       color: "#a3e635" } :
  v < 700 ? { label: "Moyen",     color: "#facc15" } :
            { label: "Mauvais",   color: "#f87171" };

export const computeZoneStatus = (capteurs) => {
  const { temperature: t, humidity: h, airQuality: a } = capteurs;
  if (t > THRESHOLDS.temperature.critical || a > THRESHOLDS.airQuality.danger || h > THRESHOLDS.humidity.critical) {
    return { status: "danger",  color: "#ef4444" };
  }
  if (t > THRESHOLDS.temperature.high || a > THRESHOLDS.airQuality.warning || h < THRESHOLDS.humidity.low) {
    return { status: "warning", color: "#f97316" };
  }
  return { status: "normal", color: "#22c55e" };
};

export const computeHealthScore = (current, zones) => {
  let score = 100;
  if (!current) return 80;

  if (current.temperature > 40 || current.temperature < 5) score -= 20;
  else if (current.temperature > 36)                        score -= 10;

  if (current.humiditeSol < 15)       score -= 20;
  else if (current.humiditeSol < 30)  score -= 10;

  if (current.qualiteAir > 700)       score -= 20;
  else if (current.qualiteAir > 500)  score -= 8;

  if (current.humiditeAir < 20 || current.humiditeAir > 95) score -= 10;

  zones.forEach((z) => {
    if (z.status === "danger")  score -= 10;
    else if (z.status === "warning") score -= 4;
  });

  return Math.max(0, Math.min(100, score));
};

export const nowTime = () =>
  new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const nowTimeShort = () =>
  new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });


