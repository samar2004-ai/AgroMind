// Mode demo : tout se passe dans le navigateur, avec des donnees fictives.
// Tant que la session de demo est ouverte, aucun appel /api ou /alerts ne part vers le serveur.

export const DEMO_TOKEN = `demo.${btoa(JSON.stringify({ demo: true }))}.demo`;

export const DEMO_USER = {
  id: 1,
  firstName: 'Visiteur',
  lastName: 'Demo',
  fullName: 'Visiteur Demo',
  email: 'demo@example.com',
  role: 'farmer',
  farm: { id: 1, farmName: 'Ferme Demo' },
  farmId: 1,
  farmName: 'Ferme Demo',
};

export const isDemo = () => localStorage.getItem('sf_token') === DEMO_TOKEN;

const CULTURES = ['tomate', 'pomme_de_terre', 'poivron', 'olivier', 'laitue', 'piment', 'vigne', 'pommier'];

const FARM = {
  id: 1,
  user_id: 1,
  farm_name: 'Ferme Demo',
  location: 'Region de Sousse',
  soil_type: 'limoneux',
  total_surface: 6,
  created_at: '2026-02-01T08:00:00Z',
};

const zone = (id, name, culture_type, surface, soil_type_override, coords) => ({
  id, farm_id: 1, name, culture_type, culture_justification: null, surface, soil_type_override, is_active: true, deleted_at: null, coords,
});

export const DEMO_MAP_CENTER = [35.7, 10.52];

const ZONES = [
  zone(1, 'Zone A', 'tomate', 2, null, [[35.7005, 10.5170], [35.7015, 10.5190], [35.7000, 10.5205], [35.6988, 10.5190], [35.6992, 10.5173]]),
  zone(2, 'Zone B', 'poivron', 1.5, 'sableux', [[35.7015, 10.5190], [35.7025, 10.5210], [35.7010, 10.5225], [35.7000, 10.5210], [35.7000, 10.5205]]),
  zone(3, 'Zone C', 'laitue', 1, null, [[35.6988, 10.5190], [35.7000, 10.5205], [35.7000, 10.5210], [35.6988, 10.5223], [35.6975, 10.5205], [35.6978, 10.5187]]),
];

const NODES = [
  ['ESP32-DEMO-A1', 1, true], ['ESP32-DEMO-A2', 1, true],
  ['ESP32-DEMO-B1', 2, true], ['ESP32-DEMO-B2', 2, true],
  ['ESP32-DEMO-C1', 3, true], ['ESP32-DEMO-C2', 3, false],
].map(([node_id, zone_id, online], i) => ({ id: i + 1, node_id, zone_id, online, name: node_id, status: online ? 'active' : 'inactive', battery_level: 90 - i * 7 }));

// Valeurs moyennes : A va bien, B manque un peu d'eau, C a chaud et soif.
const BASE = {
  1: { temperature: 24.6, humidity: 66, soilHumidity: 67, soilTemperature: 20.4, soilEC: 1.6, light: 42000, airQualityPPM: 430, gasPPM: 62 },
  2: { temperature: 26.2, humidity: 64, soilHumidity: 48, soilTemperature: 22.1, soilEC: 1.4, light: 46000, airQualityPPM: 445, gasPPM: 70 },
  3: { temperature: 28.4, humidity: 61, soilHumidity: 25, soilTemperature: 24.2, soilEC: 1.2, light: 39000, airQualityPPM: 470, gasPPM: 84 },
};
const SWING = { temperature: 0.7, humidity: 2.5, soilHumidity: 1.6, soilTemperature: 0.4, soilEC: 0.06, light: 2600, airQualityPPM: 14, gasPPM: 5 };

const measure = (node, ms) => {
  const row = { node_id: node.node_id, zone_id: node.zone_id, farm_id: 1, timestamp: new Date(ms).toISOString() };
  Object.keys(SWING).forEach((key, i) => {
    const phase = node.id * 1.7 + i * 0.9;
    const wave = Math.sin(ms / 23000 + phase) * 0.7 + Math.sin(ms / 7000 + phase * 2) * 0.3;
    row[key] = Number((BASE[node.zone_id][key] + SWING[key] * wave).toFixed(2));
  });
  return row;
};
const measuresAt = (ms) => NODES.filter((n) => n.online).map((n) => measure(n, ms));

// Quelques minutes de mesures passees, pour que les courbes ne soient pas vides a l'ouverture.
export const demoPastMeasures = () => {
  const now = Date.now();
  return Array.from({ length: 24 }, (_, i) => measuresAt(now - (24 - i) * 6000));
};

