/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\config\api.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

// JURY-FUNC: Transforme/formate les donnees pour: normalize.
const normalize = (url) => String(url || '').replace(/\/+$/, '');

export const API_URL = normalize(process.env.REACT_APP_API_URL || 'http://localhost:8000');


