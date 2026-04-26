import axios from 'axios';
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
  if (host && !isTunnelHost(host)) {
    const url = `http://${host}:8000`;
    console.log('[API] Backend URL inferred from Expo host:', url);
    return url;
  }

  if (host && isTunnelHost(host)) {
    console.warn(
      '[API] Expo tunnel host detected. Define EXPO_PUBLIC_API_URL with your LAN backend URL, e.g. http://192.168.1.50:8000'
    );
  }

  const fallback = 'http://127.0.0.1:8000';
  console.log('[API] Backend URL fallback:', fallback);
  return fallback;
};

const API_URL = getBaseUrl();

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

export default api;
export { API_URL };
