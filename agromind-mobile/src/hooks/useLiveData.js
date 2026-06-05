/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\hooks\useLiveData.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { computeZoneStatus } from '../utils/sensorHelpers';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';

const STALE_WINDOW_MS = 5 * 60 * 1000;
const AI_REFRESH_MS = 15000;
const HISTORY_REFRESH_MS = 12000;
const LIVE_REFRESH_MS = 8000;
const SENSOR_KEYS = [
  'temperature',
  'humiditeAir',
  'humiditeSol',
  'soilTemperature',
  'soilEC',
  'luminosite',
  'qualiteAir',
  'ppm',
  'gaz',
  'mq135Raw',
];

// JURY-FUNC: Transforme/formate les donnees pour: parse timestamp.
const parseTimestamp = (value) => {
  if (!value) return new Date();
  const raw = String(value).trim();
  if (!raw) return new Date();

  // Backend stores UTC naive datetime; add Z to parse consistently on mobile.
  const normalized = /Z$|[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`;
  const parsed = new Date(normalized);
  if (Number.isFinite(parsed.getTime())) return parsed;

  const fallback = new Date(raw.replace(' ', 'T'));
  return Number.isFinite(fallback.getTime()) ? fallback : new Date();
};

// JURY-FUNC: Transforme/formate les donnees pour: normalize air metric.
const normalizeAirMetric = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  // 0 or negative usually means "not provided" in backend fallbacks.
  return parsed > 0 ? parsed : null;
};

const normalizeSensorMetric = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed === -1 ? null : parsed;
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

  const timestamp = parseTimestamp(raw.timestamp);

  return {
    time: timestamp.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    fullDate: timestamp.toLocaleString('fr-FR'),
    timestamp: raw.timestamp ?? timestamp.toISOString(),
    timestampMs: timestamp.getTime(),
    temperature: normalizeSensorMetric(getField('temperature', 'temp_air', 'tempAir')),
    humiditeAir: normalizeSensorMetric(getField('humidity', 'hum_air', 'humiditeAir')),
    humiditeSol: normalizeSensorMetric(getField('soilHumidity', 'hum_sol', 'humiditeSol')),
    soilTemperature: normalizeSensorMetric(getField('soilTemperature', 'soil_temperature', 'temp_sol', 'soilTemp')),
    soilEC: normalizeSensorMetric(getField('soilEC', 'ec_sol', 'ecSol')),
    luminosite: normalizeSensorMetric(getField('light', 'light_lux', 'luminosite', 'lux')),
    qualiteAir: normalizeAirMetric(getField('airQuality', 'air_quality', 'qualiteAir', 'airQualityPPM', 'air_quality_ppm', 'ppm')),
    ppm: normalizeAirMetric(getField('airQualityPPM', 'air_quality_ppm', 'ppm', 'airQuality', 'air_quality', 'qualiteAir')),
    gaz: normalizeAirMetric(getField('gasPPM', 'gas_ppm', 'gaz', 'gazPPM', 'mq135_ppm', 'smoke_ppm')),
    mq135Raw: getField('mq135Raw', 'mq135_raw', 'gasRaw', 'gas_raw', 'raw'),
    nodeId: raw.node_id ?? raw.nodeId ?? null,
    zoneId: raw.zone_id ?? raw.zoneId ?? null,
    uptime: raw.uptime ?? 0,
  };
};

const mergeHistory = (previous, incoming) => {
  const byKey = new Map();
  [...(previous || []), ...(incoming || [])].forEach((item) => {
    if (!item || item.zoneId === undefined || item.zoneId === null) return;
    const key = `${item.zoneId}|${item.timestampMs || item.timestamp || item.time}`;
    byKey.set(key, item);
  });
  return Array.from(byKey.values())
    .sort((a, b) => (Number(a.timestampMs) || 0) - (Number(b.timestampMs) || 0))
    .slice(-1200);
};

const ALERT_TYPE_BY_CRITICALITY = {
  high: 'danger',
  medium: 'warning',
  low: 'info',
};

// JURY-FUNC: Orchestre la logique metier pour: ai to ui status.
const aiToUiStatus = (aiStatus) => {
  const normalized = String(aiStatus || '').toUpperCase();
  if (normalized === 'CRITICAL') return { status: 'danger', color: '#F87171' };
  if (normalized === 'WARNING') return { status: 'warning', color: '#FBBF24' };
  if (normalized === 'NORMAL') return { status: 'normal', color: '#4ADE80' };
  return null;
};

// JURY-FUNC: Transforme/formate les donnees pour: normalize label.
const normalizeLabel = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const ISSUE_LABELS_FR = {
  'too high': 'Trop eleve',
  'too low': 'Trop bas',
  'poor quality': 'Qualite degradee',
  high: 'Trop eleve',
  low: 'Trop bas',
};

// JURY-FUNC: Transforme/formate les donnees pour: issue label.
const issueLabelFr = (value) => {
  const raw = String(value || '').trim();
  const key = raw.toLowerCase();
  return ISSUE_LABELS_FR[key] || raw || 'A surveiller';
};

// JURY-FUNC: Transforme/formate les donnees pour: build alert message.
const buildAlertMessage = (alert) => {
  const action = String(alert?.action || '').trim();
  if (action) return action;
  const parameter = normalizeLabel(alert?.parameter || 'Parametre');
  const issue = issueLabelFr(alert?.issue || 'A surveiller');
  return `${parameter}: ${issue}`;
};

// JURY-FUNC: Orchestre la logique metier pour: use live data.
export function useLiveData() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [zones, setZones] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [lastMeasurementTime, setLastMeasurementTime] = useState(null);
  const lastLiveMeasurementMsRef = useRef(null);
  const lastAiFetchRef = useRef(0);
  const lastHistoryFetchRef = useRef(0);
  const zonesRef = useRef([]);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);

  const loadUserZones = useCallback(async () => {
    if (!user?.id) return;
    try {
      const response = await api.get(`/api/zones/user/${user.id}`);
      const formattedZones = response.data.map((zone) => ({
        ...zone,
        status: 'offline',
        color: '#6B7280',
        capteurs: {},
      }));
      if (mountedRef.current) setZones(formattedZones);
    } catch (err) {
      // Non-blocking: we can still infer zones from live measurements.
      console.warn('Zone loading warning (fallback to inferred zones):', err.message);
    }
  }, [user?.id]);

  useEffect(() => {
    loadUserZones();
  }, [loadUserZones]);

  const fetchLatest = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const cacheBust = Date.now();
      const [measurementsRes, alertsRes] = await Promise.all([
        api.get('/api/measurements/latest_all_nodes', {
          params: { _ts: cacheBust },
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        }),
        api
          .get('/alerts/recent', {
            params: { limit: 200, include_resolved: false, _ts: cacheBust },
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          })
          .catch(() => ({ data: [] })),
      ]);

      let rawArray = Array.isArray(measurementsRes.data) ? measurementsRes.data : [];
      const backendAlerts = Array.isArray(alertsRes?.data) ? alertsRes.data : [];

      if (rawArray.length === 0) {
        try {
          const latestRes = await api.get('/api/measurements/latest', {
            params: { _ts: cacheBust },
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          });
          const latestOne = latestRes?.data;
          if (latestOne && !latestOne?.message && (latestOne?.node_id || latestOne?.zone_id)) {
            rawArray = [latestOne];
          }
        } catch {
          // Keep empty array handling below.
        }
      }
      
      if (!Array.isArray(rawArray) || rawArray.length === 0) {
        const lastLiveMs = lastLiveMeasurementMsRef.current;
        const stale = !Number.isFinite(lastLiveMs) || (Date.now() - lastLiveMs >= STALE_WINDOW_MS);
        if (mountedRef.current) {
          if (stale) {
            setConnected(false);
            setCurrent(null);
            setLastMeasurementTime(null);
            setHistory([]);
            setZones((previous) =>
              (previous || []).map((zone) => ({
                ...zone,
                status: 'offline',
                color: '#6B7280',
                capteurs: {},
              }))
            );
          }
          setError('Aucune donnee capteur recente.');
        }
        const zoneNameById = new Map((zonesRef.current || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));
        const latestByKey = new Map();
        backendAlerts.forEach((alert) => {
          if (isAdmin && String(alert?.parameter || '').toLowerCase() !== 'sensor_status') return;
          const type = ALERT_TYPE_BY_CRITICALITY[String(alert?.criticality || '').toLowerCase()] || 'info';
          const ts = parseTimestamp(alert?.created_at || Date.now()).getTime();
          const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
          const mapped = {
            id: alert.id || `${key}|${ts}`,
            type,
            msg: buildAlertMessage(alert),
            action: String(alert?.action || '').trim(),
            zone: zoneNameById.get(String(alert.zone_id)) || `Zone ${alert.zone_id}`,
            zoneId: alert.zone_id,
            nodeId: alert.node_id || null,
            parameter: alert.parameter || null,
            issue: alert.issue || null,
            criticality: alert.criticality || null,
            createdAt: ts,
            time: Number.isFinite(ts)
              ? new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
              : '--:--',
          };
          const current = latestByKey.get(key);
          if (!current || ts >= current.createdAt) latestByKey.set(key, mapped);
        });
        if (mountedRef.current) {
          setAlerts(
            Array.from(latestByKey.values())
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
              .slice(0, 50)
          );
        }
        return;
      }

      // Keep only fresh measurements for LIVE dashboard state.
      const nowMs = Date.now();
      const freshRawArray = rawArray.filter((item) => {
        const ts = item?.timestamp ? parseTimestamp(item.timestamp).getTime() : NaN;
        return Number.isFinite(ts) && nowMs - ts < STALE_WINDOW_MS;
      });

      if (freshRawArray.length === 0) {
        if (mountedRef.current) {
          setConnected(false);
          setCurrent(null);
          setLastMeasurementTime(null);
          setHistory([]);
          setZones((previous) =>
            (previous || []).map((zone) => ({
              ...zone,
              status: 'offline',
              color: '#6B7280',
              aiStatus: undefined,
              healthScore: null,
              recommendedAction: null,
              capteurs: {},
            }))
          );
          setError('Aucune donnee capteur recente.');
        }

        const zoneNameById = new Map((zonesRef.current || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));
        const latestByKey = new Map();
        backendAlerts.forEach((alert) => {
          if (isAdmin && String(alert?.parameter || '').toLowerCase() !== 'sensor_status') return;
          const type = ALERT_TYPE_BY_CRITICALITY[String(alert?.criticality || '').toLowerCase()] || 'info';
          const ts = parseTimestamp(alert?.created_at || Date.now()).getTime();
          const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
          const mapped = {
            id: alert.id || `${key}|${ts}`,
            type,
            msg: buildAlertMessage(alert),
            action: String(alert?.action || '').trim(),
            zone: zoneNameById.get(String(alert.zone_id)) || `Zone ${alert.zone_id}`,
            zoneId: alert.zone_id,
            nodeId: alert.node_id || null,
            parameter: alert.parameter || null,
            issue: alert.issue || null,
            criticality: alert.criticality || null,
            createdAt: ts,
            time: Number.isFinite(ts)
              ? new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
              : '--:--',
          };
          const current = latestByKey.get(key);
          if (!current || ts >= current.createdAt) latestByKey.set(key, mapped);
        });
        if (mountedRef.current) {
          setAlerts(
            Array.from(latestByKey.values())
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
              .slice(0, 50)
          );
        }
        return;
      }
      
      const allData = freshRawArray
        .map(formatData)
        .filter((item) => {
          return SENSOR_KEYS.some((k) => item[k] != null && Number(item[k]) !== 0);
        });

      if (allData.length === 0) {
        const lastLiveMs = lastLiveMeasurementMsRef.current;
        const stale = !Number.isFinite(lastLiveMs) || (Date.now() - lastLiveMs >= STALE_WINDOW_MS);
        if (mountedRef.current) {
          if (stale) {
            setConnected(false);
            setCurrent(null);
            setLastMeasurementTime(null);
            setHistory([]);
            setZones((previous) =>
              (previous || []).map((zone) => ({
                ...zone,
                status: 'offline',
                color: '#6B7280',
                capteurs: {},
              }))
            );
          }
          setAlerts([]);
          setError('Aucune donnee capteur reelle disponible.');
        }
        return;
      }

      const latestMeasurementMs = freshRawArray
        .map((item) => (item?.timestamp ? parseTimestamp(item.timestamp).getTime() : NaN))
        .filter((ms) => Number.isFinite(ms))
        .reduce((max, ms) => Math.max(max, ms), Number.NEGATIVE_INFINITY);
      const isLive = Number.isFinite(latestMeasurementMs) && Date.now() - latestMeasurementMs < STALE_WINDOW_MS;

      lastLiveMeasurementMsRef.current = latestMeasurementMs;

      // --- 1. Aggregation Logic (Calculate Mean per Zone) ---
      const zoneAggregates = {};
      allData.forEach(data => {
        const zId = data.zoneId;
        if (!zoneAggregates[zId]) {
          zoneAggregates[zId] = {
            count: 0,
            sums: {},
            counts: {},
            latestTime: data.time,
            latestTimestampMs: data.timestampMs,
          };
        }
        const agg = zoneAggregates[zId];
        agg.count++;
        if (!agg.latestTimestampMs || data.timestampMs >= agg.latestTimestampMs) {
          agg.latestTime = data.time;
          agg.latestTimestampMs = data.timestampMs;
        }
        SENSOR_KEYS.forEach(key => {
          const value = Number(data[key]);
          if (!Number.isFinite(value)) return;
          agg.sums[key] = (agg.sums[key] || 0) + value;
          agg.counts[key] = (agg.counts[key] || 0) + 1;
        });
      });

      const zoneAverages = {};
      Object.keys(zoneAggregates).forEach(zId => {
        const agg = zoneAggregates[zId];
        const avg = { zoneId: zId, time: agg.latestTime, timestampMs: agg.latestTimestampMs };
        SENSOR_KEYS.forEach(key => {
          avg[key] = agg.counts[key] ? agg.sums[key] / agg.counts[key] : null;
        });
        zoneAverages[zId] = avg;
      });

      // Global average for 'current'
      const globalAvg = { ...allData[0], zoneId: 'global' };
      SENSOR_KEYS.forEach(key => {
        const values = allData
          .map((d) => Number(d[key]))
          .filter((value) => Number.isFinite(value));
        globalAvg[key] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
      });

      if (mountedRef.current) {
        setConnected(isLive);
        setError(null);
        setCurrent(globalAvg);
        setLastMeasurementTime(Number.isFinite(latestMeasurementMs) ? new Date(latestMeasurementMs) : null);
      }
      
      const zoneIds = Object.keys(zoneAverages).filter((z) => z !== 'undefined' && z !== 'null');
      const newHistoryEntries = zoneIds.map(zId => ({
        ...zoneAverages[zId],
        zoneId: zId,
      }));
      if (mountedRef.current) {
        const shouldRefreshHistory = Date.now() - lastHistoryFetchRef.current >= HISTORY_REFRESH_MS;
        if (shouldRefreshHistory) {
          lastHistoryFetchRef.current = Date.now();
          try {
            const historyResponses = await Promise.all(
              zoneIds.map((zoneId) =>
                api
                  .get(`/api/measurements/zone/${zoneId}`, {
                    params: { limit: 80, _ts: Date.now() },
                    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
                  })
                  .then((response) => ({ zoneId, rows: Array.isArray(response.data) ? response.data : [] }))
                  .catch(() => ({ zoneId, rows: [] }))
              )
            );
            const historicalEntries = historyResponses.flatMap(({ zoneId, rows }) =>
              rows
                .map((row) => formatData({ ...row, zone_id: row.zone_id ?? zoneId }))
                .filter((item) => SENSOR_KEYS.some((k) => item[k] != null && Number(item[k]) !== 0))
            );
            setHistory((previous) => mergeHistory(previous, [...historicalEntries, ...newHistoryEntries]));
          } catch {
            setHistory((previous) => mergeHistory(previous, newHistoryEntries));
          }
        } else {
          setHistory((previous) => mergeHistory(previous, newHistoryEntries));
        }
      }

      if (mountedRef.current) setZones((previous) =>
        {
          const existing = previous ?? [];
          const inferredIds = Object.keys(zoneAverages);

          // If no configured zones (or zone API unavailable), infer from live data.
          if (existing.length === 0) {
            return inferredIds.map((zId) => {
              const avgData = zoneAverages[zId];
              const { status, color } = computeZoneStatus({
                temperature: avgData.temperature,
                humidity: avgData.humiditeAir,
                airQuality: avgData.gaz ?? avgData.qualiteAir ?? avgData.ppm,
              });
              return {
                id: Number.isFinite(Number(zId)) ? Number(zId) : zId,
                name: `Zone ${zId}`,
                status,
                color,
                capteurs: avgData,
              };
            });
          }

          const updated = existing.map((zone) => {
            const avgData = zoneAverages[zone.id] ?? zoneAverages[String(zone.id)];
            if (!avgData) {
              return {
                ...zone,
                status: 'offline',
                color: '#6B7280',
                capteurs: {},
              };
            }
            const { status, color } = computeZoneStatus({
              temperature: avgData.temperature,
              humidity: avgData.humiditeAir,
              airQuality: avgData.gaz ?? avgData.qualiteAir ?? avgData.ppm,
            });
            return { ...zone, status, color, capteurs: avgData };
          });

          // Add any missing zones seen in measurements but absent in configured zones.
          const existingIds = new Set(existing.map((z) => String(z.id)));
          const missing = inferredIds
            .filter((id) => !existingIds.has(String(id)))
            .map((id) => {
              const avgData = zoneAverages[id];
              const { status, color } = computeZoneStatus({
                temperature: avgData.temperature,
                humidity: avgData.humiditeAir,
                airQuality: avgData.gaz ?? avgData.qualiteAir ?? avgData.ppm,
              });
              return {
                id: Number.isFinite(Number(id)) ? Number(id) : id,
                name: `Zone ${id}`,
                status,
                color,
                capteurs: avgData,
              };
            });

          return [...updated, ...missing];
        }
      );

      const shouldRefreshAi = zoneIds.length > 0 && Date.now() - lastAiFetchRef.current >= AI_REFRESH_MS;
      if (shouldRefreshAi) {
        lastAiFetchRef.current = Date.now();
        try {
          const aiResponses = await Promise.all(
            zoneIds.map(async (zoneId) => {
              const response = await api.get(`/api/measurements/analysis/${zoneId}`, {
                params: { _ts: Date.now() },
              });
              return response?.data || null;
            })
          );

          const aiByZone = {};
          aiResponses.forEach((entry) => {
            if (!entry || entry.zone_id === undefined || entry.zone_id === null) return;
            aiByZone[String(entry.zone_id)] = entry;
          });

          if (mountedRef.current) {
            setZones((previous) =>
              (previous || []).map((zone) => {
                const ai = aiByZone[String(zone.id)];
                if (!ai) return zone;
                const mapped = aiToUiStatus(ai.zone_status);
                return {
                  ...zone,
                  aiStatus: ai.zone_status || 'NORMAL',
                  healthScore: Number.isFinite(Number(ai.health_score)) ? Number(ai.health_score) : null,
                  recommendedAction: ai.recommended_action || null,
                  ...(mapped ? { status: mapped.status, color: mapped.color } : {}),
                };
              })
            );
          }
        } catch (aiErr) {
          console.warn('AI analysis warning:', aiErr?.message || aiErr);
        }
      }

      const zoneNameById = new Map((zonesRef.current || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));
      const latestByKey = new Map();
      backendAlerts.forEach((alert) => {
        if (isAdmin && String(alert?.parameter || '').toLowerCase() !== 'sensor_status') return;
        const type = ALERT_TYPE_BY_CRITICALITY[String(alert?.criticality || '').toLowerCase()] || 'info';
        const ts = parseTimestamp(alert?.created_at || Date.now()).getTime();
        const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
        const mapped = {
          id: alert.id || `${key}|${ts}`,
          type,
          msg: buildAlertMessage(alert),
          action: String(alert?.action || '').trim(),
          zone: zoneNameById.get(String(alert.zone_id)) || `Zone ${alert.zone_id}`,
          zoneId: alert.zone_id,
          nodeId: alert.node_id || null,
          parameter: alert.parameter || null,
          issue: alert.issue || null,
          criticality: alert.criticality || null,
          createdAt: ts,
          time: Number.isFinite(ts)
            ? new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            : '--:--',
        };
        const current = latestByKey.get(key);
        if (!current || ts >= current.createdAt) latestByKey.set(key, mapped);
      });

      if (mountedRef.current) {
        setAlerts(
          Array.from(latestByKey.values())
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            .slice(0, 50)
        );
      }
    } catch (err) {
      const lastLiveMs = lastLiveMeasurementMsRef.current;
      const stale = !Number.isFinite(lastLiveMs) || (Date.now() - lastLiveMs >= STALE_WINDOW_MS);
      if (mountedRef.current) {
        if (stale) {
          setConnected(false);
          setLastMeasurementTime(null);
        }
        setError(err?.response?.data?.detail || err?.message || 'Erreur reseau.');
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [isAdmin, user?.id]);

  useEffect(() => {
    fetchLatest();
    const interval = setInterval(fetchLatest, LIVE_REFRESH_MS);
    return () => clearInterval(interval);
  }, [fetchLatest]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if ((prevState === 'inactive' || prevState === 'background') && nextState === 'active') {
        fetchLatest();
      }
    });

    return () => {
      subscription?.remove?.();
    };
  }, [fetchLatest]);

  return { history, current, zones, alerts, connected, error, lastMeasurementTime };
}


