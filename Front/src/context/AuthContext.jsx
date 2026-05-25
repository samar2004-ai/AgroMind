/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\context\AuthContext.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import { API_URL } from '../config/api';
import { isTokenUsableForApi } from '../utils/authToken';

const AuthContext = createContext(null);

// JURY-FUNC: Recupere les donnees pour: get error message.
const getErrorMessage = (error) => {
  const detail = error.response?.data?.detail;
  if (!detail) return 'Erreur serveur.';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    // For Pydantic errors, return the first message or join them
    return detail.map((err) => err.msg).join(', ');
  }
  return 'Erreur de communication avec le serveur.';
};

const EMAIL_VERIFICATION_DISABLED_MESSAGE =
  'Verification email desactivee cote serveur. Active EMAIL_NOTIFICATIONS_ENABLED et configure Brevo sur Render.';

// JURY-FUNC: Transforme/formate les donnees pour: normalize user.
const normalizeUser = (rawUser) => {
  if (!rawUser) return null;

  const farm = rawUser.farm ?? null;
  const firstName = rawUser.firstName ?? rawUser.first_name ?? '';
  const lastName = rawUser.lastName ?? rawUser.last_name ?? '';
  const fullName = rawUser.fullName ?? `${firstName} ${lastName}`.trim();
  const farmId = rawUser.farmId ?? farm?.id ?? null;
  const farmName = rawUser.farmName ?? farm?.farmName ?? farm?.farm_name ?? '';

  return {
    ...rawUser,
    firstName,
    lastName,
    fullName,
    name: fullName,
    role: rawUser.role ?? 'farmer',
    farm: farm ? { ...farm, id: farmId, farmName } : (farmId || farmName ? { id: farmId, farmName } : null),
    farmId,
    farmName,
  };
};

// JURY-FUNC: Orchestre la logique metier pour: persist session.
const persistSession = (user, token) => {
  const normalizedUser = normalizeUser(user);

  if (normalizedUser) {
    localStorage.setItem('sf_user', JSON.stringify(normalizedUser));
    if (normalizedUser.id != null) {
      localStorage.setItem('user_id', String(normalizedUser.id));
    }
  }

  if (token) {
    localStorage.setItem('sf_token', token);
    localStorage.setItem('access_token', token);
    axios.defaults.headers.common.Authorization = `Bearer ${token}`;
  }

  return normalizedUser;
};

// JURY-FUNC: Supprime ou nettoie les donnees pour: clear session.
const clearSession = () => {
  localStorage.removeItem('sf_user');
  localStorage.removeItem('sf_token');
  localStorage.removeItem('access_token');
  localStorage.removeItem('user_id');
  delete axios.defaults.headers.common.Authorization;
};

