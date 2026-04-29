import { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../config/api';
import { getAuthToken } from '../utils/authToken';

const CRITICALITY_ICONS = {
  high: 'ðŸš¨',
  medium: 'âš ï¸',
  low: 'â„¹ï¸',
};

const ML_STATUS_STYLE = {
  NORMAL: { color: '#4ADE80', label: 'Normal', icon: 'ðŸŸ¢' },
  WARNING: { color: '#FBBF24', label: 'Attention', icon: 'ðŸŸ¡' },
  CRITICAL: { color: '#F87171', label: 'Critique', icon: 'ðŸ”´' },
};

const getAuthHeaders = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

/**
 * Fetches AI analysis for a specific zone.
 * Returns { analysis, loading, error, refetch }
 */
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


