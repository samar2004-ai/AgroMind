/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveData } from '../../hooks/useLiveData';
import { useNotifications } from '../../hooks/useNotifications';
import { computeHealthScore } from '../../utils/sensorHelpers';
import { API_URL } from '../../config/api';
import { getAuthHeaders } from '../../utils/authToken';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import Toast from '../../components/widgets/Toast';
import FarmMap from '../../components/map/FarmMap';
import SmartFarmLogo from '../Smartfarmlogo';
import { MultiLineCurve } from '../../components/charts/Charts';
import { COLORS } from './constants';
import { Card, Label, Pill, ScoreRing, GoldLogo } from './components';

const C = COLORS;

// JURY-FUNC: Orchestre la logique metier pour: to number.
const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const LIVE_SIGNAL_MS = 5 * 60 * 1000;
const SENSOR_KEYS = ['temperature', 'humiditeAir', 'humiditeSol', 'soilTemperature', 'soilEC', 'luminosite', 'qualiteAir', 'ppm'];

const hasRealSensorData = (data) =>
  SENSOR_KEYS.some((key) => data?.[key] != null && Number.isFinite(Number(data[key])) && Number(data[key]) !== 0);

// JURY-FUNC: Transforme/formate les donnees pour: format date.
const formatDate = (value) => {
  if (!value) return '--';
  try {
    return new Date(value).toLocaleString('fr-FR');
  } catch {
    return String(value);
  }
};

