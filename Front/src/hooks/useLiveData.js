/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useLiveData.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useRef, useState } from 'react';
import { computeZoneStatus } from '../utils/sensorHelpers';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config/api';
import { getAuthToken } from '../utils/authToken';

// JURY-FUNC: Transforme/formate les donnees pour: normalize air metric.
const normalizeAirMetric = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  // 0 or negative usually means "not provided" in backend fallbacks.
  return parsed > 0 ? parsed : null;
};

// JURY-FUNC: Transforme/formate les donnees pour: format data.
const formatData = (raw) => {
  // JURY-FUNC: Recupere les donnees pour: get field.
  const getField = (field, ...aliases) => {
    if (raw[field] !== undefined && raw[field] !== null) {
      const parsed = parseFloat(raw[field]);
      return Number.isFinite(parsed) ? parsed : null;
    }

    for (const alias of aliases) {
      if (raw[alias] !== undefined && raw[alias] !== null) {
        const parsed = parseFloat(raw[alias]);
        return Number.isFinite(parsed) ? parsed : null;
      }
    }

    return null;
  };

  const timestamp = raw.timestamp ? new Date(raw.timestamp) : new Date();

  return {
    time: timestamp.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    fullDate: timestamp.toLocaleString('fr-FR'),
    temperature: getField('temperature', 'temp_air', 'tempAir'),
    humiditeAir: getField('humidity', 'hum_air', 'humiditeAir'),
    humiditeSol: getField('soilHumidity', 'hum_sol', 'humiditeSol'),
    soilTemperature: getField('soilTemperature', 'soil_temperature', 'temp_sol', 'soilTemp'),
    soilEC: getField('soilEC', 'ec_sol', 'ecSol'),
    luminosite: getField('light', 'light_lux', 'luminosite'),
    qualiteAir: normalizeAirMetric(getField('airQuality', 'air_quality', 'qualiteAir')),
    ppm: normalizeAirMetric(getField('airQualityPPM', 'air_quality_ppm', 'ppm')),
    nodeId: raw.node_id ?? raw.nodeId ?? null,
    zoneId: raw.zone_id ?? raw.zoneId ?? null,
    uptime: raw.uptime ?? 0,
  };
};

// JURY-FUNC: Recupere les donnees pour: get auth headers.
const getAuthHeaders = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

const AI_REFRESH_MS = 15000;
const ALERT_TRIGGER_CONSECUTIVE = 2;
const ALERT_CLEAR_CONSECUTIVE = 4;

// JURY-FUNC: Orchestre la logique metier pour: ai color.
const aiColor = (status) => {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'CRITICAL') return '#EF4444';
  if (normalized === 'WARNING') return '#F59E0B';
  return '#22C55E';
};

