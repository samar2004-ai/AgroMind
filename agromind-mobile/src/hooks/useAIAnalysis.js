/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\hooks\useAIAnalysis.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api';

export const ML_STATUS_STYLE = {
  NORMAL: { color: '#4ADE80', label: 'Normal', badge: 'bg-smartGreenDim border-smartGreenBorder', text: 'text-smartGreen' },
  WARNING: { color: '#FBBF24', label: 'Attention', badge: 'bg-smartWarnDim border-smartWarnBorder', text: 'text-smartWarn' },
  CRITICAL: { color: '#F87171', label: 'Critique', badge: 'bg-smartDangerDim border-smartDangerBorder', text: 'text-smartDanger' },
};

export const CRITICALITY_COLORS = {
  high: { bg: 'bg-smartDangerDim', border: 'border-smartDangerBorder', label: 'CRITIQUE', text: 'text-smartDanger' },
  medium: { bg: 'bg-smartWarnDim', border: 'border-smartWarnBorder', label: 'ATTENTION', text: 'text-smartWarn' },
  low: { bg: 'bg-blue-500/10', border: 'border-blue-500/20', label: 'INFO', text: 'text-blue-400' },
};

/**
 * Fetches AI analysis for a specific zone from the backend.
 * Returns { analysis, loading, error, refetch }
 */
// JURY-FUNC: Orchestre la logique metier pour: use aianalysis.
export function useAIAnalysis(zoneId) {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchAnalysis = useCallback(async () => {
    if (!zoneId) return;
    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await api.get(`/api/measurements/analysis/${zoneId}`);
      if (mountedRef.current) setAnalysis(res.data);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    fetchAnalysis();
    const interval = setInterval(fetchAnalysis, 30000);
    return () => clearInterval(interval);
  }, [fetchAnalysis]);

  return { analysis, loading, error, refetch: fetchAnalysis };
}


