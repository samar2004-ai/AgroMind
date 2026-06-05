/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/api';
import { T } from '../../utils/helpers';
import { getAuthHeaders } from '../../utils/authToken';
import { cleanBrokenText } from '../../utils/textClean';
import { buildRecommendationFromAlert } from './helpers';
import RecCard from './RecCard';

// JURY-FUNC: Orchestre la logique metier pour: alert type from criticality.
function typeFromCriticality(value) {
  const criticality = String(value || '').toLowerCase();
  if (criticality === 'high') return 'danger';
  if (criticality === 'medium') return 'warning';
  return 'info';
}

// JURY-FUNC: Orchestre la logique metier pour: param to data key.
function paramToDataKey(parameterRaw) {
  const p = String(parameterRaw || '').toLowerCase();
  if (p.includes('soiltemperature') || (p.includes('temperature') && p.includes('sol'))) return 'soilTemperature';
  if (p.includes('temperature')) return 'temperature';
  if (p.includes('soilhumidity') || (p.includes('humidity') && p.includes('sol'))) return 'soilHumidity';
  if (p.includes('humidity')) return 'humidity';
  if (p.includes('soilec') || p === 'ec' || p.includes('soil ec')) return 'soilEC';
  if (p.includes('light')) return 'light';
  if (p.includes('ppm') || p.includes('airquality')) return 'ppm';
  return null;
}

// JURY-FUNC: Orchestre la logique metier pour: unit for data key.
function unitForDataKey(dataKey) {
  if (dataKey === 'temperature' || dataKey === 'soilTemperature') return 'C';
  if (dataKey === 'humidity' || dataKey === 'soilHumidity') return '%';
  if (dataKey === 'soilEC') return 'mS/cm';
  if (dataKey === 'light') return 'lux';
  if (dataKey === 'ppm') return 'ppm';
  return '';
}

// JURY-FUNC: Recupere les donnees pour: fetch zones.
async function fetchFarmerZones(userId, headers) {
  if (!userId || !headers.Authorization) return [];
  try {
    const zonesRes = await fetch(`${API_URL}/api/zones/user/${userId}`, { headers });
    if (zonesRes.status === 401) {
      window.dispatchEvent(new Event('sf-auth-expired'));
      return [];
    }
    if (!zonesRes.ok) return [];
    const payload = await zonesRes.json();
    return Array.isArray(payload) ? payload : [];
  } catch {
    return [];
  }
}

// JURY-FUNC: Orchestre la logique metier pour: latest active alerts.
function dedupeLatestAlerts(items) {
  const latestByKey = new Map();
  for (const alert of items) {
    const key = `${alert.zone_id}|${alert.parameter}|${alert.issue}`;
    const current = latestByKey.get(key);
    const currentTs = current?.created_at ? new Date(current.created_at).getTime() : 0;
    const nextTs = alert?.created_at ? new Date(alert.created_at).getTime() : 0;
    if (!current || nextTs >= currentTs) {
      latestByKey.set(key, alert);
    }
  }
  return Array.from(latestByKey.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  );
}