// JURY-FUNC: Orchestre la logique metier pour: use live data.
export function useLiveData(onNewAlert) {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const farmId = user?.farmId ?? user?.farm?.id ?? null;
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [zones, setZones] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [lastFetchTime, setLastFetchTime] = useState(null);
  const [lastMeasurementTime, setLastMeasurementTime] = useState(null);
  const zonesRef = useRef([]);
  const lastAiFetchRef = useRef(0);
  const activeAlertKeysRef = useRef(new Set());
  const lastNotifiedAtRef = useRef(new Map());
  const alertStateRef = useRef(new Map());

  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);

  const loadUserZones = useCallback(async () => {
    if (!farmId) return;
    const token = getAuthToken();
    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/api/zones/farm/${farmId}`, {
        headers: {
          ...getAuthHeaders(token),
        },
      });
      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (!response.ok) {
        throw new Error(`Backend responded with ${response.status}`);
      }

      const data = await response.json();
      const formattedZones = data.map((zone) => ({
        ...zone,
        id: zone.id,
        name: zone.name,
        type: zone.culture_type,
        farmId: zone.farm_id,
        status: 'normal',
        color: '#4ADE80',
        aiStatus: 'NO_DATA',
        aiColor: '#22C55E',
        healthScore: null,
        recommendedAction: 'Aucune donnee disponible',
        capteurs: {},
      }));

      setZones(formattedZones);
    } catch (err) {
      console.error('Erreur lors du chargement des zones:', err);
      setError(`Zone loading failed: ${err.message}`);
    }
  }, [farmId]);

  useEffect(() => {
    loadUserZones();
  }, [loadUserZones]);

  const fetchLatest = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setConnected(false);
      setError('Session invalide. Reconnectez-vous.');
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      const response = await fetch(`${API_URL}/api/measurements/latest_all_nodes`, {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(token),
        },
      });

      window.clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
        }
        const errorText = await response.text();
        throw new Error(`API Error ${response.status}: ${errorText}`);
      }

      const rawArray = await response.json();
      if (!Array.isArray(rawArray) || rawArray.length === 0) {
        setConnected(false);
        setCurrent(null);
        setLastMeasurementTime(null);
        setError('Waiting for sensor data...');
        return;
      }

      const allData = rawArray
        .map(formatData)
        .filter((item) => {
          const keys = ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'];
          return keys.some((k) => item[k] != null && Number(item[k]) !== 0);
        });
      if (allData.length === 0) {
        setConnected(false);
        setCurrent(null);
        setLastMeasurementTime(null);
        setError('Aucune donnee capteur reelle disponible.');
        return;
      }
      const latestMeasurementMs = rawArray
        .map((item) => (item?.timestamp ? new Date(item.timestamp).getTime() : NaN))
        .filter((ms) => Number.isFinite(ms))
        .reduce((max, ms) => Math.max(max, ms), Number.NEGATIVE_INFINITY);
      const isOnline = Number.isFinite(latestMeasurementMs) && Date.now() - latestMeasurementMs < 5 * 60 * 1000;

      // --- 1. Aggregation Logic (Calculate Mean per Zone) ---
      const zoneAggregates = {};
      allData.forEach(data => {
        const zId = data.zoneId;
        if (!zoneAggregates[zId]) {
          zoneAggregates[zId] = { count: 1, sums: { ...data }, latestTime: data.time };
        } else {
          zoneAggregates[zId].count++;
          ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
            zoneAggregates[zId].sums[key] += (data[key] ?? 0);
          });
        }
      });

      const zoneAverages = {};
      Object.keys(zoneAggregates).forEach(zId => {
        const agg = zoneAggregates[zId];
        const avg = { ...agg.sums, time: agg.latestTime }; // copy to keep non-numeric fields like time
        ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
          avg[key] = agg.sums[key] / agg.count;
        });
        zoneAverages[zId] = avg;
      });

      // Global average for 'current'
      const globalAvg = { ...allData[0], zoneId: 'global' };
      ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
        globalAvg[key] = allData.reduce((sum, d) => sum + (d[key] ?? 0), 0) / allData.length;
      });

      setConnected(isOnline);
      setError(null);
      setLastFetchTime(new Date());
      setLastMeasurementTime(Number.isFinite(latestMeasurementMs) ? new Date(latestMeasurementMs) : null);
      setCurrent(globalAvg);
      
      // Update history with individual zone averages so the dashboard can filter by active zone
      const fetchTimeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const newHistoryEntries = Object.keys(zoneAverages).map(zId => ({
        ...zoneAverages[zId],
        zoneId: zId,
        time: fetchTimeStr // Use fetch time so chart scrolls even if backend data is stale
      }));
      setHistory((previous) => [...previous.slice(-100), ...newHistoryEntries]);

      // --- 2. Update Zones with Aggregated Data ---
      setZones((previous) =>
        previous.map((zone) => {
          const avgData = zoneAverages[zone.id];
          if (!avgData) return zone; // No data for this zone

          const { status, color } = computeZoneStatus({
            temperature: avgData.temperature,
            humidity: avgData.humiditeAir,
            airQuality: avgData.qualiteAir,
          });

          return { ...zone, status, color, capteurs: avgData };
        })
      );

      const zoneIds = [...new Set(allData.map((item) => item.zoneId).filter((item) => item !== null && item !== undefined))];
      const shouldRefreshAi =
        !isAdmin &&
        zoneIds.length > 0 &&
        Date.now() - lastAiFetchRef.current >= AI_REFRESH_MS;
      const aiToken = token;

      if (shouldRefreshAi && aiToken) {
        lastAiFetchRef.current = Date.now();
        try {
          const aiResponses = await Promise.all(
            zoneIds.map(async (zoneId) => {
              const response = await fetch(`${API_URL}/api/measurements/analysis/${zoneId}`, {
                headers: {
                  'Content-Type': 'application/json',
                  ...getAuthHeaders(aiToken),
                },
              });
              if (response.status === 401) {
                window.dispatchEvent(new Event('sf-auth-expired'));
                return null;
              }
              if (!response.ok) return null;
              return response.json();
            })
          );

          const aiByZone = {};
          aiResponses.forEach((entry) => {
            if (!entry || entry.zone_id === undefined || entry.zone_id === null) return;
            aiByZone[String(entry.zone_id)] = entry;
          });

          setZones((previous) =>
            previous.map((zone) => {
              const ai = aiByZone[String(zone.id)];
              if (!ai) return zone;

              const zoneStatus = ai.zone_status || ai.ml_analysis?.status || 'NORMAL';
              const topRecommendation =
                ai.recommended_action ||
                ai.recommendations?.[0]?.action ||
                ai.rules_recommendations?.[0]?.action ||
                'Aucune action requise';

              return {
                ...zone,
                aiStatus: zoneStatus,
                aiColor: aiColor(zoneStatus),
                healthScore: Number.isFinite(Number(ai.health_score)) ? Number(ai.health_score) : zone.healthScore,
                recommendedAction: topRecommendation,
              };
            })
          );
        } catch (aiErr) {
          console.error('Erreur analyse IA zones:', aiErr);
        }
      }

      // --- 3. Smart Alert Context (farmer only).
      // Admin must not receive farmer agronomic alerts from this local detector.
      if (isAdmin) {
        activeAlertKeysRef.current = new Set();
        setAlerts([]);
        return;
      }

      // Node-Specific Checks, active-only with auto-resolve.
      const activeAlertsMap = new Map();
      const nowMs = Date.now();
      const time = new Date(nowMs).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const seenKeysThisCycle = new Set();

      // JURY-FUNC: Orchestre la logique metier pour: evaluate alert.
      const evaluateAlert = (type, msg, data, rule, conditionMet) => {
        const zoneInfo = zonesRef.current.find((z) => String(z.id) === String(data.zoneId));
        const zoneName = zoneInfo?.name || `Zone ${data.zoneId}`;
        const key = `${data.zoneId}|${data.nodeId}|${rule}`;
        seenKeysThisCycle.add(key);

        const currentState = alertStateRef.current.get(key) || { active: false, hit: 0, clear: 0 };
        if (conditionMet) {
          currentState.hit += 1;
          currentState.clear = 0;
          if (!currentState.active && currentState.hit >= ALERT_TRIGGER_CONSECUTIVE) {
            currentState.active = true;
          }
        } else {
          currentState.hit = 0;
          currentState.clear += 1;
          if (currentState.active && currentState.clear >= ALERT_CLEAR_CONSECUTIVE) {
            currentState.active = false;
          }
        }

        alertStateRef.current.set(key, currentState);
        if (!currentState.active) return;

        activeAlertsMap.set(key, {
          id: key,
          key,
          type,
          msg,
          nodeId: data.nodeId,
          zoneId: data.zoneId,
          zone: zoneName,
          time,
          createdAt: nowMs,
        });
      };

      allData.forEach((data) => {
        // Find zone name
        const soilDry = data.humiditeSol != null && data.humiditeSol < 30;
        evaluateAlert('danger', `Zone ${data.zoneId} - Sol trop sec (${(data.humiditeSol ?? 0).toFixed(0)}%)`, data, 'soil_dry', soilDry);

        const tempHigh = data.temperature != null && data.temperature > 38;
        evaluateAlert('danger', `Zone ${data.zoneId} - Temp. critique (${(data.temperature ?? 0).toFixed(1)}C)`, data, 'temp_high', tempHigh);

        const airPoor = data.ppm != null && data.ppm > 800;
        evaluateAlert('warning', `Zone ${data.zoneId} - Qualite air degradee (${(data.ppm ?? 0).toFixed(0)} ppm)`, data, 'air_poor', airPoor);

        const lightLow = data.luminosite != null && data.luminosite < 100;
        evaluateAlert('warning', `Zone ${data.zoneId} - Luminosite basse (${(data.luminosite ?? 0).toFixed(0)} lux)`, data, 'light_low', lightLow);
      });

      // Drop states not seen recently (e.g., deleted nodes), keep memory bounded.
      const existingKeys = Array.from(alertStateRef.current.keys());
      existingKeys.forEach((key) => {
        if (!seenKeysThisCycle.has(key)) {
          const s = alertStateRef.current.get(key);
          if (!s) return;
          s.clear += 1;
          s.hit = 0;
          if (s.clear >= ALERT_CLEAR_CONSECUTIVE) {
            alertStateRef.current.delete(key);
          } else {
            alertStateRef.current.set(key, s);
          }
        }
      });

      const newKeys = new Set(activeAlertsMap.keys());
      const previousKeys = activeAlertKeysRef.current;
      const appearedKeys = [...newKeys].filter((key) => !previousKeys.has(key));

      appearedKeys.forEach((key) => {
        const alert = activeAlertsMap.get(key);
        if (!alert) return;
        const lastNotifiedAt = lastNotifiedAtRef.current.get(key) || 0;
        if (nowMs - lastNotifiedAt >= 120000) {
          onNewAlert?.(alert);
          lastNotifiedAtRef.current.set(key, nowMs);
        }
      });

      activeAlertKeysRef.current = newKeys;

      const sortedActiveAlerts = [...activeAlertsMap.values()].sort((a, b) => {
        const severity = { danger: 0, warning: 1, info: 2, success: 3 };
        const sa = severity[a.type] ?? 9;
        const sb = severity[b.type] ?? 9;
        if (sa !== sb) return sa - sb;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

      setAlerts(sortedActiveAlerts.slice(0, 25));
    } catch (err) {
      setConnected(false);
      setLastMeasurementTime(null);
      if (err.name === 'AbortError') {
        setError('API request timed out. Is the backend running?');
      } else if (String(err.message || '').includes('Failed to fetch')) {
        setError('Cannot reach backend. Check CORS and backend URL.');
      } else {
        setError(err.message);
      }
    }
  }, [isAdmin, onNewAlert]);

  useEffect(() => {
    fetchLatest();

    const interval = window.setInterval(() => {
      fetchLatest();
    }, 3000);

    // JURY-FUNC: Orchestre la logique metier pour: handle config changed.
    const handleConfigChanged = () => {
      loadUserZones();
      fetchLatest();
    };
    window.addEventListener('farm-config-changed', handleConfigChanged);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('farm-config-changed', handleConfigChanged);
    };
  }, [fetchLatest, loadUserZones]);

  // JURY-FUNC: Recupere les donnees pour: get zone by id.
  const getZoneById = (id) => zones.find((zone) => zone.id === id) || null;
  // JURY-FUNC: Supprime ou nettoie les donnees pour: clear alerts.
  const clearAlerts = () => {
    activeAlertKeysRef.current = new Set();
    setAlerts([]);
  };

  return {
    history,
    current,
    zones,
    alerts,
    aiData: null,
    connected,
    error,
    lastFetchTime,
    lastMeasurementTime,
    getZoneById,
    clearAlerts,
  };
}



