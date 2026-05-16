/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/api';
import { T } from '../../utils/helpers';
import { getAuthHeaders } from '../../utils/authToken';
import { cleanBrokenText } from '../../utils/textClean';
import { buildRecommendationFromAlert } from './helpers';
import RecCard from './RecCard';

// JURY-FUNC: Orchestre la logique metier pour: alerts recommendations.
export default function AlertsRecommendations() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const canFetchZonesRef = useRef(true);
  const seenKey = user?.id ? `sf_seen_alerts_${user.id}` : 'sf_seen_alerts_guest';

  // JURY-FUNC: Recupere les donnees pour: get seen ids.
  const getSeenIds = useCallback(() => {
    try {
      const raw = localStorage.getItem(seenKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }, [seenKey]);

  // JURY-FUNC: Cree une nouvelle ressource pour: add seen ids.
  const addSeenIds = useCallback((ids) => {
    if (!ids || ids.length === 0) return;
    const current = getSeenIds();
    ids.forEach((id) => current.add(String(id)));
    localStorage.setItem(seenKey, JSON.stringify(Array.from(current)));
  }, [getSeenIds, seenKey]);

  useEffect(() => {
    if (!user?.id) return;

    let mounted = true;

    // JURY-FUNC: Recupere les donnees pour: fetch alerts.
    const fetchAlerts = async () => {
      try {
        const headers = {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        };
        const hasAuth = Boolean(headers.Authorization);

        const alertsRes = await fetch(`${API_URL}/alerts/recent?limit=200&include_resolved=true`, { headers });
        if (alertsRes.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!alertsRes.ok) {
          throw new Error(`Backend alerts error: ${alertsRes.status}`);
        }

        const backendAlerts = await alertsRes.json();
        let zones = [];
        if (hasAuth && canFetchZonesRef.current) {
          try {
            const zonesRes = await fetch(`${API_URL}/api/zones/user/${user.id}`, { headers });
            if (zonesRes.status === 401) {
              // Stop retry loop for zones lookup when backend rejects auth.
              // Alerts endpoint can still work in optional-auth mode.
              canFetchZonesRef.current = false;
              return;
            }
            if (zonesRes.ok) {
              zones = await zonesRes.json();
            }
          } catch {
            // Zone fetch is optional for display labels; alerts should still be shown.
          }
        }
        const zoneNameById = new Map((zones || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));

        const seenIds = getSeenIds();
        const mapped = (backendAlerts || [])
          .filter((alert) => {
            // Any alert already viewed in alerts page is hidden afterwards.
            return !seenIds.has(String(alert.id));
          })
          .map((alert) => {
          const criticality = String(alert.criticality || '').toLowerCase();
          const type = criticality === 'high' ? 'danger' : criticality === 'medium' ? 'warning' : 'info';

          return {
            ...alert,
            zone: cleanBrokenText(zoneNameById.get(String(alert.zone_id)) || `Zone ${alert.zone_id}`),
            action: cleanBrokenText(alert.action),
            issue: cleanBrokenText(alert.issue),
            parameter: cleanBrokenText(alert.parameter),
            type,
          };
        });

        // Keep latest unresolved first, otherwise latest resolved.
        const latestByKey = new Map();
        for (const alert of mapped) {
          const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
          const current = latestByKey.get(key);
          const currentResolved = Boolean(current?.resolved_at);
          const nextResolved = Boolean(alert?.resolved_at);
          const currentTs = current?.created_at ? new Date(current.created_at).getTime() : 0;
          const nextTs = alert?.created_at ? new Date(alert.created_at).getTime() : 0;
          if (
            !current ||
            (currentResolved && !nextResolved) ||
            (currentResolved === nextResolved && nextTs >= currentTs)
          ) {
            latestByKey.set(key, alert);
          }
        }
        const deduped = Array.from(latestByKey.values()).sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );

        // Fetch realtime analysis context per zone (value + thresholds + AI confidence).
        const zoneIds = [...new Set(deduped.map((a) => a.zone_id).filter((z) => z != null))];
        const zoneAnalysisEntries = await Promise.all(
          zoneIds.map(async (zoneId) => {
            try {
              const res = await fetch(`${API_URL}/api/measurements/analysis/${zoneId}`, { headers });
              if (!res.ok) return [String(zoneId), null];
              const data = await res.json();
              return [String(zoneId), data];
            } catch {
              return [String(zoneId), null];
            }
          })
        );
        const zoneAnalysisById = new Map(zoneAnalysisEntries);

        // JURY-FUNC: Orchestre la logique metier pour: param to data key.
        const paramToDataKey = (parameterRaw) => {
          const p = String(parameterRaw || '').toLowerCase();
          if (p.includes('soiltemperature') || (p.includes('temperature') && p.includes('sol'))) return 'soilTemperature';
          if (p.includes('temperature')) return 'temperature';
          if (p.includes('soilhumidity') || (p.includes('humidity') && p.includes('sol'))) return 'soilHumidity';
          if (p.includes('humidity')) return 'humidity';
          if (p.includes('soilec') || p === 'ec' || p.includes('soil ec')) return 'soilEC';
          if (p.includes('light')) return 'light';
          if (p.includes('ppm') || p.includes('airquality')) return 'ppm';
          return null;
        };
        // JURY-FUNC: Orchestre la logique metier pour: unit for data key.
        const unitForDataKey = (dataKey) => {
          if (dataKey === 'temperature' || dataKey === 'soilTemperature') return 'Â°C';
          if (dataKey === 'humidity' || dataKey === 'soilHumidity') return '%';
          if (dataKey === 'soilEC') return 'mS/cm';
          if (dataKey === 'light') return 'lux';
          if (dataKey === 'ppm') return 'ppm';
          return '';
        };

        const withContext = deduped.map((a) => {
          const analysis = zoneAnalysisById.get(String(a.zone_id));
          const dataKey = paramToDataKey(a.parameter);
          const value = dataKey && analysis?.data ? analysis.data[dataKey] : null;
          const unit = unitForDataKey(dataKey);
          const thresholds = dataKey && analysis?.thresholds ? analysis.thresholds[dataKey] : null;
          const thresholdText = thresholds
            ? `${thresholds.min != null ? Number(thresholds.min).toFixed(1) : '--'} - ${thresholds.max != null ? Number(thresholds.max).toFixed(1) : '--'}${unit ? ` ${unit}` : ''}`
            : null;
          const urgency = a.type === 'danger' ? 'A faire maintenant' : a.type === 'warning' ? "A faire aujourd'hui" : 'Surveiller';
          const confidence = analysis?.ml_analysis?.confidence;
          return {
            ...a,
            liveValue: Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)}${unit ? ` ${unit}` : ''}` : null,
            liveThreshold: thresholdText,
            urgency,
            aiConfidence: Number.isFinite(Number(confidence)) ? Number(confidence) : null,
          };
        });

        if (mounted) {
          setAlerts(withContext);
          // Once shown in Alerts page, alerts are considered seen.
          const shownIds = withContext.map((a) => a.id);
          addSeenIds(shownIds);
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setAlerts([]);
          setLoading(false);
        }
      }
    };

    fetchAlerts();
    const interval = setInterval(fetchAlerts, 8000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [addSeenIds, getSeenIds, user?.id]);

  useEffect(() => {
    canFetchZonesRef.current = true;
  }, [user?.id]);

  const counts = useMemo(
    () => ({
      danger: alerts.filter((alert) => alert.type === 'danger').length,
      warning: alerts.filter((alert) => alert.type === 'warning').length,
    }),
    [alerts]
  );

  const filteredAlerts = filter === 'all' ? alerts : alerts.filter((alert) => alert.type === filter);
  const pairedItems = filteredAlerts
    .map((alert) => ({
      alert,
      recommendation: buildRecommendationFromAlert(alert),
    }))
    .filter((item) => item.recommendation);

  return (
    <div style={{ padding: '24px 28px', background: T.bg, minHeight: '100vh', color: T.text }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: T.text, marginBottom: 4 }}>Alertes et recommandations</h1>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 22 }}>
        {[
          { label: 'Critiques', val: counts.danger, color: '#F87171', icon: '!' },
          { label: 'Attention', val: counts.warning, color: '#FBBF24', icon: '~' },
        ].map((item) => (
          <div key={item.label} style={{ padding: '14px 18px', borderRadius: 12, background: T.card, border: `1px solid ${T.border}` }}>
            <div style={{ fontSize: 12, color: T.muted, marginBottom: 6 }}>
              {item.icon} {item.label}
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: item.color }}>{item.val}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        {[
          { key: 'all', label: `Toutes (${alerts.length})` },
          { key: 'danger', label: `Critiques (${counts.danger})` },
          { key: 'warning', label: `Attention (${counts.warning})` },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            style={{
              padding: '8px 16px',
              borderRadius: 20,
              background: filter === item.key ? T.accent : T.card,
              border: `1px solid ${filter === item.key ? T.accent : T.border}`,
              color: filter === item.key ? '#0F172A' : T.textSub,
              fontSize: 13,
              fontWeight: filter === item.key ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '50px 0', color: T.muted }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Chargement des alertes...</div>
          </div>
        ) : pairedItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '50px 0', color: T.muted }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>OK</div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Aucune alerte active</div>
            <div style={{ fontSize: 13, marginTop: 6 }}>Les alertes backend actives seront affichees ici avec leur recommandation.</div>
          </div>
        ) : (
          pairedItems.map(({ alert, recommendation }) => (
            <div key={alert.id} style={{ display: 'flex' }}>
              <RecCard rec={recommendation} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}


