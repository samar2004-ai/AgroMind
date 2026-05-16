/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\context\AuthContext.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import api, { API_URL, setUnauthorizedHandler } from '../api/api';

const AuthContext = createContext(null);

// JURY-FUNC: Transforme/formate les donnees pour: normalize user.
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

// JURY-FUNC: Orchestre la logique metier pour: persist session.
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

// JURY-FUNC: Supprime ou nettoie les donnees pour: clear session.
const clearSession = async () => {
  await AsyncStorage.removeItem('sf_user');
  await AsyncStorage.removeItem('user_id');
  await SecureStore.deleteItemAsync('sf_token');
  await SecureStore.deleteItemAsync('access_token');
};

// JURY-FUNC: Orchestre la logique metier pour: auth provider.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    // JURY-FUNC: Orchestre la logique metier pour: restore session.
    const restoreSession = async () => {
      try {
        const savedUser = await AsyncStorage.getItem('sf_user');
        const token = await SecureStore.getItemAsync('sf_token');

        if (savedUser && savedUser !== 'undefined' && token && token !== 'undefined') {
          const restoredUser = await persistSession(JSON.parse(savedUser), token);
          if (mountedRef.current) setUser(restoredUser);
        }
      } catch (error) {
        console.error('Session restoration error:', error);
        await clearSession();
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    };
    restoreSession();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(async () => {
      if (mountedRef.current) setUser(null);
      await clearSession();
    });
    return () => setUnauthorizedHandler(null);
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
        if (mountedRef.current) setUser(normalizedUser);
        return true;
      }
      console.warn('[Auth] Login failed:', response.data);
      return false;
    } catch (error) {
      const detail = error.response?.data?.detail || error.message;
      console.error('[Auth] Login Error:', detail);
      if (!error.response) {
        console.error('[Auth] Network issue. Verify mobile backend URL is reachable:', API_URL);
      }
      return false;
    }
  }, []);

  const signup = useCallback(async (userData) => {
    try {
      const firstNameRaw = String(userData.firstName || '').trim();
      const lastNameRaw = String(userData.lastName || '').trim();
      const fullName = String(userData.fullName || userData.name || '').trim();
      const nameParts = fullName.split(/\s+/).filter(Boolean);
      const firstName = firstNameRaw || nameParts[0] || 'Utilisateur';
      const lastName = lastNameRaw || nameParts.slice(1).join(' ') || 'Agriculteur';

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
        firstName,
        lastName,
        email: userData.email,
        phone: userData.phone,
        password: userData.password,
        farmName: userData.farmName,
        soilType: userData.soilType,
        cropTypes: userData.crops,
        totalSurface: userData.totalSurface ? Number(userData.totalSurface) : null,
        gpsLat: userData.gpsLat,
        gpsLng: userData.gpsLng,
        location: userData.locationName,
        locationSource: userData.locationSource || 'mobile_gps',
        locationConfirmed: Number.isFinite(Number(userData.gpsLat)) && Number.isFinite(Number(userData.gpsLng)),
        thresholds: userData.thresholds,
        numZones: zonesPayload.length || 1,
        zones: zonesPayload,
      });

      if (response.data?.status === 'pending_review') {
        return {
          success: true,
          pending: true,
          message: response.data?.message || 'Demande envoyee. En attente de validation admin.',
        };
      }

      if (response.status === 200 || response.status === 201 || response.data?.status === 'success') {
        // Legacy/active-immediately flow
        await login(userData.email, userData.password);
        return { success: true, pending: false };
      }
      return { success: false, message: response.data?.detail || 'Erreur de creation du compte' };
    } catch (error) {
      return { success: false, message: error.response?.data?.detail || 'Erreur serveur' };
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
    if (mountedRef.current) setUser(null);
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

// JURY-FUNC: Orchestre la logique metier pour: use auth.
export function useAuth() {
  return useContext(AuthContext);
}


