import { useCallback, useMemo, useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { useLiveData } from '../../hooks/useLiveData';
import { useNotifications } from '../../hooks/useNotifications';
import { computeHealthScore } from '../../utils/sensorHelpers';
import { API_URL } from '../../config/api';
import { getAuthHeaders } from '../../utils/authToken';
import Toast from '../../components/widgets/Toast';
import FarmMap from '../../components/map/FarmMap';
import SmartFarmLogo from '../Smartfarmlogo';
import { MultiLineCurve } from '../../components/charts/Charts';
import { COLORS } from './constants';
import { Card, Label, Pill, ScoreRing, GoldLogo } from './components';

const C = COLORS;

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default function Dashboard() {
  const [selectedZoneId, setSelectedZoneId] = useState('general');
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const { toasts, notify } = useNotifications();
  const [adminTechKpis, setAdminTechKpis] = useState(null);

  const handleNewAlert = useCallback(
    (alert) => {
      if (alert.type === 'danger' || alert.type === 'warning') {
        notify(alert);
      }
    },
    [notify]
  );

  const { history, current, zones, alerts, connected, lastMeasurementTime } = useLiveData(handleNewAlert);
  const health = current ? computeHealthScore(current, zones) : null;
  const isOnline = Boolean(lastMeasurementTime && Date.now() - new Date(lastMeasurementTime).getTime() < 5 * 60 * 1000);

  const liveZones = useMemo(
    () =>
      zones.length
        ? zones.map((zone, index) => {
            const aiStatus = String(zone.aiStatus || '').toUpperCase();
            const aiColor =
              aiStatus === 'CRITICAL'
                ? C.danger
                : aiStatus === 'WARNING'
                  ? C.warn
                  : C.green;

            return ({
            ...zone,
            // Map numeric zone IDs (1,2,3) to friendly labels (Zone A, Zone B, ...)
            name:
              zone.name ||
              `Zone ${String.fromCharCode(64 + (Number(zone.id) || index + 1))}`,
            label:
              zone.name ||
              `Zone ${String.fromCharCode(64 + (Number(zone.id) || index + 1))}`,
            color: aiColor,
            coords: Array.isArray(zone.coords) ? zone.coords : null,
            });
          })
        : [],
    [zones]
  );

  useEffect(() => {
    if (!liveZones.length) return;
    if (selectedZoneId != null && liveZones.some((zone) => String(zone.id) === String(selectedZoneId))) return;
    if (selectedZoneId === 'general') return;
    setSelectedZoneId('general');
  }, [liveZones, selectedZoneId]);

  useEffect(() => {
    if (!isAdmin) {
      setAdminTechKpis(null);
      return undefined;
    }

    const fetchAdminTechKpis = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const res = await fetch(`${API_URL}/api/nodes/health-summary`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        setAdminTechKpis(data || null);
      } catch (err) {
        console.error('Erreur chargement KPIs admin:', err);
      }
    };

    fetchAdminTechKpis();
    const interval = window.setInterval(fetchAdminTechKpis, 8000);
    return () => window.clearInterval(interval);
  }, [isAdmin]);

  const isGeneralView = selectedZoneId === 'general';
  const activeZone = isGeneralView
    ? null
    : liveZones.find((zone) => String(zone.id) === String(selectedZoneId)) ?? null;
  const zoneData = activeZone?.capteurs ?? {};
  const zoneScores = liveZones
    .map((zone) => Number(zone.healthScore))
    .filter((score) => Number.isFinite(score));
  const globalHealthScore = zoneScores.length
    ? Math.round(zoneScores.reduce((sum, score) => sum + score, 0) / zoneScores.length)
    : health;
  const hasCriticalZone = liveZones.some(
    (zone) => String(zone.aiStatus || '').toUpperCase() === 'CRITICAL' || zone.status === 'danger'
  );
  const globalHealthStatus = !isOnline
    ? 'Aucune donnee'
    : hasCriticalZone
      ? 'CRITICAL'
      : globalHealthScore >= 80
        ? 'NORMAL'
        : globalHealthScore >= 50
          ? 'WARNING'
          : 'CRITICAL';

  const zoneHealthScore = !isOnline
    ? null
    : isGeneralView
      ? globalHealthScore
      : Number.isFinite(Number(activeZone?.healthScore))
        ? Number(activeZone.healthScore)
        : health;
  const zoneHealthStatus = !isOnline
    ? 'Aucune donnee'
    : isGeneralView
      ? globalHealthStatus
      : String(
      activeZone?.aiStatus
      || (zoneHealthScore >= 80 ? 'NORMAL' : zoneHealthScore >= 50 ? 'WARNING' : 'CRITICAL')
    ).toUpperCase();


  // Prefer zone-specific measurements (zoneData) over global `current` values.
  const formatMetric = (v, digits = 0) => (v != null && Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : '--');

  const metrics = {
    temperature: toNumber((isGeneralView ? null : zoneData.temperature) ?? current?.temperature, null),
    humiditeAir: toNumber((isGeneralView ? null : (zoneData.humiditeAir ?? zoneData.humidity)) ?? current?.humiditeAir, null),
    humiditeSol: toNumber((isGeneralView ? null : (zoneData.humiditeSol ?? zoneData.soilHumidity)) ?? current?.humiditeSol, null),
    soilTemperature: toNumber((isGeneralView ? null : zoneData.soilTemperature) ?? current?.soilTemperature, null),
    soilEC: toNumber((isGeneralView ? null : zoneData.soilEC) ?? current?.soilEC, null),
    luminosite: toNumber((isGeneralView ? null : (zoneData.luminosite ?? zoneData.light)) ?? current?.luminosite, null),
    qualiteAir: toNumber((isGeneralView ? null : (zoneData.qualiteAir ?? zoneData.airQuality)) ?? current?.qualiteAir, null),
    ppm: toNumber((isGeneralView ? null : (zoneData.ppm ?? zoneData.airQualityPPM)) ?? current?.ppm, null),
  };

  const summaryCards = [
    {
      title: 'Air et climat',
      icon: null,
      lines: [
        { dataKey: 'temperature', label: 'Temp. air', color: C.warn, value: formatMetric(metrics.temperature, 1), unit: 'C' },
        { dataKey: 'humiditeAir', label: 'Hum. air', color: C.info, value: formatMetric(metrics.humiditeAir, 0), unit: '%' },
      ],
    },
    {
      title: 'Sol',
      icon: null,
      lines: [
        { dataKey: 'soilTemperature', label: 'Temp. sol', color: C.warn, value: formatMetric(metrics.soilTemperature, 1), unit: 'C' },
        { dataKey: 'humiditeSol', label: 'Hum. sol', color: C.green, value: formatMetric(metrics.humiditeSol, 0), unit: '%' },
        { dataKey: 'soilEC', label: 'EC', color: C.gold, value: formatMetric(metrics.soilEC, 2), unit: 'mS' },
      ],
    },
    {
      title: 'Lumiere',
      icon: '☀',
      lines: [{ dataKey: 'luminosite', label: 'Intensite', color: C.gold, value: (metrics.luminosite != null ? (Number(metrics.luminosite) / 1000).toFixed(1) : '--'), unit: 'klux' }],
    },
    {
      title: 'Qualite de l air',
      icon: '⚗',
      lines: [
        { dataKey: 'qualiteAir', label: 'CO2', color: '#6EE7B7', value: formatMetric(metrics.qualiteAir, 0), unit: 'ppm' },
        { dataKey: 'ppm', label: 'Gaz', color: C.green, value: formatMetric(metrics.ppm, 0), unit: 'ppm' },
      ],
    },
  ];

  const farmName = user?.farmName || 'Ferme AgroMind';
  return (
    <div
      style={{
        background: 'radial-gradient(circle at 50% 0%, rgba(201,168,76,0.12) 0%, rgba(10,20,13,0.95) 45%, #050b07 100%)',
        color: C.text,
        minHeight: '100vh',
        fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        <div style={{ position: 'absolute', top: '4%', right: '4%', opacity: 0.05, transform: 'rotate(16deg)' }}>
          <GoldLogo size={180} />
        </div>
        <div style={{ position: 'absolute', bottom: '6%', left: '2%', opacity: 0.04, transform: 'rotate(-12deg)' }}>
          <GoldLogo size={150} />
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.3} }
        .leaflet-container { border-radius: 10px !important; }
        .leaflet-tooltip { background: transparent !important; border: none !important; box-shadow: none !important; padding: 0 !important; }
        .leaflet-tooltip-top::before, .leaflet-tooltip::before { display: none !important; }
      `}</style>

      <Toast toasts={toasts} />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: '1px solid rgba(74,222,128,0.08)',
          background: 'rgba(3,7,3,0.65)',
          backdropFilter: 'blur(14px)',
          zIndex: 10,
          flexShrink: 0,
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <SmartFarmLogo size={28} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 20, fontWeight: 900, color: C.text, whiteSpace: 'nowrap', textTransform: 'uppercase' }}>Dashboard</div>
            <div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>{farmName}</div>
          </div>
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Pill color={connected ? 'green' : 'danger'}>
            <span
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: connected ? C.green : C.danger,
                display: 'inline-block',
                animation: connected ? 'pulse 1.8s ease-in-out infinite' : 'none',
              }}
            />
            {connected ? `Connecte (${current?.time || 'Live'})` : 'Hors ligne'}
          </Pill>

          {alerts.length > 0 ? <Pill color="warn">{alerts.length} alertes</Pill> : null}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          padding: '16px 20px',
          overflowY: 'auto',
          overflowX: 'hidden',
          zIndex: 1,
        }}
      >
        {isAdmin ? (
          <div>
            <Label style={{ marginBottom: 10 }}>Supervision technique</Label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 12 }}>
              {[
                { label: 'Fermes', value: adminTechKpis?.total_farms ?? 0, color: '#60A5FA' },
                { label: 'Zones actives', value: adminTechKpis?.total_zones ?? 0, color: '#A78BFA' },
                { label: 'Nodes en ligne', value: adminTechKpis?.online_nodes ?? 0, color: C.green },
                { label: 'Nodes hors ligne', value: adminTechKpis?.offline_nodes ?? 0, color: C.danger },
                { label: 'Pannes techniques', value: adminTechKpis?.technical_issues ?? 0, color: C.warn },
              ].map((item) => (
                <Card key={item.label} style={{ padding: '14px 16px' }}>
                  <div style={{ fontSize: 11, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>
                    {item.label}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 28, lineHeight: 1, fontWeight: 900, color: item.color }}>
                    {item.value}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : null}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16 }}>
          <Card style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>Meteo</div>
              <div style={{ fontSize: 32, fontWeight: 900, color: C.text, lineHeight: 1 }}>
                {formatMetric(metrics.temperature, 1)}
                <span style={{ fontSize: 16, color: C.textMuted }}>C</span>
              </div>
              <div style={{ fontSize: 12, color: C.textSub, marginTop: 8 }}>
                {metrics.humiditeAir != null ? `Humidite air: ${formatMetric(metrics.humiditeAir, 0)}%` : 'Aucune donnee meteo capteur'}
              </div>
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: metrics.temperature != null ? C.green : C.textMuted }}>
              {metrics.temperature != null ? 'LIVE' : 'N/A'}
            </div>
          </Card>

          <Card style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>Statut Capteurs</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>
              {connected ? `Collecte en cours... (Derniere : ${current?.time})` : 'En attente de connexion ESP32...'}
            </div>
          </Card>

          <Card style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
            <ScoreRing value={zoneHealthScore} size={56} stroke={5} />
            <div>
              <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
                {isGeneralView ? 'Sante globale ferme' : 'Sante zone selectionnee'}
              </div>
              <div style={{ fontSize: 20, fontWeight: 900, color: !isOnline ? '#9CA3AF' : zoneHealthStatus === 'NORMAL' ? C.green : zoneHealthStatus === 'WARNING' ? C.warn : C.danger }}>
                {isOnline ? `${zoneHealthStatus} (${zoneHealthScore}/100)` : 'Aucune donnee (N/A)'}
              </div>
              <div style={{ fontSize: 12, color: C.textSub, marginTop: 4 }}>
                {isOnline ? `Global ferme: ${globalHealthStatus} (${globalHealthScore}/100)` : 'Global ferme: Aucune donnee (N/A)'}
              </div>
            </div>
          </Card>
        </div>

        <Card style={{ height: 350, padding: 0, position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              zIndex: 400,
              background: 'rgba(0,0,0,0.65)',
              padding: '6px 14px',
              borderRadius: 10,
              fontSize: 11,
              fontWeight: 800,
              color: '#fff',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255,255,255,0.08)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            Carte de la ferme
          </div>
          <FarmMap zones={liveZones} selectedId={isGeneralView ? null : (activeZone?.id ?? null)} onZoneClick={setSelectedZoneId} />
        </Card>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, gap: 12, flexWrap: 'wrap' }}>
            <Label style={{ margin: 0 }}>Zones et capteurs</Label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                key="general"
                onClick={() => setSelectedZoneId('general')}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  border: `1px solid ${isGeneralView ? C.gold : 'rgba(255,255,255,0.08)'}`,
                  background: isGeneralView ? 'rgba(201,168,76,0.12)' : 'rgba(255,255,255,0.03)',
                  color: isGeneralView ? C.accentLight ?? '#E8D080' : C.textSub,
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                General
              </button>
              {liveZones.map((zone) => (
                <button
                  key={zone.id}
                  onClick={() => setSelectedZoneId(zone.id)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 999,
                    border: `1px solid ${activeZone?.id === zone.id ? C.gold : 'rgba(255,255,255,0.08)'}`,
                    background: activeZone?.id === zone.id ? 'rgba(201,168,76,0.12)' : 'rgba(255,255,255,0.03)',
                    color: activeZone?.id === zone.id ? C.accentLight ?? '#E8D080' : C.textSub,
                    cursor: 'pointer',
                  }}
                >
                  <span>{zone.name || 'Zone'}</span>
                  {Number.isFinite(Number(zone.healthScore)) ? (
                    <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 800, color: zone.aiColor || C.textSub }}>
                      {Math.round(Number(zone.healthScore))} {String(zone.aiStatus || '').toUpperCase()}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
          {!liveZones.length ? (
            <Card style={{ padding: 16, marginBottom: 12 }}>
              <div style={{ color: C.textSub }}>
                Aucune zone configuree. <Link to="/settings" style={{ color: C.accent }}>Aller aux parametres ferme</Link>
              </div>
            </Card>
          ) : null}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, minHeight: 280, paddingBottom: 20 }}>
            {summaryCards.map((card) => (
              <Card key={card.title} style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div
                  style={{
                    padding: '16px 20px 10px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                    gap: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ fontSize: 16, color: C.textSub, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 8 }}>
                    {card.icon ? <span style={{ fontSize: 20 }}>{card.icon}</span> : null}
                    {card.title}
                  </div>

                  <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    {card.lines.map((line) => (
                      <div key={line.dataKey} style={{ display: 'flex', alignItems: 'baseline' }}>
                        <span style={{ fontSize: 11, color: C.textMuted, marginRight: 6 }}>{line.label}</span>
                        <span style={{ fontSize: 22, fontWeight: 900, color: line.color }}>{line.value}</span>
                        <span style={{ fontSize: 13, fontWeight: 700, color: line.color, marginLeft: 2, opacity: 0.8 }}>{line.unit}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ flex: 1, minHeight: 200, padding: '12px 16px 12px 10px' }}>
                  {/* Filter history to the active zone so curves reflect selected zone */}
                  <MultiLineCurve
                    data={history.filter((h) => (isGeneralView ? true : String(h.zoneId) === String(activeZone?.id)))}
                    lines={card.lines}
                    height="100%"
                  />
                </div>
              </Card>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}