// Memes seuils et memes conseils que le serveur (back/smartfarm/app/services/ai_rules.py).
const LIMITS = {
  tomate: { temperature: [18, 30], humidity: [50, 80], soilHumidity: [55, 80], soilTemperature: [15, 25], soilEC: [0.8, 3], light: [25000, 85000], ppm: [300, 700] },
  poivron: { temperature: [18, 30], humidity: [55, 80], soilHumidity: [55, 75], soilTemperature: [16, 26], soilEC: [0.8, 2.5], light: [30000, 80000], ppm: [300, 700] },
  laitue: { temperature: [8, 21], humidity: [60, 85], soilHumidity: [55, 75], soilTemperature: [7, 18], soilEC: [0.5, 1.8], light: [12000, 45000], ppm: [300, 600] },
};

const analyse = (z) => {
  const latest = measure(NODES.find((n) => n.zone_id === z.id && n.online), Date.now());
  const { airQualityPPM, gasPPM, node_id, zone_id, farm_id, timestamp, ...values } = latest;
  const data = { ...values, ppm: airQualityPPM, co2PPM: airQualityPPM, gasPPM };
  const sandy = z.soil_type_override === 'sableux';
  const thresholds = {};
  Object.entries(LIMITS[z.culture_type]).forEach(([key, [min, max]]) => { thresholds[key] = { min, max }; });
  if (sandy) thresholds.soilHumidity = { min: thresholds.soilHumidity.min + 6, max: thresholds.soilHumidity.max + 4 };

  const recommendations = [];
  const add = (parameter, issue, action, criticality) => recommendations.push({ parameter, issue, action, criticality });
  if (data.temperature > thresholds.temperature.max + 1) add('temperature', 'Trop eleve', 'Arrosage d appoint tot le matin et ombrage temporaire (filet) sur la zone exposee', 'high');
  if (data.soilHumidity < thresholds.soilHumidity.min - 4) add('soilHumidity', 'Trop bas', sandy ? 'Irriguer en cycle court puis re-mesurer; ce sol se desseche vite' : 'Irriguer 12 min puis re-mesurer', 'high');
  if (data.soilTemperature > thresholds.soilTemperature.max + 1) add('soilTemperature', 'Trop eleve', 'Arrosage leger matinal + paillage pour limiter la surchauffe du sol', 'medium');

  const state = ['NORMAL', 'WARNING', 'CRITICAL'][Math.min(recommendations.length, 2)];
  let score = 100 - { NORMAL: 0, WARNING: 8, CRITICAL: 15 }[state];
  recommendations.forEach((r) => { score -= r.criticality === 'high' ? 20 : 10; });
  return {
    status: 'success', zone_id: z.id, zone_name: z.name, culture_type: z.culture_type, soil_type: z.soil_type_override || FARM.soil_type,
    health_score: score, zone_status: score >= 80 ? 'NORMAL' : score >= 50 ? 'WARNING' : 'CRITICAL', data, thresholds,
    ml_analysis: { status: state, anomaly_detected: false }, rules_recommendations: recommendations, recommendations,
    recommended_action: recommendations[0]?.action || 'Aucune action requise',
  };
};

const START = Date.now();
const DAY = 86400000;
const alerts = () => ZONES.flatMap((z) => analyse(z).recommendations.map((r, i) => ({
  id: z.id * 10 + i, zone_id: z.id, node_id: null, ...r, created_at: new Date(START - (z.id * 4 + i * 3) * 60000).toISOString(), resolved_at: null,
})));

const request = (id, type, status, zoneId, title, createdDaysAgo, extra = {}) => {
  const created = new Date(START - createdDaysAgo * DAY).toISOString();
  return {
    id, type, status, title, farmer_id: 1, farmer_name: DEMO_USER.fullName, farmer_email: DEMO_USER.email, farm_id: 1, farm_name: FARM.farm_name,
    zone_id: zoneId, zone_name: ZONES.find((z) => z.id === zoneId)?.name || null, node_id: null, description: null, priority: 'medium',
    payload_json: {}, admin_note: null, created_at: created, updated_at: created, closed_at: null, ...extra,
  };
};
let requests = [
  request(2, 'maintenance_node', 'pending', 3, 'Demande maintenance - Zone C', 1, { payload_json: { selected_zone_name: 'Zone C' } }),
  request(1, 'maintenance_node', 'completed', 2, 'Demande maintenance - Zone B', 24, { payload_json: { selected_zone_name: 'Zone B' }, closed_at: new Date(START - 21 * DAY).toISOString() }),
];

const pad = (n) => String(n).padStart(2, '0');
const thisMonth = () => `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}`;
const water = new Map();
const waterEntry = (month) => {
  if (!water.has(month)) {
    const seed = Number(month.slice(5)) * 37;
    water.set(month, month < thisMonth() ? { exists: true, month, start: 5000, added: 3000 + seed, end: 2200 } : { exists: false, month, start: null, added: null, end: null });
  }
  return water.get(month);
};

