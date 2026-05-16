/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\constants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const THRESHOLDS = {
  temperature: { low: 10, high: 36, critical: 40 },
  humidity:    { low: 30, high: 85, critical: 95 },
  humiditeSol:    { low: 30, high: 80, critical: 15 },
  airQuality:     { warning: 500, danger: 700 },
  luminosite:     { low: 3000, high: 25000 },
  soilTemperature:{ low: 10, high: 30, critical: 40 },
  soilEC:         { low: 0.8, high: 1.8, critical: 2.5 },
};

export const COLORS = {
  green: '#4ADE80',
  greenDim: 'rgba(74,222,128,0.10)',
  greenBorder: 'rgba(74,222,128,0.22)',
  gold: '#C9A84C',
  text: '#F3F6E9',
  textSub: '#B1C5A5',
  textMuted: '#7A9E7A',
  card: 'rgba(8,18,10,0.78)',
  cardBorder: 'rgba(74,222,128,0.08)',
  warn: '#FBBF24',
  warnDim: 'rgba(251,191,36,0.10)',
  warnBorder: 'rgba(251,191,36,0.22)',
  danger: '#F87171',
  dangerDim: 'rgba(248,113,113,0.10)',
  dangerBorder: 'rgba(248,113,113,0.22)',
  info: '#60A5FA',
};


