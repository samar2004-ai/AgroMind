import { useCallback, useEffect, useState } from 'react';
import api from '../api/api';

export const ML_STATUS_STYLE = {
  NORMAL:   { color: '#4ADE80', label: '✅ Normal',    badge: 'bg-smartGreenDim border-smartGreenBorder', text: 'text-smartGreen' },
  WARNING:  { color: '#FBBF24', label: '⚠️ Attention', badge: 'bg-smartWarnDim border-smartWarnBorder',   text: 'text-smartWarn' },
  CRITICAL: { color: '#F87171', label: '🚨 Critique',  badge: 'bg-smartDangerDim border-smartDangerBorder', text: 'text-smartDanger' },
};

export const CRITICALITY_COLORS = {
  high:   { bg: 'bg-smartDangerDim', border: 'border-smartDangerBorder', icon: '🚨', text: 'text-smartDanger' },
  medium: { bg: 'bg-smartWarnDim',   border: 'border-smartWarnBorder',   icon: '⚠️', text: 'text-smartWarn' },
  low:    { bg: 'bg-blue-500/10',    border: 'border-blue-500/20',       icon: 'ℹ️', text: 'text-blue-400' },
};

/**
 * Fetches AI analysis for a specific zone from the backend.
 * Returns { analysis, loading, error, refetch }
 */
export function useAIAnalysis(zoneId) {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);

  const fetchAnalysis = useCallback(async () => {
    if (!zoneId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/measurements/analysis/${zoneId}`);
      setAnalysis(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    fetchAnalysis();
    const interval = setInterval(fetchAnalysis, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, [fetchAnalysis]);

  return { analysis, loading, error, refetch: fetchAnalysis };
}