const report = (month) => {
  const seed = Number(month.slice(5)) % 5;
  const future = month > thisMonth();
  const zoneRow = (id, avg_score, alerts_total, critical_alerts) => ({ zone_id: id, zone_name: ZONES[id - 1].name, avg_score, alerts_total, critical_alerts });
  const rows = future ? [] : [zoneRow(1, 90 + seed, 1, 0), zoneRow(2, 70 + seed, 5 + seed, 2), zoneRow(3, 54 + seed, 9 + seed, 4)];
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  const avg = rows.length ? Math.round(sum('avg_score') / rows.length) : 0;
  return {
    farm_id: 1, farm_name: FARM.farm_name, report_scope: 'farm',
    health_summary: { avg_score: avg, global_status: future ? 'NO_DATA' : avg >= 80 ? 'NORMAL' : 'WARNING', days_normal: future ? 0 : 19, days_warning: future ? 0 : 7, days_critical: future ? 0 : 2 },
    alerts_summary: { total: sum('alerts_total'), critical: sum('critical_alerts') },
    diseases_detected: future ? [] : [{ name: 'stress_hydrique', occurrences: 2, first_seen: `${month}-06` }],
    disease_scan_summary: future ? {} : { scans_count: 6, avg_confidence: 84, high_confidence_count: 4, medium_confidence_count: 1, low_confidence_count: 1, top_diseases: [{ name: 'mildiou', scans: 2, avg_confidence: 88 }] },
    resources: future ? {} : { irrigation_alerts: 6 + seed, irrigation_avoided_rain: 3, estimated_water_saved_liters: 360, ec_alerts: 1 },
    irrigation_efficiency_score: future ? 0 : 68 + seed,
    irrigation_next_action: future ? '' : 'Verifier l irrigation de la Zone C, puis re-mesurer l humidite du sol.',
    zone_summaries: rows,
    top_recommendations: future ? [] : [
      { priority: 1, action: 'Irriguer 12 min puis re-mesurer' },
      { priority: 2, action: 'Arrosage leger matinal + paillage pour limiter la surchauffe du sol' },
    ],
  };
};

const ok = (body) => [200, body];
const blocked = [403, { detail: 'Action indisponible dans la demo.' }];

const respond = (method, path, query, body) => {
  const last = path.split('/').pop();
  if (method === 'GET') {
    if (/^\/api\/zones\/(farm|user)\//.test(path)) return ok(ZONES);
    if (path === '/api/measurements/latest_all_nodes') return ok(measuresAt(Date.now()));
    if (path === '/api/measurements/analysis-farm') {
      const all = ZONES.map(analyse);
      return ok({ ...all[2], scope: 'farm', health_score: Math.round(all.reduce((t, a) => t + a.health_score, 0) / all.length) });
    }
    if (path.startsWith('/api/measurements/analysis/')) {
      const found = ZONES.find((z) => String(z.id) === last);
      return found ? ok(analyse(found)) : [404, { detail: 'Zone not found' }];
    }
    if (path === '/api/nodes/health-summary') {
      const online = NODES.filter((n) => n.online).length;
      const items = NODES.map((n) => ({ node_db_id: n.id, node_id: n.node_id, zone_id: n.zone_id, zone_name: ZONES[n.zone_id - 1].name, farm_id: 1, farm_name: FARM.farm_name, name: n.name, status: n.status, is_online: n.online }));
      return ok({ total_farms: 1, total_zones: 3, total_nodes: NODES.length, online_nodes: online, offline_nodes: NODES.length - online, active_nodes: online, error_nodes: 0, items });
    }
    if (path.startsWith('/api/nodes/zone/')) return ok(NODES.filter((n) => String(n.zone_id) === last));
    if (path === '/alerts/recent') return ok(alerts());
    if (path.startsWith('/api/farms/user/')) return ok([FARM]);
    if (/^\/api\/farms\/\d+\/capacity$/.test(path)) return ok({ total_surface: 6, used_surface: 4.5, remaining_surface: 1.5, zones_count: 3 });
    if (path === '/api/auth/system-cultures') return ok({ cultures: CULTURES });
    if (path === '/api/requests/my') return ok(requests);
    if (path === '/api/reports/monthly-water') return ok(waterEntry(query.get('month')));
    if (path.startsWith('/api/reports/monthly/')) return ok(report(query.get('month')));
  }
  if (path === '/api/reports/monthly-water') {
    const month = query.get('month');
    water.set(month, method === 'PUT' ? { exists: true, month, ...body } : { exists: false, month, start: null, added: null, end: null });
    return ok(water.get(month));
  }
  if (path === '/api/auth/reauth') return ok({ valid: true });
  if (path === '/api/requests' && method === 'POST') {
    const created = request(requests.length + 1, body.type, 'pending', body.zone_id, body.title, 0, { description: body.description, payload_json: body.payload_json || {}, created_at: new Date().toISOString() });
    requests = [created, ...requests];
    return ok(created);
  }
  return blocked;
};

export const installDemo = () => {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url || input, window.location.href);
    if (!isDemo() || !/^\/(api|alerts)\//.test(url.pathname)) return realFetch(input, init);
    const body = init.body ? JSON.parse(init.body) : {};
    const [status, payload] = respond((init.method || 'GET').toUpperCase(), url.pathname, url.searchParams, body);
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
  };
};
