import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const normalize = (url) => String(url || '').replace(/\/+$/, '');
const TUNNEL_DOMAINS = ['.exp.direct', '.exp.host', '.expo.dev'];

const isTunnelHost = (host) =>
  !!host && TUNNEL_DOMAINS.some((domain) => String(host).toLowerCase().includes(domain));

const getExpoHost = () => {
  const hostUri = Constants.expoConfig?.hostUri || Constants.manifest?.debuggerHost;
  return hostUri ? String(hostUri).split(':')[0] : null;
};

const getBaseUrl = () => {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) {
    const url = normalize(fromEnv);
    console.log('[API] Backend URL from EXPO_PUBLIC_API_URL:', url);
    return url;
  }

  const fromExtra = Constants.expoConfig?.extra?.apiUrl;
  if (fromExtra) {
    const url = normalize(fromExtra);
    console.log('[API] Backend URL from app.json extra.apiUrl:', url);
    return url;
  }

  const host = getExpoHost();
  
  // High priority: Use detected Expo host if it's on the correct subnet
  if (host && host.startsWith('192.168.1.')) {
    return `http://${host}:8000`;
  }

  // Fallback to the specific IP detected from ipconfig
  const PC_IP = '192.168.1.11';
  
  if (host && !isTunnelHost(host)) {
    const url = `http://${host}:8000`;
    console.log('[API] Backend URL inferred from Expo host:', url);
    return url;
  }

  // Fallback logic
  const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : `http://${PC_IP}:8000`;
  console.log('[API] Backend URL fallback:', fallback);
  return fallback;
};

const API_URL = getBaseUrl();
let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
};

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  async (config) => {
    const token = await SecureStore.getItemAsync('access_token');
    if (token && token !== 'demo-token-offline') {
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
      requestUrl.includes('/api/auth/login') || requestUrl.includes('/api/auth/register');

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
