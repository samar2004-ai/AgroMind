/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\History\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { API_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { getAuthHeaders } from '../../utils/authToken';
import { airLabel, statusColor } from '../../utils/helpers';

const RANGE_OPTIONS = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7 jours' },
  { key: 'month', label: 'Mois' },
  { key: 'all', label: 'Tout' },
];

const HISTORY_LIMIT = 5000;

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function monthValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthBounds(value) {
  const [year, month] = String(value || monthValue()).split('-').map(Number);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 1, 0, 0, 0, 0);
  return { start, end };
}

function buildRangeParams(rangeKey, selectedMonth) {
  const now = new Date();
  if (rangeKey === '24h') {
    return { start: new Date(now.getTime() - 24 * 60 * 60 * 1000), end: now };
  }
  if (rangeKey === '7d') {
    return { start: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), end: now };
  }
  if (rangeKey === 'month') {
    return getMonthBounds(selectedMonth);
  }
  return { start: null, end: null };
}

function formatHistoryRow(row, zone) {
  const timestamp = row?.timestamp ? new Date(row.timestamp) : null;
  const timestampMs = timestamp && Number.isFinite(timestamp.getTime()) ? timestamp.getTime() : null;
  const sameYear = timestamp ? timestamp.getFullYear() === new Date().getFullYear() : true;
  return {
    zoneId: row?.zone_id ?? zone?.id ?? null,
    zoneName: zone?.name || row?.zone_name || `Zone ${row?.zone_id ?? zone?.id ?? '-'}`,
    nodeId: row?.node_id || '--',
    timestamp: row?.timestamp || '',
    timestampMs,
    time: timestampMs
      ? timestamp.toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          ...(sameYear ? {} : { year: '2-digit' }),
          hour: '2-digit',
          minute: '2-digit',
        })
      : '--',
    fullDate: timestampMs ? timestamp.toLocaleString('fr-FR') : '--',
    temperature: toNumber(row?.temperature),
    humiditeAir: toNumber(row?.humidity),
    humiditeSol: toNumber(row?.soilHumidity),
    soilTemperature: toNumber(row?.soilTemperature),
    soilEC: toNumber(row?.soilEC),
    luminosite: toNumber(row?.light),
    qualiteAir: toNumber(row?.airQualityPPM ?? row?.gasPPM ?? row?.mq135Raw),
  };
}