// JURY-FUNC: Orchestre la logique metier pour: auth provider.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem('sf_user');
      const token = localStorage.getItem('sf_token');

      if (savedUser && savedUser !== 'undefined' && token && token !== 'undefined' && isTokenUsableForApi(token)) {
        const restoredUser = persistSession(JSON.parse(savedUser), token);
        setUser(restoredUser);
      } else {
        clearSession();
      }
    } catch (error) {
      console.error('Erreur de restauration de la session:', error);
      clearSession();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // JURY-FUNC: Orchestre la logique metier pour: handle auth expired.
    const handleAuthExpired = () => {
      setUser(null);
      clearSession();
    };

    window.addEventListener('sf-auth-expired', handleAuthExpired);
    return () => window.removeEventListener('sf-auth-expired', handleAuthExpired);
  }, []);

  const login = useCallback(async (identifier, password) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/login`, {
        email: String(identifier || '').trim(),
        password,
      });

      if (response.data?.status === 'success') {
        const normalizedUser = persistSession(response.data.user, response.data.access_token);
        setUser(normalizedUser);
        return { success: true };
      }

      return { success: false, message: 'Echec de connexion.' };
    } catch (error) {
      const errorMsg = getErrorMessage(error) || 'Erreur de connexion';
      console.error('Login Error:', errorMsg);
      return { success: false, message: errorMsg };
    }
  }, []);

  const demoLogin = useCallback(() => {
    const demoUser = {
      id: 999,
      fullName: 'Demo Utilisateur',
      name: 'Demo Utilisateur',
      email: 'demo@smartfarm.local',
      role: 'farmer',
      farm: { id: 1, farmName: 'Ferme Demo AgroMind' },
      farmId: 1,
      farmName: 'Ferme Demo AgroMind',
    };
    const demoToken = 'demo-token-offline';
    const normalizedUser = persistSession(demoUser, demoToken);
    setUser(normalizedUser);
    return true;
  }, []);

  const checkPhone = useCallback(async (phone) => {
    const normalizedPhone = String(phone || '').trim();
    if (!normalizedPhone) return false;

    try {
      const response = await axios.get(`${API_URL}/api/auth/check-phone/${encodeURIComponent(normalizedPhone)}`);
      return response.data.exists;
    } catch (error) {
      // Backward compatibility: some backend versions expose query-param endpoints
      if (error?.response?.status === 404) {
        try {
          const fallback = await axios.get(`${API_URL}/api/auth/check-phone`, {
            params: { phone: normalizedPhone },
          });
          return Boolean(fallback.data?.exists);
        } catch {
          return false;
        }
      }
      return false;
    }
  }, []);

  const checkEmail = useCallback(async (email) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) return false;

    try {
      const response = await axios.get(`${API_URL}/api/auth/check-email/${encodeURIComponent(normalizedEmail)}`);
      return response.data.exists;
    } catch (error) {
      // Backward compatibility: some backend versions expose query-param endpoints
      if (error?.response?.status === 404) {
        try {
          const fallback = await axios.get(`${API_URL}/api/auth/check-email`, {
            params: { email: normalizedEmail },
          });
          return Boolean(fallback.data?.exists);
        } catch {
          return false;
        }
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

      const firstName = String(userData?.firstName || '').trim();
      const lastName = String(userData?.lastName || '').trim();
      const email = String(userData?.email || '').trim().toLowerCase();
      const phone = String(userData?.phone || '').trim();

      const response = await axios.post(`${API_URL}/api/auth/register`, {
        // Main schema (current backend)
        firstName,
        lastName,
        // Compatibility for older schemas
        fullName: `${firstName} ${lastName}`.trim(),
        email,
        phone,
        password: userData.password,
        emailVerificationCode: userData.emailVerificationCode,
        farmName: userData.farmName,
        location: userData.locationName || userData.location,
        gpsLat: userData.gpsLat ?? null,
        gpsLng: userData.gpsLng ?? null,
        locationSource: userData.locationSource ?? null,
        locationConfirmed: Boolean(userData.locationConfirmed),
        soilType: userData.soilType,
        cropTypes: Array.isArray(userData?.crops) ? userData.crops : [],
        totalSurface: userData.totalSurface ? Number(userData.totalSurface) : null,
        thresholds: userData.thresholds,
        numZones: zonesPayload.length || 1,
        zones: zonesPayload,
      });

      const ok = response.status === 200 || response.status === 201;
      if (!ok) {
        const msg = typeof response.data?.detail === 'string' ? response.data.detail : 'Erreur lors de la cration du compte.';
        return { success: false, message: msg };
      }

      if (response.data?.status === 'pending_review') {
        return {
          success: true,
          pending: true,
          message: response.data?.message || 'Demande envoyee. En attente de validation admin.',
        };
      }

      // Backward compatibility with legacy backend that creates active account immediately
      try {
        const loginRes = await axios.post(`${API_URL}/api/auth/login`, {
          email,
          password: userData.password,
        });
        if (loginRes.data?.status === 'success') {
          const normalizedUser = persistSession(loginRes.data.user, loginRes.data.access_token);
          setUser(normalizedUser);
          return { success: true, pending: false };
        }
      } catch (loginErr) {
        console.log('Auto-login skipped:', loginErr?.response?.data?.detail || loginErr.message);
      }

      return { success: true, pending: false };
    } catch (error) {
      const msg = getErrorMessage(error);
      return { success: false, message: msg };
    }
  }, []);

  const sendSignupEmailCode = useCallback(async (email) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/signup-email-code`, {
        email: String(email || '').trim(),
      });
      if (response.data?.verification_required === false) {
        return {
          success: false,
          message: EMAIL_VERIFICATION_DISABLED_MESSAGE,
        };
      }
      return {
        success: true,
        message: response.data?.message || 'Code envoye par email.',
      };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error),
      };
    }
  }, []);

  const verifySignupEmail = useCallback(async ({ email, code }) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/verify-signup-email`, {
        email: String(email || '').trim(),
        code: String(code || '').trim(),
      });
      if (response.data?.verification_required === false) {
        return {
          success: false,
          message: EMAIL_VERIFICATION_DISABLED_MESSAGE,
        };
      }
      return {
        success: true,
        message: response.data?.message || 'Email verifie.',
      };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error) || 'Code invalide ou expire.',
      };
    }
  }, []);

  const forgotPassword = useCallback(async (email) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/forgot-password`, {
        email: String(email || '').trim(),
      });
      return {
        success: true,
        message: response.data?.message || 'Si cet email existe, un code de reinitialisation a ete envoye.',
      };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error),
      };
    }
  }, []);

  const resetPassword = useCallback(async ({ email, code, newPassword }) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/reset-password`, {
        email: String(email || '').trim(),
        code: String(code || '').trim(),
        new_password: newPassword,
      });
      return {
        success: true,
        message: response.data?.message || 'Mot de passe reinitialise.',
      };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error) || 'Code invalide ou expire.',
      };
    }
  }, []);

  const updateUser = useCallback((patch) => {
    setUser((currentUser) => {
      const nextUser = normalizeUser({
        ...(currentUser ?? {}),
        ...(typeof patch === 'function' ? patch(currentUser) : patch),
      });

      if (nextUser) {
        localStorage.setItem('sf_user', JSON.stringify(nextUser));
      }

      return nextUser;
    });
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    clearSession();
  }, []);

  const authValue = useMemo(() => ({
    user,
    login,
    demoLogin,
    logout,
    signup,
    sendSignupEmailCode,
    verifySignupEmail,
    forgotPassword,
    resetPassword,
    checkPhone,
    checkEmail,
    loading,
    updateUser,
    apiUrl: API_URL,
  }), [user, login, demoLogin, logout, signup, sendSignupEmailCode, verifySignupEmail, forgotPassword, resetPassword, checkPhone, checkEmail, loading, updateUser]);

  return (
    <AuthContext.Provider value={authValue}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: use auth.
export function useAuth() {
  return useContext(AuthContext);
}



