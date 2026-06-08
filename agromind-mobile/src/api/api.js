/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\api\api.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

// JURY-FUNC: Transforme/formate les donnees pour: normalize.
const normalize = (url) => String(url || '').replace(/\/+$/, '');
const PRODUCTION_API_URL = 'https://agromind-api-r5gh.onrender.com';
const TUNNEL_DOMAINS = ['.exp.direct', '.exp.host', '.expo.dev'];
const debugLog = (...args) => {
  if (__DEV__) console.log(...args);
};

// JURY-FUNC: Orchestre la logique metier pour: is tunnel host.
const isTunnelHost = (host) =>
  !!host && TUNNEL_DOMAINS.some((domain) => String(host).toLowerCase().includes(domain));

// JURY-FUNC: Recupere les donnees pour: get expo host.
const getExpoHost = () => {
  const hostUri = Constants.expoConfig?.hostUri || Constants.manifest?.debuggerHost;
  return hostUri ? String(hostUri).split(':')[0] : null;
};

// JURY-FUNC: Recupere les donnees pour: get base url.
const getBaseUrl = () => {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) {
    // JURY: Dans l'APK EAS, cette variable pointe vers Render.
    // Ainsi l'application mobile fonctionne meme si le PC est eteint.
    const url = normalize(fromEnv);
    debugLog('[API] Backend URL from EXPO_PUBLIC_API_URL:', url);
    return url;
  }

  const host = getExpoHost();

  // Priority: if Expo gives us a LAN host (non-tunnel), use it directly.
  if (host && !isTunnelHost(host)) {
    const url = `http://${host}:8000`;
    debugLog('[API] Backend URL inferred from Expo host:', url);
    return url;
  }

  // Then use app.json extra apiUrl as explicit fallback.
  const fromExtra = Constants.expoConfig?.extra?.apiUrl;
  if (fromExtra) {
    const url = normalize(fromExtra);
    debugLog('[API] Backend URL from app.json extra.apiUrl:', url);
    return url;
  }

  if (!__DEV__) {
    const url = normalize(PRODUCTION_API_URL);
    debugLog('[API] Backend URL production fallback:', url);
    return url;
  }

  // Final fallback logic
  const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';
  debugLog('[API] Backend URL fallback:', fallback);
  return fallback;
};

const API_URL = getBaseUrl();
let unauthorizedHandler = null;
const API_TIMEOUT_MS = 60000;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
};

const api = axios.create({
  baseURL: API_URL,
  timeout: API_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async (config) => {
    const token = await SecureStore.getItemAsync('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (config.headers?.Authorization) {
      delete config.headers.Authorization;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || '');
    const isAuthEndpoint =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/register') ||
      requestUrl.includes('/api/auth/signup-email-code') ||
      requestUrl.includes('/api/auth/verify-signup-email') ||
      requestUrl.includes('/api/auth/forgot-password') ||
      requestUrl.includes('/api/auth/reset-password');

    if (status === 401 && !isAuthEndpoint && unauthorizedHandler) {
      try {
        await unauthorizedHandler(error);
      } catch (logoutError) {
        console.warn('[API] Unauthorized handler error:', logoutError?.message || logoutError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
export { API_URL };

export const predictPlantDisease = async (imageAsset, zoneId = null) => {
  if (!imageAsset?.uri) {
    throw new Error('Image introuvable.');
  }

  const formData = new FormData();
  const fileName = imageAsset.fileName || imageAsset.name || `scan_${Date.now()}.jpg`;
  const ext = String(fileName).split('.').pop()?.toLowerCase();
  const mime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'gif'
      ? 'image/gif'
      : 'image/jpeg';

  formData.append('image', {
    uri: imageAsset.uri,
    name: fileName,
    type: mime,
  });
  formData.append('request_id', String(Date.now()));
  if (zoneId !== null && zoneId !== undefined && String(zoneId).trim() !== '') {
    formData.append('zone_id', String(zoneId));
  }

  try {
    const response = await api.post('/api/disease-scans/predict-image', formData, {
      timeout: 60000,
      headers: {
        'Content-Type': 'multipart/form-data',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    return response.data;
  } catch (error) {
    const detail = error?.response?.data?.message || error?.response?.data?.detail || error?.message;
    throw new Error(detail || 'Analyse IA indisponible.');
  }
};


