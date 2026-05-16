/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useSensorData.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useLiveData } from './useLiveData';

// JURY-FUNC: Orchestre la logique metier pour: use sensor data.
export default function useSensorData() {
  const { history, current, alerts } = useLiveData();
  return { history, current, alerts };
}


