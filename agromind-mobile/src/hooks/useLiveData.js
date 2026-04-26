import { useCallback, useEffect, useRef, useState } from 'react';
import { computeZoneStatus } from '../utils/sensorHelpers';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';

const formatData = (raw) => {
  const getField = (field, ...aliases) => {
    if (raw[field] !== undefined && raw[field] !== null) return parseFloat(raw[field]);
    for (const alias of aliases) {
      if (raw[alias] !== undefined && raw[alias] !== null) return parseFloat(raw[alias]);
    }
    return 0;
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
    qualiteAir: parseInt(getField('airQuality', 'air_quality', 'qualiteAir'), 10),
    ppm: getField('airQualityPPM', 'air_quality_ppm', 'ppm'),
    nodeId: raw.node_id ?? raw.nodeId ?? 'ESP32_NODE_01',
    zoneId: raw.zone_id ?? raw.zoneId ?? null,
    uptime: raw.uptime ?? 0,
  };
};

export function useLiveData() {
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [current, setCurrent] = useState(null);
  const [zones, setZones] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const alertIdRef = useRef(10);
  const zonesRef = useRef([]);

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
      setZones(formattedZones);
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
      const response = await api.get('/api/measurements/latest_all_nodes');
      const rawArray = response.data;
      
      if (!Array.isArray(rawArray) || rawArray.length === 0) {
        setConnected(false);
        setCurrent(null);
        return;
      }

      const allData = rawArray.map(formatData);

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

      setConnected(true);
      setError(null);
      setCurrent(globalAvg);
      
      const fetchTimeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const newHistoryEntries = Object.keys(zoneAverages).map(zId => ({
        ...zoneAverages[zId],
        zoneId: zId,
        time: fetchTimeStr
      }));
      setHistory((previous) => [...previous.slice(-100), ...newHistoryEntries]);

      setZones((previous) =>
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

      // --- 3. Smart Alert Context (Node-Specific Checks) ---
      const newAlerts = [];
      const nowMs = Date.now();
      const time = new Date(nowMs).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      
      allData.forEach(data => {
        const zoneInfo = zonesRef.current.find(z => z.id === data.zoneId);
        const zoneName = zoneInfo?.name || `Zone ${data.zoneId}`;
        const meta = { nodeId: data.nodeId, zoneId: data.zoneId, time, createdAt: nowMs };

        if (data.humiditeSol < 30) {
          newAlerts.push({ type: 'danger', msg: `${zoneName} - Sol trop sec (${data.humiditeSol.toFixed(0)}%)`, ...meta });
        }
        if (data.temperature > 38) {
          newAlerts.push({ type: 'danger', msg: `${zoneName} - Temp. critique (${data.temperature.toFixed(1)}C)`, ...meta });
        }
      });

      if (newAlerts.length > 0) {
        const formattedAlerts = newAlerts.map(alert => ({ ...alert, id: alertIdRef.current++ }));
        setAlerts((previous) => {
          const uniqueNew = formattedAlerts.filter(na => !previous.some(pa => pa.msg === na.msg && (nowMs - (pa.createdAt || 0) < 60000)));
          return [...uniqueNew, ...previous].slice(0, 25);
        });
      }
    } catch (err) {
      setConnected(false);
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    fetchLatest();
    const interval = setInterval(fetchLatest, 3000);
    return () => clearInterval(interval);
  }, [fetchLatest]);

  return { history, current, zones, alerts, connected, error };
}
