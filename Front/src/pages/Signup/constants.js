/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\constants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const LOCATIONS = ['Tunis', 'Nabeul', 'Sfax', 'Sousse', 'Kairouan', 'Beja', 'Gabes'];
export const SOIL_TYPES = ['Sableux', 'Limoneux', 'Argileux', 'Sablo-limoneux', 'Calcaire'];
export const CROPS_LIST = ['Tomate', 'Pomme de terre', 'Poivron', 'Olivier', 'Laitue', 'Piment', 'Vigne', 'Pommier'];

export const CROP_THRESHOLDS = {
  Tomate: { tempAirDay: '18-27', tempAirNight: '16-20', humAir: '60-85', humSol: '60-80', tempSol: '18-25', lux: '20000-40000', ecSol: '1.5-2.5', co2: '400-1000' },
  'Pomme de terre': { tempAirDay: '15-25', tempAirNight: '10-18', humAir: '80-85', humSol: '60-80', tempSol: '8-20', lux: '10000-20000', ecSol: '0.5-1.5', co2: '300-800' },
  Olivier: { tempAirDay: '15-30', tempAirNight: '5-15', humAir: '50-70', humSol: '20-50', tempSol: '15-25', lux: '15000-30000', ecSol: '1.0-3.0', co2: '300-600' },
  Poivron: { tempAirDay: '20-30', tempAirNight: '15-20', humAir: '60-80', humSol: '60-75', tempSol: '18-25', lux: '20000-35000', ecSol: '1.5-2.5', co2: '400-1000' },
  Laitue: { tempAirDay: '10-20', tempAirNight: '7-15', humAir: '60-80', humSol: '65-80', tempSol: '10-18', lux: '5000-15000', ecSol: '0.8-1.6', co2: '350-800' },
  Piment: { tempAirDay: '22-32', tempAirNight: '18-22', humAir: '65-80', humSol: '60-75', tempSol: '20-28', lux: '20000-40000', ecSol: '1.5-2.5', co2: '400-1000' },
  Vigne: { tempAirDay: '15-32', tempAirNight: '10-20', humAir: '40-70', humSol: '35-65', tempSol: '12-25', lux: '30000-90000', ecSol: '0.8-2.5', co2: '300-700' },
  Pommier: { tempAirDay: '12-28', tempAirNight: '6-18', humAir: '45-75', humSol: '45-70', tempSol: '10-24', lux: '25000-80000', ecSol: '0.5-2.0', co2: '300-700' },
};

export const THRESHOLD_LABELS = [
  { key: 'tempAirDay', label: 'Temp air jour (C)', placeholder: 'ex: 18-27' },
  { key: 'tempAirNight', label: 'Temp air nuit (C)', placeholder: 'ex: 16-20' },
  { key: 'humAir', label: 'Humidite air (%)', placeholder: 'ex: 60-85' },
  { key: 'humSol', label: 'Humidite sol (%)', placeholder: 'ex: 60-80' },
  { key: 'tempSol', label: 'Temp sol (C)', placeholder: 'ex: 18-25' },
  { key: 'lux', label: 'Lumiere (lux)', placeholder: 'ex: 20000-40000' },
  { key: 'ecSol', label: 'EC sol (mS/cm)', placeholder: 'ex: 1.5-2.5' },
  { key: 'co2', label: 'CO2 (ppm)', placeholder: 'ex: 400-1000' },
];

export const BG_LOGOS = [
  { size: 500, top: '-100px', left: '-100px', rotate: -20 },
  { size: 380, top: '-50px', right: '-80px', rotate: 30 },
  { size: 280, bottom: '70px', left: '-70px', rotate: -10 },
  { size: 400, bottom: '-70px', right: '-50px', rotate: 15 },
  { size: 220, top: '40%', left: '35%', rotate: 5 },
];

export const REQUIRED_FIELDS = ['fullName', 'email', 'phone', 'password', 'confirmPassword', 'farmName', 'soilType', 'crops'];
export const STEP1_FIELDS = ['fullName', 'email', 'phone', 'password', 'confirmPassword'];



