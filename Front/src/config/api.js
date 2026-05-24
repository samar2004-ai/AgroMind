/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\config\api.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

// JURY-FUNC: Transforme/formate les donnees pour: normalize.
const normalize = (url) => String(url || '').replace(/\/+$/, '');

const isBrowser = typeof window !== 'undefined';
const host = isBrowser ? window.location.hostname : '';
const isLocalHost = host === 'localhost' || host === '127.0.0.1';
const defaultApiUrl = isBrowser && !isLocalHost ? '' : 'http://localhost:8000';

export const API_URL = normalize(
  isBrowser && !isLocalHost
    ? ''
    : process.env.REACT_APP_API_URL || defaultApiUrl
);


