/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\utils\signupConstants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const LOCATIONS = ['Tunis', 'Nabeul', 'Sfax', 'Sousse', 'Kairouan', 'Beja', 'Gabes'];
export const SOIL_TYPES = ['Sableux', 'Limoneux', 'Argileux', 'Sablo-limoneux', 'Calcaire'];
export const CROPS_LIST = ['Tomate', 'Pomme de terre', 'Poivron', 'Olivier', 'Laitue', 'Piment'];

export const SOIL_CROPS = {
  Sableux: ['Pomme de terre', 'Laitue'],
  Limoneux: ['Tomate', 'Pomme de terre', 'Poivron', 'Laitue', 'Piment'],
  Argileux: ['Tomate', 'Poivron', 'Piment'],
  'Sablo-limoneux': ['Tomate', 'Pomme de terre', 'Poivron', 'Laitue', 'Piment'],
  Calcaire: ['Olivier'],
};

export const CROP_THRESHOLDS = {
  Tomate: { tempAirDay: '18-27', tempAirNight: '16-20', humAir: '60-85', humSol: '60-80', tempSol: '18-25', lux: '20000-40000', ecSol: '1.5-2.5', co2: '400-1000' },
  'Pomme de terre': { tempAirDay: '15-25', tempAirNight: '10-18', humAir: '80-85', humSol: '60-80', tempSol: '8-20', lux: '10000-20000', ecSol: '0.5-1.5', co2: '300-800' },
  Olivier: { tempAirDay: '15-30', tempAirNight: '5-15', humAir: '50-70', humSol: '20-50', tempSol: '15-25', lux: '15000-30000', ecSol: '1.0-3.0', co2: '300-600' },
  Poivron: { tempAirDay: '20-30', tempAirNight: '15-20', humAir: '60-80', humSol: '60-75', tempSol: '18-25', lux: '20000-35000', ecSol: '1.5-2.5', co2: '400-1000' },
  Laitue: { tempAirDay: '10-20', tempAirNight: '7-15', humAir: '60-80', humSol: '65-80', tempSol: '10-18', lux: '5000-15000', ecSol: '0.8-1.6', co2: '350-800' },
  Piment: { tempAirDay: '22-32', tempAirNight: '18-22', humAir: '65-80', humSol: '60-75', tempSol: '20-28', lux: '20000-40000', ecSol: '1.5-2.5', co2: '400-1000' },
};


