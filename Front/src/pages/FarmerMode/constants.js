/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\FarmerMode\constants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const sensorCards = (current) => [
  {
    icon: '',
    label: 'Temperature',
    val: `${current.temp_air?.toFixed(1) ?? '0.0'}C`,
    ok: (current.temp_air ?? 0) <= 38 && (current.temp_air ?? 0) >= 10,
    field: 'temp_air',
    lo: 10,
    hi: 38,
  },
  {
    icon: '',
    label: 'Humidite sol',
    val: `${current.hum_sol?.toFixed(1) ?? '0.0'}%`,
    ok: (current.hum_sol ?? 0) >= 30 && (current.hum_sol ?? 0) <= 80,
    field: 'hum_sol',
    lo: 30,
    hi: 80,
  },
  {
    icon: '',
    label: 'Qualite air',
    val: `${current.air_quality_ppm ?? 0} ppm`,
    ok: (current.air_quality_ppm ?? 0) < 700,
    field: 'air_quality_ppm',
  },
  {
    icon: '',
    label: 'Luminosite',
    val: `${((current.light_lux ?? 0) / 1000).toFixed(1)} klux`,
    ok: true,
    field: 'light_lux',
  },
];



