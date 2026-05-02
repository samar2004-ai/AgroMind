import { useState, useEffect } from 'react';
import { T } from '../../utils/helpers';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/api';
import { getAuthHeaders } from '../../utils/authToken';

const SENSOR_STATUS = {
  ok: { color: '#4ADE80', bg: '#4ADE8012', border: '#4ADE8025', label: 'Operationnel' },
  fault: { color: '#F87171', bg: '#EF444412', border: '#EF444428', label: 'En panne' },
  unknown: { color: '#94A3B8', bg: '#94A3B812', border: '#94A3B825', label: 'Hors ligne' },
};

export default function Nodes() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const [nodes, setNodes] = useState([]);
  const [zones, setZones] = useState({});
  const [nodeMetrics, setNodeMetrics] = useState({});
  const [adminSummary, setAdminSummary] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!user?.id) return;
    
    // Fetch all zones for the user to map zone IDs to names
    const fetchZonesAndNodes = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const farmsRes = await fetch(`${API_URL}/api/farms/user/${user.id}`, { headers: authHeaders });
        if (farmsRes.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!farmsRes.ok) return;
        const farms = await farmsRes.json();
        if (!farms.length) return;
        
        const farmId = farms[0].id;
        const zonesRes = await fetch(`${API_URL}/api/zones/farm/${farmId}`, { headers: authHeaders });
        const zonesData = await zonesRes.json();
        
        const zoneMap = {};
        zonesData.forEach(z => { zoneMap[z.id] = z.name || `Zone ${z.id}`; });
        setZones(zoneMap);

        const nodesRes = await fetch(`${API_URL}/api/nodes`, { headers: authHeaders });
        if (nodesRes.ok) {
          const nodesData = await nodesRes.json();
          // Filter nodes to only those belonging to user's zones
          const myNodes = nodesData.filter(n => zoneMap[n.zone_id] !== undefined);
          setNodes(myNodes);
          setSelected((prev) => prev || (myNodes.length > 0 ? myNodes[0].node_id : null));
        }
      } catch (err) {
        console.error('Error fetching nodes and zones:', err);
      }
    };
    
    fetchZonesAndNodes();
  }, [user?.id]);

  useEffect(() => {
    const fetchMetrics = async () => {
      const authHeaders = getAuthHeaders();
      if (!authHeaders.Authorization) return;
      try {
        const res = await fetch(`${API_URL}/api/measurements/latest_all_nodes`, { headers: authHeaders });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (res.ok) {
          const data = await res.json();
          const metricsMap = {};
          data.forEach(m => { metricsMap[m.node_id] = m; });
          setNodeMetrics(metricsMap);
        }
      } catch (err) {
        console.error('Error fetching node metrics:', err);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isAdmin) return undefined;

    const fetchAdminSummary = async () => {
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
        setAdminSummary(data || null);
      } catch (err) {
        console.error('Error fetching admin node summary:', err);
      }
    };

    fetchAdminSummary();
    const interval = setInterval(fetchAdminSummary, 8000);
    return () => clearInterval(interval);
  }, [isAdmin]);
  const node = nodes.find((item) => item.node_id === selected);
  const current = nodeMetrics[selected] || null;
  const online = nodes.filter((item) => item.status === 'active').length;
  const totalNodesDisplay = isAdmin ? (adminSummary?.total_nodes ?? 0) : nodes.length;
  const onlineNodesDisplay = isAdmin ? (adminSummary?.online_nodes ?? 0) : online;
  
  const metrics = [
    { label: 'Temperature air', source: 'DHT22', value: current ? `${current.temperature.toFixed(1)}C` : '-', color: '#F97316' },
    { label: 'Humidite air', source: 'DHT22', value: current ? `${current.humidity.toFixed(1)}%` : '-', color: '#38BDF8' },
    { label: 'Humidite sol', source: 'RS485', value: current ? `${current.soilHumidity.toFixed(1)}%` : '-', color: '#4ADE80' },
    { label: 'Temperature sol', source: 'RS485', value: current ? `${current.soilTemperature.toFixed(1)}C` : '-', color: '#FB923C' },
    { label: 'Conductivite EC', source: 'RS485', value: current ? `${current.soilEC.toFixed(2)} mS/cm` : '-', color: '#A78BFA' },
    { label: 'Rayonnement', source: 'BH1750', value: current ? `${(current.light / 1000).toFixed(1)} klux` : '-', color: '#FBBF24' },
    { label: 'Qualite air', source: 'MQ135', value: current ? `${current.airQualityPPM.toFixed(0)} ppm` : '-', color: '#86EFAC' },
  ];

  // Hardcoded sensors list for the UI representation, since backend doesn't store individual sensors per node yet.
  const nodeSensorsList = [
    { name: 'DHT22', function: 'Temperature et humidite air', status: current ? 'ok' : 'unknown' },
    { name: 'RS485', function: 'Humidite sol, temperature sol et EC', status: current ? 'ok' : 'unknown' },
    { name: 'BH1750', function: 'Rayonnement solaire', status: current ? 'ok' : 'unknown' },
    { name: 'MQ135', function: 'Qualite air', status: current ? 'ok' : 'unknown' },
  ];

  return (
    <div style={{ padding: '24px 28px', background: T.bg, minHeight: '100vh', color: T.text, fontFamily: "'Inter','Segoe UI',sans-serif" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: T.text, marginBottom: 4 }}>Noeuds ESP32</h1>
        <p style={{ fontSize: 14, color: T.muted }}>{onlineNodesDisplay}/{totalNodesDisplay} noeuds operationnels - reseau local</p>
      </div>

      {isAdmin ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 18 }}>
          {[
            { label: 'Fermes', value: adminSummary?.total_farms ?? 0, color: '#60A5FA' },
            { label: 'Zones actives', value: adminSummary?.total_zones ?? 0, color: '#A78BFA' },
            { label: 'Noeuds en ligne', value: adminSummary?.online_nodes ?? 0, color: '#4ADE80' },
            { label: 'Noeuds hors ligne', value: adminSummary?.offline_nodes ?? 0, color: '#F87171' },
            { label: 'Pannes techniques', value: adminSummary?.technical_issues ?? 0, color: '#FBBF24' },
          ].map((kpi) => (
            <div key={kpi.label} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: '12px 14px' }}>
              <div style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: 0.7 }}>{kpi.label}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: kpi.color, marginTop: 4 }}>{kpi.value}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr', gap: 18 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10, color: T.muted, letterSpacing: 2, fontFamily: 'monospace', marginBottom: 4 }}>NOEUDS DISPONIBLES</div>
          {nodes.map((item) => (
            <button key={item.node_id} onClick={() => setSelected(item.node_id)} style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${selected === item.node_id ? '#4ADE8035' : T.border}`, borderLeft: `3px solid ${selected === item.node_id ? T.accent : 'transparent'}`, background: selected === item.node_id ? '#4ADE8012' : T.card, cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, background: item.status === 'active' ? '#4ADE80' : '#EF4444', boxShadow: item.status === 'active' ? '0 0 6px #4ADE8099' : 'none' }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{item.name || item.node_id}</div>
                  <div style={{ fontSize: 11, color: T.accent, marginTop: 4, display: 'inline-block', padding: '2px 8px', borderRadius: '4px', background: 'rgba(201,168,76,0.1)' }}>{zones[item.zone_id] || 'Zone Inconnue'}</div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {node ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 20 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: T.text }}>{node.name || node.node_id}</div>
                  <div style={{ fontSize: 14, color: T.accentL, fontWeight: 600, marginTop: 2 }}>{zones[node.zone_id] || 'Zone Inconnue'}</div>
                  <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>ID Technique: {node.node_id}</div>
                </div>
                <div style={{ padding: '6px 16px', borderRadius: 20, fontWeight: 700, fontSize: 13, background: node.status === 'active' ? '#4ADE8015' : '#EF444415', border: `1px solid ${node.status === 'active' ? '#4ADE8030' : '#EF444430'}`, color: node.status === 'active' ? '#4ADE80' : '#F87171' }}>
                  {node.status === 'active' ? 'En ligne' : 'Hors ligne'}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[
                  {
                    label: 'Batterie',
                    value: node.battery_level !== null && node.battery_level !== undefined ? `${node.battery_level}%` : '--',
                    color:
                      node.battery_level === null || node.battery_level === undefined
                        ? T.muted
                        : node.battery_level > 20
                          ? '#4ADE80'
                          : '#F87171',
                  },
                  { label: 'Derniere mesure', value: current ? new Date(current.timestamp).toLocaleTimeString() : 'Aucune', color: current ? '#4ADE80' : '#F87171' },
                  { label: 'Statut', value: node.status === 'active' ? 'Operationnel' : 'Defaillant', color: node.status === 'active' ? T.text : '#F87171' },
                ].map((item) => (
                  <div key={item.label} style={{ padding: '12px 14px', borderRadius: 10, background: T.bg, border: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: 10, color: T.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 }}>{item.label}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: item.color }}>{item.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {node.status === 'active' ? (
              <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '18px 24px' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 14 }}>Mesures agricoles - temps reel</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  {metrics.map((metric) => (
                    <div key={metric.label} style={{ padding: '12px 14px', borderRadius: 10, background: T.bg, border: `1px solid ${T.border}` }}>
                      <div style={{ fontSize: 10, color: T.muted, marginBottom: 2 }}>{metric.label}</div>
                      <div style={{ fontSize: 10, color: T.muted, opacity: 0.6, marginBottom: 8, fontFamily: 'monospace' }}>{metric.source}</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: metric.color }}>{metric.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '18px 24px' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 14 }}>Etat des capteurs</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {nodeSensorsList.map((sensor) => {
                  const style = SENSOR_STATUS[sensor.status];
                  return (
                    <div key={sensor.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', borderRadius: 10, background: style.bg, border: `1px solid ${style.border}` }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{sensor.name}</div>
                        <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{sensor.function}</div>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: style.color, flexShrink: 0, marginLeft: 10 }}>{style.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}


