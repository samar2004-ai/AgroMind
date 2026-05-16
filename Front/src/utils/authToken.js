/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\authToken.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const decodeJwtPayload = (token) => {
  try {
    const part = token.split('.')[1];
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
};

export const isTokenUsableForApi = (token) => {
  if (!token) return false;
  if (token === 'demo-token-offline') return false;
  if (token.split('.').length !== 3) return false;

  const payload = decodeJwtPayload(token);
  if (!payload) return false;

  if (typeof payload.exp === 'number') {
    const nowInSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowInSec) return false;
  }

  return true;
};

export const getAuthToken = () => {
  const token = localStorage.getItem('sf_token') || localStorage.getItem('access_token');
  return isTokenUsableForApi(token) ? token : null;
};

export const getAuthHeaders = () => {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};