// JURY-FUNC: Orchestre la logique metier pour: dashboard.
export default function Dashboard() {
  const navigate = useNavigate();
  const [selectedZoneId, setSelectedZoneId] = useState('general');
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const { toasts, notify } = useNotifications();
  const [adminOverview, setAdminOverview] = useState(null);
  const [recentRegistrations, setRecentRegistrations] = useState([]);
  const [pendingRegistrationsTotal, setPendingRegistrationsTotal] = useState(0);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [registrationsError, setRegistrationsError] = useState('');
  const [farmerZoneNodeHealth, setFarmerZoneNodeHealth] = useState([]);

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

  const zoneNameById = useMemo(() => {
    const map = new Map();
    liveZones.forEach((zone, index) => {
      const zoneId = Number(zone?.id);
      if (!Number.isInteger(zoneId) || zoneId <= 0) return;
      const zoneLabel = String(zone?.name || `Zone ${String.fromCharCode(65 + index)}`).trim();
      map.set(zoneId, zoneLabel || `Zone ${zoneId}`);
    });
    return map;
  }, [liveZones]);
  const liveZonesRef = useRef(liveZones);
  const zoneNameByIdRef = useRef(zoneNameById);

  useEffect(() => {
    liveZonesRef.current = liveZones;
    zoneNameByIdRef.current = zoneNameById;
  }, [liveZones, zoneNameById]);

  useEffect(() => {
    if (!liveZones.length) return;
    if (selectedZoneId != null && liveZones.some((zone) => String(zone.id) === String(selectedZoneId))) return;
    if (selectedZoneId === 'general') return;
    setSelectedZoneId('general');
  }, [liveZones, selectedZoneId]);

  useEffect(() => {
    if (!isAdmin) {
      setAdminOverview(null);
      return undefined;
    }

    // JURY-FUNC: Recupere les donnees pour: fetch admin overview.
    const fetchAdminOverview = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const res = await fetch(`${API_URL}/api/nodes/admin/overview`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        setAdminOverview(data || null);
      } catch (err) {
        console.error('Erreur chargement overview admin:', err);
      }
    };

    fetchAdminOverview();
    const interval = window.setInterval(fetchAdminOverview, 8000);
    return () => window.clearInterval(interval);
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      setFarmerZoneNodeHealth([]);
      return undefined;
    }

    // JURY-FUNC: Recupere les donnees pour: fetch farmer node health.
    const fetchFarmerNodeHealth = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const currentZones = Array.isArray(liveZonesRef.current) ? liveZonesRef.current : [];
        const currentZoneNames = zoneNameByIdRef.current instanceof Map ? zoneNameByIdRef.current : new Map();
        const res = await fetch(`${API_URL}/api/nodes/health-summary`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) return;

        const data = await res.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        const grouped = new Map();

        items.forEach((item) => {
          const zoneId = Number(item?.zone_id);
          if (!Number.isInteger(zoneId) || zoneId <= 0) return;
          const zoneName = String(item?.zone_name || currentZoneNames.get(zoneId) || `Zone ${zoneId}`).trim();
          if (!grouped.has(zoneId)) {
            grouped.set(zoneId, {
              zoneId,
              zoneName: zoneName || `Zone ${zoneId}`,
              total: 0,
              online: 0,
              offline: 0,
            });
          }
          const entry = grouped.get(zoneId);
          entry.total += 1;
          if (Boolean(item?.is_online)) entry.online += 1;
        });

        currentZones.forEach((zone, index) => {
          const zoneId = Number(zone?.id);
          if (!Number.isInteger(zoneId) || zoneId <= 0) return;
          if (grouped.has(zoneId)) return;
          grouped.set(zoneId, {
            zoneId,
            zoneName: String(zone?.name || `Zone ${String.fromCharCode(65 + index)}`).trim() || `Zone ${zoneId}`,
            total: 0,
            online: 0,
            offline: 0,
          });
        });

        const rows = Array.from(grouped.values())
          .map((row) => ({
            ...row,
            offline: Math.max(row.total - row.online, 0),
          }))
          .sort((a, b) => a.zoneName.localeCompare(b.zoneName, 'fr', { numeric: true, sensitivity: 'base' }));

        setFarmerZoneNodeHealth(rows);
      } catch (err) {
        console.error('Erreur chargement sante noeuds (farmer):', err);
      }
    };

    fetchFarmerNodeHealth();
    const interval = window.setInterval(fetchFarmerNodeHealth, 12000);
    return () => window.clearInterval(interval);
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      setRecentRegistrations([]);
      setPendingRegistrationsTotal(0);
      setRegistrationsError('');
      return undefined;
    }

    // JURY-FUNC: Recupere les donnees pour: fetch recent registrations.
    const fetchRecentRegistrations = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      setRegistrationsLoading(true);
      setRegistrationsError('');
      try {
        const statusQuery = 'pending_review';
        const res = await fetch(
          `${API_URL}/api/auth/registrations?status=${encodeURIComponent(statusQuery)}`,
          { headers: authHeaders }
        );
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) {
          setRegistrationsError('Impossible de charger les inscriptions.');
          return;
        }
        const data = await res.json();
        const safeItems = (Array.isArray(data) ? data : []).sort(
          (a, b) => new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime()
        );
        setPendingRegistrationsTotal(safeItems.length);
        setRecentRegistrations(safeItems.slice(0, 10));
      } catch (err) {
        console.error('Erreur chargement inscriptions admin:', err);
        setRegistrationsError('Erreur de chargement des inscriptions.');
      } finally {
        setRegistrationsLoading(false);
      }
    };

    fetchRecentRegistrations();
    const interval = window.setInterval(fetchRecentRegistrations, 12000);
    return () => window.clearInterval(interval);
  }, [isAdmin]);

  const isGeneralView = selectedZoneId === 'general';
  const activeZone = isGeneralView
    ? null
    : liveZones.find((zone) => String(zone.id) === String(selectedZoneId)) ?? null;
  const zoneData = activeZone?.capteurs ?? {};
  const zoneLastMeasurementMs = Number(zoneData.timestampMs);
  const activeZoneHasSignal =
    !isGeneralView &&
    hasRealSensorData(zoneData) &&
    Number.isFinite(zoneLastMeasurementMs) &&
    Date.now() - zoneLastMeasurementMs < LIVE_SIGNAL_MS;
  const viewHasSignal = isGeneralView ? isOnline : activeZoneHasSignal;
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

  const zoneHealthScore = !viewHasSignal
    ? null
    : isGeneralView
      ? globalHealthScore
      : Number.isFinite(Number(activeZone?.healthScore))
        ? Number(activeZone.healthScore)
        : null;
  const zoneHealthStatus = !viewHasSignal
    ? 'Pas de signal'
    : isGeneralView
      ? globalHealthStatus
      : String(
      activeZone?.aiStatus
      || (zoneHealthScore >= 80 ? 'NORMAL' : zoneHealthScore >= 50 ? 'WARNING' : 'CRITICAL')
    ).toUpperCase();

  const farmerZoneNodeRows = useMemo(
    () => (Array.isArray(farmerZoneNodeHealth) ? farmerZoneNodeHealth : []),
    [farmerZoneNodeHealth]
  );
  const farmerNodesTotal = useMemo(
    () => farmerZoneNodeRows.reduce((sum, row) => sum + (Number(row?.total) || 0), 0),
    [farmerZoneNodeRows]
  );
  const farmerNodesOnline = useMemo(
    () => farmerZoneNodeRows.reduce((sum, row) => sum + (Number(row?.online) || 0), 0),
    [farmerZoneNodeRows]
  );


  // Prefer zone-specific measurements (zoneData) over global `current` values.
  // JURY-FUNC: Transforme/formate les donnees pour: format metric.
  const formatMetric = (v, digits = 0) => (v != null && Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : '--');
  const metricSource = isGeneralView ? current : (activeZoneHasSignal ? zoneData : null);

  const metrics = {
    temperature: toNumber(metricSource?.temperature, null),
    humiditeAir: toNumber(metricSource?.humiditeAir ?? metricSource?.humidity, null),
    humiditeSol: toNumber(metricSource?.humiditeSol ?? metricSource?.soilHumidity, null),
    soilTemperature: toNumber(metricSource?.soilTemperature, null),
    soilEC: toNumber(metricSource?.soilEC, null),
    luminosite: toNumber(metricSource?.luminosite ?? metricSource?.light, null),
    qualiteAir: toNumber(metricSource?.qualiteAir ?? metricSource?.airQualityPPM ?? metricSource?.co2PPM ?? metricSource?.airQuality, null),
    ppm: toNumber(metricSource?.ppm ?? metricSource?.gasPPM ?? metricSource?.airGasPPM, null),
  };
  const chartHistory = useMemo(
    () =>
      viewHasSignal
        ? history.filter((h) =>
            isGeneralView
              ? String(h.zoneId) === 'global'
              : String(h.zoneId) === String(activeZone?.id)
          )
        : [],
    [history, isGeneralView, activeZone?.id, viewHasSignal]
  );
  const hasAirQualityData =
    [metrics.qualiteAir, metrics.ppm].some((value) => Number.isFinite(Number(value)) && Number(value) > 0) ||
    chartHistory.some((row) => [row?.qualiteAir, row?.ppm].some((value) => Number.isFinite(Number(value)) && Number(value) > 0));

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
        { dataKey: 'soilEC', label: 'EC', color: C.gold, value: formatMetric(metrics.soilEC, 2), unit: 'mS', yAxis: 'right' },
      ],
    },
    {
      title: 'Lumiere',
      icon: null,
      lines: [{ dataKey: 'luminosite', label: 'Intensite', color: C.gold, value: (metrics.luminosite != null ? (Number(metrics.luminosite) / 1000).toFixed(1) : '--'), unit: 'klux' }],
    },
    hasAirQualityData
      ? {
          title: 'Qualite de l air',
          icon: null,
          lines: [
            { dataKey: 'qualiteAir', label: 'CO2', color: '#6EE7B7', value: formatMetric(metrics.qualiteAir, 0), unit: 'ppm' },
            { dataKey: 'ppm', label: 'Gaz', color: C.green, value: formatMetric(metrics.ppm, 0), unit: 'ppm' },
          ],
        }
      : null,
  ].filter(Boolean);

  const farmName = isAdmin ? 'Administration AgroMind' : (user?.farmName || 'Ferme AgroMind');
  const adminKpis = adminOverview?.kpis || null;
  const adminFarmMarkers = useMemo(
    () => (Array.isArray(adminOverview?.farms_map) ? adminOverview.farms_map : []),
    [adminOverview]
  );
  const adminMapCenter = [33.886917, 9.537499];
  const adminMapBounds = [
    [30.0, 7.0],
    [37.8, 12.5],
  ];
  const adminFarmMarkersWithOffset = useMemo(() => {
    const buckets = new Map();
    const farms = adminFarmMarkers.filter(
      (farm) => Number.isFinite(Number(farm?.gps_lat)) && Number.isFinite(Number(farm?.gps_lng))
    );

    farms.forEach((farm) => {
      const lat = Number(farm.gps_lat);
      const lng = Number(farm.gps_lng);
      // Group very close farms (~11m precision) to avoid visual overlap.
      const key = `${lat.toFixed(4)}|${lng.toFixed(4)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(farm);
    });

    const out = [];
    buckets.forEach((group) => {
      const baseLat = Number(group[0].gps_lat);
      const baseLng = Number(group[0].gps_lng);
      const count = group.length;
      const radiusDeg = 0.00035;

      group.forEach((farm, idx) => {
        if (count === 1) {
          out.push({ ...farm, marker_lat: baseLat, marker_lng: baseLng, overlap_count: 1 });
          return;
        }
        const angle = (2 * Math.PI * idx) / count;
        out.push({
          ...farm,
          marker_lat: baseLat + Math.sin(angle) * radiusDeg,
          marker_lng: baseLng + Math.cos(angle) * radiusDeg,
          overlap_count: count,
        });
      });
    });

    return out;
  }, [adminFarmMarkers]);
  const openFarmNodesFromMap = useCallback(
    (farm, offlineOnly = false) => {
      const params = new URLSearchParams();
      params.set('section', 'nodes');
      if (farm?.farmer_id) params.set('farmerId', String(farm.farmer_id));
      if (farm?.farm_id) params.set('farmId', String(farm.farm_id));
      if (farm?.farmer_name) params.set('farmer', String(farm.farmer_name));
      if (farm?.farm_name) params.set('farm', String(farm.farm_name));
      if (offlineOnly) params.set('offlineOnly', '1');
      navigate(`/nodes?${params.toString()}`);
    },
    [navigate]
  );
  const openRegistrationRequest = useCallback(
    (item) => {
      if (!item?.id) return;
      navigate(`/admin/registrations?registrationId=${encodeURIComponent(String(item.id))}`);
    },
    [navigate]
  );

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
        .admin-map-inscriptions-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 16px;
          align-items: stretch;
        }
        .admin-map-card-body {
          padding: 12px;
          display: flex;
          flex: 1;
        }
        .admin-map-frame {
          width: 100%;
          height: 100%;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid rgba(255,255,255,0.10);
        }
        @media (max-width: 1180px) {
          .admin-map-inscriptions-grid { grid-template-columns: 1fr; }
          .admin-map-frame { min-height: 380px; }
        }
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
            <div style={{ fontSize: 21, fontWeight: 800, color: C.text, whiteSpace: 'nowrap', letterSpacing: '0.01em' }}>Cockpit AgroMind</div>
            <div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>{farmName}</div>
          </div>
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {!isAdmin ? (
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
              {connected ? `Connecte (${current?.time || 'Direct'})` : 'Hors ligne'}
            </Pill>
          ) : null}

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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <Label style={{ marginBottom: 10 }}>Vue d ensemble admin</Label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
                {[
                  { label: 'Total agriculteurs', value: adminKpis ? (adminKpis.total_farmers ?? 0) : '--', color: '#60A5FA' },
                  { label: 'Noeuds actifs', value: adminKpis ? (adminKpis.active_nodes ?? 0) : '--', color: C.green },
                  {
                    label: 'Pannes critiques',
                    value: adminKpis ? (adminKpis.technical_issues ?? 0) : '--',
                    sub:
                      adminKpis
                        ? (Number(adminKpis.nodes_offline || 0) > 0
                          ? `${adminKpis.nodes_offline} noeud(s) hors ligne`
                          : 'Aucun noeud hors ligne')
                        : '',
                    color:
                      !adminKpis ? C.warn : Number(adminKpis.technical_issues || 0) > 0 ? C.danger : C.green,
                  },
                ].map((item) => (
                  <Card key={item.label} style={{ padding: '14px 16px' }}>
                    <div style={{ fontSize: 11, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>
                      {item.label}
                    </div>
                    <div style={{ marginTop: 8, fontSize: 28, lineHeight: 1, fontWeight: 900, color: item.color }}>
                      {item.value}
                    </div>
                    {item.sub ? (
                      <div style={{ marginTop: 6, color: C.textSub, fontSize: 12, fontWeight: 700 }}>{item.sub}</div>
                    ) : null}
                  </Card>
                ))}
              </div>
            </div>

            <div className="admin-map-inscriptions-grid">
              <Card style={{ padding: 0, overflow: 'hidden', minHeight: 560, display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '12px 14px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>Carte globale</div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    {[
                      { label: 'OK', color: C.green },
                      { label: 'Sans donnees', color: '#9CA3AF' },
                      { label: 'Probleme technique', color: C.danger },
                    ].map((legend) => (
                      <div key={legend.label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: legend.color, display: 'inline-block' }} />
                        <span style={{ color: C.textMuted, fontSize: 11 }}>{legend.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="admin-map-card-body">
                  <div className="admin-map-frame">
                    <MapContainer
                      center={adminMapCenter}
                      zoom={7}
                      minZoom={6}
                      maxZoom={11}
                      maxBounds={adminMapBounds}
                      maxBoundsViscosity={0.7}
                      style={{ width: '100%', height: '100%' }}
                      scrollWheelZoom
                    >
                      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution=" OpenStreetMap" />
                      {adminFarmMarkersWithOffset.map((farm) => {
                        const hasNoData = Number(farm?.nodes_total || 0) === 0;
                        const hasIssue =
                          hasNoData ||
                          Number(farm?.nodes_offline || 0) > 0 ||
                          Number(farm?.technical_issues || 0) > 0;
                        const markerColor = farm?.status_color || (hasIssue ? C.danger : hasNoData ? '#9CA3AF' : C.green);
                        const radius = farm.overlap_count > 1 ? 9 : 8;
                        return (
                          <CircleMarker
                            key={`farm-${farm.farm_id}-${farm.marker_lat}-${farm.marker_lng}`}
                            center={[farm.marker_lat, farm.marker_lng]}
                            radius={radius}
                            pathOptions={{
                              color: markerColor,
                              fillColor: markerColor,
                              fillOpacity: 0.84,
                              weight: 2,
                            }}
                          >
                            <Popup
                              autoPan
                              autoPanPadding={[28, 28]}
                              autoPanPaddingTopLeft={[40, 40]}
                              autoPanPaddingBottomRight={[40, 40]}
                              maxWidth={320}
                              minWidth={230}
                              offset={[0, -8]}
                            >
                              <div style={{ minWidth: 220, maxWidth: 280 }}>
                                <div style={{ fontWeight: 800, marginBottom: 6 }}>
                                  {farm.farm_name || 'Ferme'}
                                </div>
                                <div style={{ display: 'grid', gap: 8 }}>
                                  <div style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.10)', background: 'rgba(0,0,0,0.03)' }}>
                                    <div style={{ fontSize: 13, marginTop: 2, lineHeight: 1.35 }}>Responsable: {farm.farmer_name}</div>
                                    <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.35 }}>
                                      Noeuds: {farm.nodes_online}/{farm.nodes_total} actifs - {farm.nodes_offline || 0} hors ligne
                                    </div>
                                    {farm.overlap_count > 1 && !hasNoData ? (
                                      <div style={{ fontSize: 10, marginTop: 4, color: C.textMuted }}>
                                        {farm.overlap_count} fermes partagent presque la meme position.
                                      </div>
                                    ) : null}
                                    <button
                                      onClick={() => openFarmNodesFromMap(farm, hasIssue && !hasNoData)}
                                      style={{
                                        marginTop: 6,
                                        border: `1px solid ${hasIssue ? 'rgba(248,113,113,0.45)' : 'rgba(74,222,128,0.45)'}`,
                                        background: hasIssue ? 'rgba(248,113,113,0.12)' : 'rgba(74,222,128,0.12)',
                                        color: hasIssue ? '#FCA5A5' : '#86EFAC',
                                        borderRadius: 8,
                                        padding: '7px 11px',
                                        cursor: 'pointer',
                                        fontSize: 12,
                                        fontWeight: 700,
                                      }}
                                    >
                                      {hasNoData
                                        ? 'Aucun noeud'
                                        : hasIssue
                                          ? 'Ouvrir pannes'
                                          : 'Ouvrir noeuds'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </Popup>
                          </CircleMarker>
                        );
                      })}
                    </MapContainer>
                  </div>
                </div>
                {adminFarmMarkersWithOffset.length === 0 ? (
                  <div style={{ padding: '10px 12px', color: C.textSub, fontSize: 12 }}>
                    Aucune ferme avec coordonnees GPS pour afficher les markers.
                  </div>
                ) : null}
              </Card>

              <Card style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 560 }}>
                <div style={{ padding: '12px 14px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>Demandes d inscription</div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#fbbf24',
                      border: '1px solid rgba(251,191,36,0.45)',
                      background: 'rgba(251,191,36,0.12)',
                      borderRadius: 999,
                      padding: '3px 10px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {pendingRegistrationsTotal} en attente
                  </span>
                </div>

                <div style={{ padding: 12, display: 'grid', gap: 8, flex: 1 }}>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                      flex: 1,
                      overflowY: 'auto',
                      paddingRight: 2,
                      alignItems: 'stretch',
                      justifyContent: 'flex-start',
                    }}
                  >
                    {registrationsLoading ? (
                      <div style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', color: C.textSub, fontSize: 12 }}>
                        Chargement des inscriptions...
                      </div>
                    ) : null}
                    {registrationsError ? (
                      <div style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(248,113,113,0.35)', background: 'rgba(248,113,113,0.09)', color: '#fca5a5', fontSize: 12 }}>
                        {registrationsError}
                      </div>
                    ) : null}
                    {!registrationsLoading && !registrationsError && recentRegistrations.length === 0 ? (
                      <div style={{ padding: '10px 11px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', color: C.textSub, fontSize: 12 }}>
                        Aucune nouvelle demande d inscription.
                      </div>
                    ) : null}
                    {recentRegistrations.map((item) => {
                      return (
                        <button
                          key={`reg-${item.id}`}
                          onClick={() => openRegistrationRequest(item)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '12px 12px',
                            borderRadius: 12,
                            border: '1px solid rgba(251,191,36,0.26)',
                            background: 'rgba(255,255,255,0.02)',
                            display: 'grid',
                            gap: 9,
                            cursor: 'pointer',
                            boxShadow: 'inset 2px 0 0 rgba(251,191,36,0.68)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                            <div style={{ display: 'grid', gap: 2 }}>
                              <div style={{ fontSize: 15, fontWeight: 900, color: C.text, lineHeight: 1.15 }}>
                                Demande d'inscription de {item.first_name} {item.last_name} - {item.farm_name || 'Ferme non precisee'}
                              </div>
                              <div style={{ fontSize: 11, color: C.textSub, fontWeight: 700 }}>
                                Cliquer pour ouvrir la demande
                              </div>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                              gap: 8,
                              alignItems: 'start',
                            }}
                          >
                            <div style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 8, padding: '7px 8px', background: 'rgba(255,255,255,0.02)' }}>
                              <div style={{ fontSize: 10, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>Ferme</div>
                              <div style={{ marginTop: 3, fontSize: 12, color: C.text, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.farm_name || 'Non precisee'}
                              </div>
                            </div>
                            <div style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 8, padding: '7px 8px', background: 'rgba(255,255,255,0.02)' }}>
                              <div style={{ fontSize: 10, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>Email</div>
                              <div style={{ marginTop: 3, fontSize: 12, color: C.textSub, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.email || '--'}
                              </div>
                            </div>
                            <div style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 8, padding: '7px 8px', background: 'rgba(255,255,255,0.02)' }}>
                              <div style={{ fontSize: 10, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800 }}>Cree le</div>
                              <div style={{ marginTop: 3, fontSize: 12, color: C.text, fontWeight: 700 }}>
                                {formatDate(item.created_at)}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            </div>

          </div>
        ) : null}

        {!isAdmin ? (
        <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 16 }}>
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
              {metrics.temperature != null ? 'Direct' : '--'}
            </div>
          </Card>

          <Card style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>Statut Capteurs</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>
              {farmerNodesTotal > 0
                ? `${farmerNodesOnline} / ${farmerNodesTotal} noeuds en ligne`
                : (connected ? `Collecte en cours... (Derniere : ${current?.time})` : 'En attente de connexion ESP32...')}
            </div>
            <div style={{ fontSize: 12, color: C.textSub, marginTop: 6 }}>
              {farmerNodesTotal > 0
                ? `Hors ligne: ${Math.max(farmerNodesTotal - farmerNodesOnline, 0)}`
                : 'Aucun noeud installe'}
            </div>
          </Card>

          <Card style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
            <ScoreRing value={zoneHealthScore} size={56} stroke={5} />
            <div>
              <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 2 }}>
                {isGeneralView ? 'Sante globale ferme' : 'Sante zone selectionnee'}
              </div>
              <div style={{ fontSize: 20, fontWeight: 900, color: !viewHasSignal ? '#9CA3AF' : zoneHealthStatus === 'NORMAL' ? C.green : zoneHealthStatus === 'WARNING' ? C.warn : C.danger }}>
                {viewHasSignal ? `${zoneHealthStatus} (${zoneHealthScore}/100)` : 'Pas de signal'}
              </div>
              <div style={{ fontSize: 12, color: C.textSub, marginTop: 4 }}>
                {isOnline ? `Global ferme: ${globalHealthStatus} (${globalHealthScore}/100)` : 'Global ferme: Aucune donnee'}
              </div>
            </div>
          </Card>
        </div>

        <Card style={{ padding: '14px 16px', marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Etat des noeuds par zone
            </div>
            <div style={{ fontSize: 11, color: C.textSub }}>
              {farmerZoneNodeRows.reduce((sum, row) => sum + (row?.total || 0), 0)} noeud(s)
            </div>
          </div>

          {!farmerZoneNodeRows.length ? (
            <div style={{ fontSize: 12, color: C.textSub }}>Aucun noeud installe pour le moment.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              {farmerZoneNodeRows.map((row) => {
                const isCurrentZone = !isGeneralView && String(row.zoneId) === String(activeZone?.id);
                return (
                  <div
                    key={`zone-node-health-${row.zoneId}`}
                    style={{
                      borderRadius: 10,
                      border: `1px solid ${isCurrentZone ? C.gold : C.cardBorder}`,
                      background: isCurrentZone ? 'rgba(201,168,76,0.08)' : 'rgba(255,255,255,0.02)',
                      padding: '9px 10px',
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800, color: C.text }}>{row.zoneName}</div>
                    <div style={{ fontSize: 12, color: '#86EFAC', fontWeight: 700 }}>
                      {row.online} en ligne
                    </div>
                    <div style={{ fontSize: 12, color: row.offline > 0 ? '#FCA5A5' : C.textMuted, fontWeight: 700 }}>
                      {row.offline} hors ligne
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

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
                Vue generale
              </button>
              {liveZones.map((zone) => {
                const zoneHasData = hasRealSensorData(zone.capteurs);
                return (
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
                    {zoneHasData && Number.isFinite(Number(zone.healthScore)) ? (
                      <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 800, color: zone.aiColor || C.textSub }}>
                        {Math.round(Number(zone.healthScore))} {String(zone.aiStatus || '').toUpperCase()}
                      </span>
                    ) : (
                      <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 800, color: '#9CA3AF' }}>
                        Pas de signal
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {!liveZones.length ? (
            <Card style={{ padding: 16, marginBottom: 12 }}>
              <div style={{ color: C.textSub }}>
                Aucune zone configuree. <Link to="/settings" style={{ color: C.accent }}>Aller aux parametres ferme</Link>
              </div>
            </Card>
          ) : null}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16, minHeight: 280, paddingBottom: 20 }}>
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
                  <MultiLineCurve
                    data={chartHistory}
                    lines={card.lines}
                    height="100%"
                  />
                </div>
              </Card>
            ))}
          </div>
        </div>
        </>
        ) : null}
      </div>
    </div>
  );
}



