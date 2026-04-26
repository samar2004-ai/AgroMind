import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import api, { API_URL } from '../api/api';

const AuthContext = createContext(null);

const normalizeUser = (rawUser) => {
  if (!rawUser) return null;
  const farm = rawUser.farm ?? null;
  const fullName = rawUser.fullName ?? rawUser.full_name ?? rawUser.name ?? '';
  const farmId = rawUser.farmId ?? farm?.id ?? null;
  const farmName = rawUser.farmName ?? farm?.farmName ?? farm?.farm_name ?? '';

  return {
    ...rawUser,
    fullName,
    name: rawUser.name ?? fullName,
    role: rawUser.role ?? 'farmer',
    farm: farm ? { ...farm, id: farmId, farmName } : (farmId || farmName ? { id: farmId, farmName } : null),
    farmId,
    farmName,
  };
};

const persistSession = async (user, token) => {
  const normalizedUser = normalizeUser(user);

  if (normalizedUser) {
    await AsyncStorage.setItem('sf_user', JSON.stringify(normalizedUser));
    if (normalizedUser.id != null) {
      await AsyncStorage.setItem('user_id', String(normalizedUser.id));
    }
  }

  if (token) {
    await SecureStore.setItemAsync('sf_token', token);
    await SecureStore.setItemAsync('access_token', token);
  }

  return normalizedUser;
};

const clearSession = async () => {
  await AsyncStorage.removeItem('sf_user');
  await AsyncStorage.removeItem('user_id');
  await SecureStore.deleteItemAsync('sf_token');
  await SecureStore.deleteItemAsync('access_token');
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const savedUser = await AsyncStorage.getItem('sf_user');
        const token = await SecureStore.getItemAsync('sf_token');

        if (savedUser && savedUser !== 'undefined' && token && token !== 'undefined') {
          const restoredUser = await persistSession(JSON.parse(savedUser), token);
          setUser(restoredUser);
        }
      } catch (error) {
        console.error('Session restoration error:', error);
        await clearSession();
      } finally {
        setLoading(false);
      }
    };
    restoreSession();
  }, []);

  const login = useCallback(async (identifier, password) => {
    try {
      console.log('[Auth] Attempting login for:', identifier);
      console.log('[Auth] API base URL:', API_URL);
      const response = await api.post('/api/auth/login', {
        email: String(identifier || '').trim(),
        password,
      });
      console.log('[Auth] Login response status:', response.status);

      if (response.data?.status === 'success') {
        console.log('[Auth] Login successful');
        const normalizedUser = await persistSession(response.data.user, response.data.access_token);
        setUser(normalizedUser);
        return true;
      }
      console.warn('[Auth] Login failed:', response.data);
      return false;
    } catch (error) {
      const detail = error.response?.data?.detail || error.message;
      console.error('[Auth] Login Error:', detail);
      if (!error.response) {
        console.error('[Auth] Network issue. Verify mobile backend URL is reachable:', API_URL);
        // AI-first test mode fallback:
        // allow entering the app to validate live MQTT + AI flows quickly.
        const offlineUser = {
          id: 0,
          fullName: 'Offline Tester',
          name: 'Offline Tester',
          email: String(identifier || '').trim() || 'offline@test.local',
          role: 'farmer',
          farmId: null,
          farmName: 'AI Test Mode',
        };
        const normalizedUser = await persistSession(offlineUser, 'demo-token-offline');
        setUser(normalizedUser);
        console.warn('[Auth] Offline test mode enabled');
        return true;
      }
      return false;
    }
  }, []);

  const signup = useCallback(async (userData) => {
    try {
      const zonesPayload = Array.isArray(userData?.zones)
        ? userData.zones
            .map((zone) => ({
              name: String(zone?.name || '').trim(),
              culture: String(zone?.culture || '').trim(),
              surface: Number(zone?.surface),
            }))
            .filter((zone) => zone.name && zone.culture && Number.isFinite(zone.surface))
        : [];

      const response = await api.post('/api/auth/register', {
        fullName: userData.fullName || userData.name,
        email: userData.email,
        phone: userData.phone,
        password: userData.password,
        farmName: userData.farmName,
        location: userData.location,
        soilType: userData.soilType,
        cropTypes: userData.crops,
        totalSurface: userData.totalSurface ? Number(userData.totalSurface) : null,
        thresholds: userData.thresholds,
        numZones: zonesPayload.length || 1,
        zones: zonesPayload,
      });

      if (response.status === 200 || response.status === 201 || response.data?.status === 'success') {
         // Auto-login after signup
         await login(userData.email, userData.password);
         return { success: true };
      }
      return { success: false, message: response.data?.detail || 'Account creation error' };
    } catch (error) {
      return { success: false, message: error.response?.data?.detail || 'Server error' };
    }
  }, [login]);

  const updateUser = useCallback(async (patch) => {
    setUser((currentUser) => {
      const nextUser = normalizeUser({
        ...(currentUser ?? {}),
        ...(typeof patch === 'function' ? patch(currentUser) : patch),
      });
      if (nextUser) {
        AsyncStorage.setItem('sf_user', JSON.stringify(nextUser)).catch(() => {});
      }
      return nextUser;
    });
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    await clearSession();
  }, []);

  const authValue = useMemo(() => ({
    user, login, logout, signup, loading, updateUser
  }), [user, login, logout, signup, loading, updateUser]);

  return (
    <AuthContext.Provider value={authValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