// JURY-FUNC: Orchestre la logique metier pour: fallback recommendation.
function fallbackRecommendation(alert) {
  const type = String(alert?.type || '').toLowerCase();
  const priority = type === 'danger' ? 'critique' : type === 'warning' ? 'attention' : 'info';
  return {
    id: `alert-${alert?.id || `${alert?.zone_id}-${alert?.parameter}`}`,
    priority,
    zone: alert?.zone || (alert?.zone_id ? `Zone ${alert.zone_id}` : 'Zone inconnue'),
    alertText: cleanBrokenText(alert?.message || alert?.msg || alert?.issue || 'Alerte detectee'),
    recommendationText: cleanBrokenText(alert?.action || 'Verifier la zone'),
    action: cleanBrokenText(alert?.action || 'Verifier la zone'),
    deadline: alert?.urgency || (priority === 'critique' ? 'A faire maintenant' : "A faire aujourd'hui"),
    valueText: alert?.liveValue || null,
    thresholdText: alert?.liveThreshold || null,
    timestamp: alert?.created_at
      ? new Date(alert.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : 'Recent',
  };
}

// JURY-FUNC: Orchestre la logique metier pour: alerts recommendations.
export default function AlertsRecommendations() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (!user?.id) {
      setAlerts([]);
      setLoading(false);
      return undefined;
    }

    let mounted = true;

    // JURY-FUNC: Recupere les donnees pour: fetch alerts.
    const fetchAlerts = async () => {
      try {
        const headers = {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        };

        const alertsRes = await fetch(`${API_URL}/alerts/recent?limit=200`, { headers });
        if (alertsRes.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!alertsRes.ok) {
          throw new Error(`Backend alerts error: ${alertsRes.status}`);
        }

        const backendAlerts = await alertsRes.json();
        const zones = await fetchFarmerZones(user.id, headers);
        const zoneNameById = new Map((zones || []).map((zone) => [String(zone.id), zone.name || `Zone ${zone.id}`]));

        const mapped = (Array.isArray(backendAlerts) ? backendAlerts : [])
          .map((alert) => {
            const type = typeFromCriticality(alert.criticality);
            return {
              ...alert,
              zone: cleanBrokenText(zoneNameById.get(String(alert.zone_id)) || `Zone ${alert.zone_id}`),
              action: cleanBrokenText(alert.action),
              issue: cleanBrokenText(alert.issue),
              parameter: cleanBrokenText(alert.parameter),
              type,
            };
          })
          .filter((alert) => String(alert.type || '').toLowerCase() !== 'info');

        const deduped = dedupeLatestAlerts(mapped);
        const zoneIds = [...new Set(deduped.map((a) => a.zone_id).filter((z) => z != null))];
        const zoneAnalysisEntries = await Promise.all(
          zoneIds.map(async (zoneId) => {
            try {
              const res = await fetch(`${API_URL}/api/measurements/analysis/${zoneId}`, { headers });
              if (res.status === 401) {
                window.dispatchEvent(new Event('sf-auth-expired'));
                return [String(zoneId), null];
              }
              if (!res.ok) return [String(zoneId), null];
              const data = await res.json();
              return [String(zoneId), data];
            } catch {
              return [String(zoneId), null];
            }
          })
        );
        const zoneAnalysisById = new Map(zoneAnalysisEntries);

        const withContext = deduped.map((alert) => {
          const analysis = zoneAnalysisById.get(String(alert.zone_id));
          const dataKey = paramToDataKey(alert.parameter);
          const value = dataKey && analysis?.data ? analysis.data[dataKey] : null;
          const unit = unitForDataKey(dataKey);
          const thresholds = dataKey && analysis?.thresholds ? analysis.thresholds[dataKey] : null;
          const thresholdText = thresholds
            ? `${thresholds.min != null ? Number(thresholds.min).toFixed(1) : '--'} - ${thresholds.max != null ? Number(thresholds.max).toFixed(1) : '--'}${unit ? ` ${unit}` : ''}`
            : null;

          return {
            ...alert,
            liveValue: Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)}${unit ? ` ${unit}` : ''}` : null,
            liveThreshold: thresholdText,
            urgency: alert.type === 'danger' ? 'A faire maintenant' : "A faire aujourd'hui",
            aiConfidence: null,
          };
        });

        if (mounted) {
          setAlerts(withContext);
          setError('');
          setLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setAlerts([]);
          setError(err.message || 'Erreur chargement alertes.');
          setLoading(false);
        }
      }
    };

    fetchAlerts();
    const interval = window.setInterval(fetchAlerts, 8000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  const counts = useMemo(
    () => ({
      all: alerts.length,
      danger: alerts.filter((alert) => alert.type === 'danger').length,
      warning: alerts.filter((alert) => alert.type === 'warning').length,
    }),
    [alerts]
  );

  const filteredAlerts = filter === 'all' ? alerts : alerts.filter((alert) => alert.type === filter);
  const pairedItems = filteredAlerts.map((alert) => ({
    alert,
    recommendation: buildRecommendationFromAlert(alert) || fallbackRecommendation(alert),
  }));

  return (
    <div style={{ padding: '24px 28px', background: T.bg, minHeight: '100vh', color: T.text }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: T.accent, textTransform: 'uppercase', letterSpacing: '0.22em', marginBottom: 4 }}>
          Suivi
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 900, color: T.text, margin: 0 }}>Alertes</h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, marginBottom: 22 }}>
        {[
          { label: 'Critiques', val: counts.danger, color: '#F87171' },
          { label: 'Attentions', val: counts.warning, color: '#FBBF24' },
        ].map((item) => (
          <div key={item.label} style={{ padding: '16px 18px', borderRadius: 14, background: T.card, border: `1px solid ${T.border}` }}>
            <div style={{ fontSize: 11, color: T.textSub, marginBottom: 7, fontWeight: 800, textTransform: 'uppercase' }}>
              {item.label}
            </div>
            <div style={{ fontSize: 30, lineHeight: 1, fontWeight: 900, color: item.color }}>{item.val}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        {[
          { key: 'all', label: `Toutes (${counts.all})` },
          { key: 'danger', label: `Critiques (${counts.danger})` },
          { key: 'warning', label: `Attention (${counts.warning})` },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              background: filter === item.key ? 'rgba(201,168,76,0.20)' : T.card,
              border: `1px solid ${filter === item.key ? T.accent : T.border}`,
              color: filter === item.key ? T.accentLight : T.textSub,
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? (
        <div style={{ marginBottom: 14, padding: 12, borderRadius: 12, border: '1px solid rgba(248,113,113,0.35)', background: 'rgba(248,113,113,0.10)', color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '50px 0', color: T.textSub }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Chargement des alertes...</div>
          </div>
        ) : pairedItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '58px 18px', color: T.textSub, border: `1px dashed ${T.border}`, borderRadius: 24, background: 'rgba(255,255,255,0.02)' }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: T.text }}>Aucune alerte active</div>
            <div style={{ fontSize: 13, marginTop: 8 }}>Toutes les zones sont stables pour le moment.</div>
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