// JURY-FUNC: Orchestre la logique metier pour: history.
export default function History() {
  const { user } = useAuth();
  const [zones, setZones] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState('all');
  const [range, setRange] = useState('7d');
  const [selectedMonth, setSelectedMonth] = useState(monthValue());
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [visibleCurves, setVisibleCurves] = useState({
    temperature: true,
    humiditeAir: true,
    humiditeSol: true,
    qualiteAir: true,
    luminosite: true,
    soilEC: true,
  });

  const curves = [
    { key: 'temperature', label: 'TEMP AIR', color: '#F97316', dataKey: 'temperature', yAxisId: 'deg' },
    { key: 'humiditeAir', label: 'HUM AIR', color: '#38BDF8', dataKey: 'humiditeAir', yAxisId: 'pct' },
    { key: 'humiditeSol', label: 'HUM SOL', color: '#4ADE80', dataKey: 'humiditeSol', yAxisId: 'pct' },
    { key: 'qualiteAir', label: 'AIR', color: '#C084FC', dataKey: 'qualiteAir', yAxisId: 'ppm' },
    { key: 'luminosite', label: 'LUX', color: '#FBBF24', dataKey: 'luminosite', yAxisId: 'lux' },
    { key: 'soilEC', label: 'EC', color: '#A3E635', dataKey: 'soilEC', yAxisId: 'ec' },
  ];

  const farmId = user?.farmId ?? user?.farm?.id ?? null;

  const fetchZones = useCallback(async () => {
    if (!farmId) {
      setZones([]);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/zones/farm/${farmId}`, {
        headers: getAuthHeaders(),
      });
      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Impossible de charger les zones.');
      }
      const payload = await response.json();
      setZones(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setError(err.message || 'Erreur chargement zones.');
      setZones([]);
    }
  }, [farmId]);

  useEffect(() => {
    fetchZones();
  }, [fetchZones]);

  const zonesToFetch = useMemo(() => {
    if (selectedZoneId === 'all') return zones;
    return zones.filter((zone) => String(zone.id) === String(selectedZoneId));
  }, [zones, selectedZoneId]);

  const fetchHistory = useCallback(async () => {
    if (!farmId || zonesToFetch.length === 0) {
      setHistory([]);
      return;
    }

    const { start, end } = buildRangeParams(range, selectedMonth);
    setLoading(true);
    setError('');

    try {
      const requests = zonesToFetch.map(async (zone) => {
        const params = new URLSearchParams();
        params.set('limit', String(HISTORY_LIMIT));
        if (start) params.set('start', start.toISOString());
        if (end) params.set('end', end.toISOString());

        const response = await fetch(`${API_URL}/api/measurements/zone/${zone.id}?${params.toString()}`, {
          headers: getAuthHeaders(),
        });
        if (response.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return [];
        }
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.detail || `Historique indisponible pour ${zone.name || `Zone ${zone.id}`}.`);
        }
        const payload = await response.json();
        return (Array.isArray(payload) ? payload : []).map((row) => formatHistoryRow(row, zone));
      });

      const rows = (await Promise.all(requests))
        .flat()
        .filter((row) => Number.isFinite(row.timestampMs))
        .sort((a, b) => a.timestampMs - b.timestampMs);
      setHistory(rows);
    } catch (err) {
      setError(err.message || 'Erreur chargement historique.');
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [farmId, zonesToFetch, range, selectedMonth]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const hasHistory = Array.isArray(history) && history.length > 0;
  const visibleCount = curves.filter((curve) => visibleCurves[curve.key]).length;
  const chartInterval = Math.max(0, Math.ceil((history.length || 1) / 8));
  const rangeLabel = RANGE_OPTIONS.find((item) => item.key === range)?.label || range;

  // JURY-FUNC: Orchestre la logique metier pour: show all curves.
  const showAllCurves = () =>
    setVisibleCurves({
      temperature: true,
      humiditeAir: true,
      humiditeSol: true,
      qualiteAir: true,
      luminosite: true,
      soilEC: true,
    });

  // JURY-FUNC: Orchestre la logique metier pour: hide all curves.
  const hideAllCurves = () =>
    setVisibleCurves({
      temperature: false,
      humiditeAir: false,
      humiditeSol: false,
      qualiteAir: false,
      luminosite: false,
      soilEC: false,
    });

  return (
    <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h1 style={{ color: '#ECFDF5', margin: 0 }}>Historique {user?.farmName ? `- ${user.farmName}` : ''}</h1>
        <span style={{ color: '#94A3B8', fontSize: 13 }}>{user?.fullName ? `par ${user.fullName}` : ''}</span>
      </div>

      <div style={{ background: 'linear-gradient(135deg,#0F172A,#1E293B)', border: '1px solid #1E293B', borderRadius: 16, padding: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', fontWeight: 800, marginBottom: 6 }}>Zone</div>
            <select
              value={selectedZoneId}
              onChange={(event) => setSelectedZoneId(event.target.value)}
              style={{ background: '#071810', color: '#ECFDF5', border: '1px solid #334155', borderRadius: 8, padding: '8px 10px' }}
            >
              <option value="all">Toutes les zones</option>
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>{zone.name || `Zone ${zone.id}`}</option>
              ))}
            </select>
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', fontWeight: 800, marginBottom: 6 }}>Periode</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {RANGE_OPTIONS.map((item) => {
                const active = range === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setRange(item.key)}
                    style={{
                      border: `1px solid ${active ? '#86EFAC' : '#334155'}`,
                      background: active ? 'rgba(134,239,172,0.16)' : 'transparent',
                      color: active ? '#86EFAC' : '#94A3B8',
                      borderRadius: 8,
                      padding: '8px 10px',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {range === 'month' ? (
            <div>
              <div style={{ fontSize: 11, color: '#94A3B8', fontWeight: 800, marginBottom: 6 }}>Mois</div>
              <input
                type="month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
                style={{ background: '#071810', color: '#ECFDF5', border: '1px solid #334155', borderRadius: 8, padding: '8px 10px' }}
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading}
            style={{
              border: '1px solid #86EFAC',
              background: loading ? '#64748B' : '#0f3a21',
              color: '#ECFDF5',
              borderRadius: 8,
              padding: '8px 12px',
              fontWeight: 800,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Chargement...' : 'Actualiser'}
          </button>
        </div>
      </div>

      {error ? (
        <div style={{ background: '#3b1111', border: '1px solid #7f1d1d', color: '#FCA5A5', borderRadius: 10, padding: '10px 12px', fontSize: 13, fontWeight: 700 }}>
          {error}
        </div>
      ) : null}

      <div style={{ background: 'linear-gradient(135deg,#0F172A,#1E293B)', border: '1px solid #1E293B', borderRadius: 16, padding: '20px 20px 10px' }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: '#ECFDF5', marginBottom: 10 }}>Historique complet des capteurs</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            {curves.map((curve) => (
              <button
                key={curve.key}
                onClick={() => setVisibleCurves((current) => ({ ...current, [curve.key]: !current[curve.key] }))}
                style={{
                  background: visibleCurves[curve.key] ? `${curve.color}22` : 'transparent',
                  border: `1px solid ${visibleCurves[curve.key] ? curve.color : '#334155'}`,
                  color: visibleCurves[curve.key] ? curve.color : '#64748B',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {curve.label}
              </button>
            ))}
            <button
              onClick={showAllCurves}
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid #475569', color: '#E2E8F0', padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              Reinitialiser
            </button>
            <button
              onClick={hideAllCurves}
              style={{ background: 'transparent', border: '1px solid #334155', color: '#94A3B8', padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Tout masquer
            </button>
          </div>
          <div style={{ fontSize: 11, color: '#86EFAC', fontFamily: "'DM Mono', monospace" }}>
            {history.length} mesure(s) chargee(s) - periode {rangeLabel} - {visibleCount}/{curves.length} courbes visibles
          </div>
        </div>

        {loading && !hasHistory ? (
          <div style={{ height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 14 }}>
            Chargement de l historique...
          </div>
        ) : !hasHistory ? (
          <div style={{ height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 14 }}>
            Aucune donnee historique disponible pour cette periode.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={340}>
            <LineChart data={history} margin={{ top: 4, right: 52, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#243B1E" />
              <XAxis dataKey="time" tick={{ fill: '#94A3B8', fontSize: 10 }} interval={chartInterval} />

              <YAxis yAxisId="deg" orientation="left" width={40} tick={{ fill: '#F97316', fontSize: 9 }} />
              <YAxis yAxisId="pct" orientation="left" width={34} tick={{ fill: '#38BDF8', fontSize: 9 }} />
              <YAxis yAxisId="ppm" orientation="right" width={38} tick={{ fill: '#C084FC', fontSize: 9 }} />
              <YAxis yAxisId="lux" orientation="right" width={42} tick={{ fill: '#FBBF24', fontSize: 9 }} tickFormatter={(v) => `${Math.round((Number(v) || 0) / 1000)}k`} />
              <YAxis yAxisId="ec" orientation="right" width={34} tick={{ fill: '#A3E635', fontSize: 9 }} />

              <Tooltip
                contentStyle={{ background: '#162013', border: '1px solid #1E293B', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: '#86EFAC' }}
                formatter={(value, name) => [Number.isFinite(Number(value)) ? Number(value).toFixed(2) : value, name]}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || '--'}
              />

              {curves.map((curve) =>
                visibleCurves[curve.key] ? (
                  <Line
                    key={curve.key}
                    yAxisId={curve.yAxisId}
                    type="monotone"
                    dataKey={curve.dataKey}
                    stroke={curve.color}
                    strokeWidth={2}
                    dot={false}
                    name={curve.label}
                    isAnimationActive={false}
                    connectNulls
                  />
                ) : null
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={{ background: 'linear-gradient(135deg,#0F172A,#1E293B)', border: '1px solid #1E293B', borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #1E293B', fontWeight: 600, fontSize: 14, color: '#ECFDF5' }}>Tableau des donnees</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#0E1A0B' }}>
                {['Date', 'Zone', 'Noeud', 'Temp C', 'Hum air %', 'Hum sol %', 'Lux', 'Qualite air', 'EC sol'].map((header) => (
                  <th key={header} style={{ padding: '10px 16px', textAlign: 'left', color: '#86EFAC', fontFamily: "'DM Mono', monospace", fontSize: 11, letterSpacing: 1 }}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...(history || [])].reverse().slice(0, 80).map((row, index) => (
                <tr key={`${row.zoneId}-${row.nodeId}-${row.timestamp}-${index}`} style={{ borderTop: '1px solid #1E293B11', background: index % 2 === 0 ? 'transparent' : '#0A162844' }}>
                  <td style={{ padding: '9px 16px', fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#94A3B8' }}>{row.fullDate}</td>
                  <td style={{ padding: '9px 16px', color: '#ECFDF5' }}>{row.zoneName}</td>
                  <td style={{ padding: '9px 16px', color: '#94A3B8' }}>{row.nodeId}</td>
                  <td style={{ padding: '9px 16px', color: row.temperature != null ? statusColor(row.temperature, 10, 38) : '#94A3B8' }}>{row.temperature != null ? row.temperature.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#38BDF8' }}>{row.humiditeAir != null ? row.humiditeAir.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: row.humiditeSol != null ? statusColor(row.humiditeSol, 30, 80) : '#94A3B8' }}>{row.humiditeSol != null ? row.humiditeSol.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#FBBF24' }}>{row.luminosite != null ? `${(row.luminosite / 1000).toFixed(1)}k` : '--'}</td>
                  <td style={{ padding: '9px 16px', color: row.qualiteAir != null ? airLabel(row.qualiteAir).color : '#94A3B8' }}>{row.qualiteAir != null ? row.qualiteAir : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#A3E635' }}>{row.soilEC != null ? row.soilEC.toFixed(2) : '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
