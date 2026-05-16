/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useAIAnalysis.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../config/api';
import { getAuthToken } from '../utils/authToken';

const CRITICALITY_ICONS = {
  high: '',
  medium: '',
  low: '',
};

const ML_STATUS_STYLE = {
  NORMAL: { color: '#4ADE80', label: 'Normal', icon: '' },
  WARNING: { color: '#FBBF24', label: 'Attention', icon: '' },
  CRITICAL: { color: '#F87171', label: 'Critique', icon: '' },
};

// JURY-FUNC: Recupere les donnees pour: get auth headers.
const getAuthHeaders = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

/**
 * Fetches AI analysis for a specific zone.
 * Returns { analysis, loading, error, refetch }
 */
// JURY-FUNC: Orchestre la logique metier pour: use aianalysis.
export function useAIAnalysis(zoneId) {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchAnalysis = useCallback(async () => {
    if (!zoneId) return;

    const token = getAuthToken();
    if (!token) {
      setAnalysis(null);
      setError('Session invalide');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const endpoint =
        zoneId === 'general'
          ? `${API_URL}/api/measurements/analysis-farm`
          : `${API_URL}/api/measurements/analysis/${zoneId}`;

      const res = await fetch(endpoint, {
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(token) },
      });
      if (!res.ok) {
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
        }
        setError(`Erreur ${res.status}`);
        return;
      }
      const data = await res.json();
      setAnalysis(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    // Prevent stale AI result from previous zone while a new zone is loading.
    setAnalysis(null);
    setError(null);
    fetchAnalysis();
    const interval = setInterval(fetchAnalysis, 30000);
    // JURY-FUNC: Orchestre la logique metier pour: handle config changed.
    const handleConfigChanged = () => {
      fetchAnalysis();
    };
    window.addEventListener('farm-config-changed', handleConfigChanged);
    return () => {
      clearInterval(interval);
      window.removeEventListener('farm-config-changed', handleConfigChanged);
    };
  }, [fetchAnalysis]);

  return { analysis, loading, error, refetch: fetchAnalysis, ML_STATUS_STYLE, CRITICALITY_ICONS };
}




