import { useCallback, useEffect, useRef, useState } from 'react';
import { computeZoneStatus } from '../utils/sensorHelpers';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';

const formatData = (raw) => {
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
    qualiteAir: getField('airQuality', 'air_quality', 'qualiteAir'),
    ppm: getField('airQualityPPM', 'air_quality_ppm', 'ppm'),
    nodeId: raw.node_id ?? raw.nodeId ?? null,
    zoneId: raw.zone_id ?? raw.zoneId ?? null,
    uptime: raw.uptime ?? 0,
  };
};

const ALERT_TYPE_BY_CRITICALITY = {
  high: 'danger',
  medium: 'warning',
  low: 'info',
};

const normalizeLabel = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const buildAlertMessage = (alert) => {
  const action = String(alert?.action || '').trim();
  if (action) return action;
  const parameter = normalizeLabel(alert?.parameter || 'Parametre');
  const issue = String(alert?.issue || 'A surveiller').trim();
  return `${parameter}: ${issue}`;
};

export function useLiveData() {
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [zones, setZones] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const zonesRef = useRef([]);
  const mountedRef = useRef(true);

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
        status: 'normal',
        color: '#4ADE80',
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
    try {
      const [measurementsRes, alertsRes] = await Promise.all([
        api.get('/api/measurements/latest_all_nodes'),
        api
          .get('/alerts/recent', { params: { limit: 200, include_resolved: false } })
          .catch(() => ({ data: [] })),
      ]);

      const rawArray = measurementsRes.data;
      const backendAlerts = Array.isArray(alertsRes?.data) ? alertsRes.data : [];
      
      if (!Array.isArray(rawArray) || rawArray.length === 0) {
        if (mountedRef.current) {
          setConnected(false);
          setCurrent(null);
        }
        const zoneNameById = new Map((zonesRef.current || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));
        const latestByKey = new Map();
        backendAlerts.forEach((alert) => {
          const type = ALERT_TYPE_BY_CRITICALITY[String(alert?.criticality || '').toLowerCase()] || 'info';
          const ts = new Date(alert?.created_at || Date.now()).getTime();
          const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
          const mapped = {
            id: alert.id || `${key}|${ts}`,
            type,
            msg: buildAlertMessage(alert),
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

      const allData = rawArray
        .map(formatData)
        .filter((item) => {
          const keys = ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'];
          return keys.some((k) => item[k] != null && Number(item[k]) !== 0);
        });

      if (allData.length === 0) {
        if (mountedRef.current) {
          setConnected(false);
          setCurrent(null);
          setAlerts([]);
          setError('Aucune donnee capteur reelle disponible.');
        }
        return;
      }

      // --- 1. Aggregation Logic (Calculate Mean per Zone) ---
      const zoneAggregates = {};
      allData.forEach(data => {
        const zId = data.zoneId;
        if (!zoneAggregates[zId]) {
          zoneAggregates[zId] = { count: 1, sums: { ...data }, latestTime: data.time };
        } else {
          zoneAggregates[zId].count++;
          ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
            zoneAggregates[zId].sums[key] += data[key];
          });
        }
      });

      const zoneAverages = {};
      Object.keys(zoneAggregates).forEach(zId => {
        const agg = zoneAggregates[zId];
        const avg = { ...agg.sums, time: agg.latestTime };
        ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
          avg[key] = agg.sums[key] / agg.count;
        });
        zoneAverages[zId] = avg;
      });

      // Global average for 'current'
      const globalAvg = { ...allData[0], zoneId: 'global' };
      ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'].forEach(key => {
        globalAvg[key] = allData.reduce((sum, d) => sum + d[key], 0) / allData.length;
      });

      if (mountedRef.current) {
        setConnected(true);
        setError(null);
        setCurrent(globalAvg);
      }
      
      const fetchTimeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const newHistoryEntries = Object.keys(zoneAverages).map(zId => ({
        ...zoneAverages[zId],
        zoneId: zId,
        time: fetchTimeStr
      }));
      if (mountedRef.current) {
        setHistory((previous) => [...previous.slice(-100), ...newHistoryEntries]);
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
                airQuality: avgData.qualiteAir,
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
            if (!avgData) return zone;
            const { status, color } = computeZoneStatus({
              temperature: avgData.temperature,
              humidity: avgData.humiditeAir,
              airQuality: avgData.qualiteAir,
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
                airQuality: avgData.qualiteAir,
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
      const zoneNameById = new Map((zonesRef.current || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));
      const latestByKey = new Map();
      backendAlerts.forEach((alert) => {
        const type = ALERT_TYPE_BY_CRITICALITY[String(alert?.criticality || '').toLowerCase()] || 'info';
        const ts = new Date(alert?.created_at || Date.now()).getTime();
        const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
        const mapped = {
          id: alert.id || `${key}|${ts}`,
          type,
          msg: buildAlertMessage(alert),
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
      if (mountedRef.current) {
        setConnected(false);
        setError(err.message);
      }
    }
  }, [user?.id]);

  useEffect(() => {
    fetchLatest();
    const interval = setInterval(fetchLatest, 3000);
    return () => clearInterval(interval);
  }, [fetchLatest]);

  return { history, current, zones, alerts, connected, error };
}
