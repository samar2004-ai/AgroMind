/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Requests\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/api';
import { getAuthHeaders } from '../../utils/authToken';
import { T } from '../../utils/helpers';
import { CULTURES } from '../SettingsFarmSetup/constants';
import { SOIL_TYPES } from '../Signup/constants';

const REQUEST_TYPES = [
  { value: 'maintenance_node', label: 'Maintenance zone' },
  { value: 'extension_zone', label: 'Ajouter une zone' },
  { value: 'modification_zone', label: 'Modifier une zone' },
  { value: 'reduction_zone', label: 'Reduire/Supprimer une zone' },
];
const REQUEST_TYPE_LABELS = Object.fromEntries(REQUEST_TYPES.map((item) => [item.value, item.label]));

const STATUS_LABELS = {
  pending: 'En attente',
  approved: 'Approuvee',
  approved_waiting_installation: 'En attente installation',
  mark_installed: 'Installation confirmee',
  completed: 'Terminee',
  rejected: 'Refusee',
  cancelled: 'Annulee',
};

const STATUS_STYLE = {
  pending: { color: '#fbbf24', bg: 'rgba(251,191,36,0.14)', border: '#fbbf24' },
  approved: { color: '#4ade80', bg: 'rgba(74,222,128,0.14)', border: '#4ade80' },
  approved_waiting_installation: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
  mark_installed: { color: '#22d3ee', bg: 'rgba(34,211,238,0.14)', border: '#22d3ee' },
  completed: { color: '#34d399', bg: 'rgba(52,211,153,0.14)', border: '#34d399' },
  rejected: { color: '#f87171', bg: 'rgba(248,113,113,0.14)', border: '#f87171' },
  cancelled: { color: '#9ca3af', bg: 'rgba(156,163,175,0.14)', border: '#9ca3af' },
};

const FARMER_STATUS_LABEL_OVERRIDES = {
  approved: 'En cours installation',
  approved_waiting_installation: 'En cours installation',
  mark_installed: 'En cours installation',
};

const FARMER_STATUS_STYLE_OVERRIDES = {
  approved: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
  approved_waiting_installation: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
  mark_installed: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
};
const ADMIN_ACTION_LABELS = {
  approved: 'Approuver',
  rejected: 'Refuser',
  approved_waiting_installation: 'En attente installation',
  mark_installed: 'Installation confirmee',
  complete: 'Terminer',
  cancelled: 'Annuler la demande',
  pending: 'Remettre en attente',
};

const ADMIN_FILTER_DEFAULT = { status: 'pending', type: '', search: '' };
const INSTALLATION_REQUEST_TYPES = new Set(['maintenance_node', 'extension_zone']);
const ACTIVE_STATUSES = new Set(['pending', 'approved', 'approved_waiting_installation', 'mark_installed']);
const CLOSED_STATUSES = new Set(['completed', 'rejected', 'cancelled']);
const HISTORY_DECISION_LABELS = {
  completed: 'Terminee',
  rejected: 'Refusee',
  cancelled: 'Annulee',
};
const HISTORY_DECISION_STYLE = {
  completed: { color: '#4ade80', bg: 'rgba(74,222,128,0.14)', border: '#4ade80' },
  rejected: { color: '#f87171', bg: 'rgba(248,113,113,0.14)', border: '#f87171' },
  cancelled: { color: '#f87171', bg: 'rgba(248,113,113,0.14)', border: '#f87171' },
};
const CLOSED_AT_LABELS = {
  completed: 'Terminee le',
  rejected: 'Refusee le',
  cancelled: 'Annulee le',
};

// JURY-FUNC: Transforme/formate les donnees pour: format date.
function formatDate(value) {
  if (!value) return '--';
  try {
    return new Date(value).toLocaleString('fr-FR');
  } catch {
    return value;
  }
}

// JURY-FUNC: Orchestre la logique metier pour: today input date.
function todayInputDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// JURY-FUNC: Orchestre la logique metier pour: is iso like date.
function isIsoLikeDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').trim());
}

// JURY-FUNC: Orchestre la logique metier pour: is installation date action.
function isInstallationDateAction(action) {
  const value = String(action || '').trim().toLowerCase();
  return value === 'approved_waiting_installation';
}

function isReasonAction(action) {
  const value = String(action || '').trim().toLowerCase();
  return value === 'rejected' || value === 'cancelled';
}

// JURY-FUNC: Transforme/formate les donnees pour: format admin info value.
function formatAdminInfoValue(rawValue) {
  const value = String(rawValue || '').trim();
  if (!value) return '';
  if (isIsoLikeDate(value)) {
    return formatDate(`${value}T09:00:00`);
  }
  return value;
}

// JURY-FUNC: Orchestre la logique metier pour: is system auto admin note.
function isSystemAutoAdminNote(rawValue) {
  const value = String(rawValue || '').trim().toLowerCase();
  return value.startsWith('demande creee automatiquement');
}

// JURY-FUNC: Transforme/formate les donnees pour: format area.
function formatArea(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return '--';
  if (amount < 1) {
    const squareMeters = Math.round(amount * 10000);
    return `${squareMeters} metre${squareMeters > 1 ? 's' : ''} carres`;
  }
  const rounded = Number(amount.toFixed(2));
  const display = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return `${display} hectare${rounded > 1 ? 's' : ''}`;
}

// JURY-FUNC: Orchestre la logique metier pour: to positive number.
function toPositiveNumber(value) {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

// JURY-FUNC: Orchestre la logique metier pour: to hectares.
function toHectares(value) {
  const parsed = toPositiveNumber(value);
  if (!parsed) return null;
  return Number(parsed.toFixed(6));
}

// JURY-FUNC: Orchestre la logique metier pour: index to letters.
function indexToLetters(index) {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

// JURY-FUNC: Orchestre la logique metier pour: zone name to index.
function zoneNameToIndex(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const match = raw.match(/^(?:zone\s+)?([a-z]+|\d+)$/i);
  if (!match) return null;
  const val = match[1].toUpperCase();
  if (/^\d+$/.test(val)) {
    return { type: 'num', index: parseInt(val, 10) - 1 };
  }
  let index = 0;
  for (let i = 0; i < val.length; i += 1) {
    index = index * 26 + (val.charCodeAt(i) - 64);
  }
  return { type: 'alpha', index: index - 1 };
}

// JURY-FUNC: Transforme/formate les donnees pour: format culture label.
function formatCultureLabel(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  const spaced = clean.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// JURY-FUNC: Orchestre la logique metier pour: clean request title.
function cleanRequestTitle(value) {
  const raw = String(value || '').trim();
  if (!raw) return '--';
  return raw.replace(/^\[sim\]\s*/i, '').trim();
}

// JURY-FUNC: Orchestre la logique metier pour: is noise description.
function isNoiseDescription(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text) return true;
  return text.includes('simulation admin multi-farmers') || text.startsWith('demande simulation');
}

// JURY-FUNC: Orchestre la logique metier pour: compact field.
function CompactField({ label, children, fullWidth = false }) {
  return (
    <div style={fullWidth ? { gridColumn: '1 / -1' } : undefined}>
      <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>{label}</div>
      {children}
    </div>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: meta item.
function MetaItem({ label, value }) {
  return (
    <div
      style={{
        padding: '8px 10px',
        borderRadius: 10,
        border: `1px solid ${T.border}`,
        background: 'rgba(255,255,255,0.02)',
        minWidth: 0,
      }}
    >
      <div style={{ fontSize: 10, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 800 }}>
        {label}
      </div>
      <div
        style={{
          marginTop: 2,
          fontSize: 12,
          color: T.textSub,
          fontWeight: 700,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
        title={String(value || '--')}
      >
        {value || '--'}
      </div>
    </div>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: input style.
function InputStyle() {
  return {
    background: T.inputBg,
    color: T.text,
    border: `1px solid ${T.border}`,
    borderRadius: 10,
    padding: 10,
    width: '100%',
  };
}

// JURY-FUNC: Orchestre la logique metier pour: zone label.
function zoneLabel(zone) {
  const culture = zone?.culture_type ? ` | ${zone.culture_type}` : '';
  const surface = zone?.surface != null ? ` | ${formatArea(zone.surface)}` : '';
  return `${zone?.name || `Zone ${zone?.id}`}${culture}${surface}`;
}

// JURY-FUNC: Orchestre la logique metier pour: render payload details.
function renderPayloadDetails(item, options = {}) {
  const isAdminView = Boolean(options?.isAdminView);
  const payload = item?.payload_json || {};
  const type = String(item?.type || '').toLowerCase();
  const cardStyle = {
    border: `1px solid ${T.border}`,
    background: 'rgba(255,255,255,0.02)',
    borderRadius: 10,
    padding: 10,
    display: 'grid',
    gap: 6,
  };
  const keyStyle = { fontSize: 11, color: T.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' };
  const valueStyle = { fontSize: 12, color: T.textSub, fontWeight: 700 };
  const stateGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 };

  const asText = (value, fallback = '--') => {
    if (value == null) return fallback;
    const text = String(value).trim();
    return text || fallback;
  };

  const formatSurfaceValue = (hectareValue, inputValue, inputUnit) => {
    if (inputValue != null && inputUnit) {
      const input = Number(inputValue);
      const hectare = Number(hectareValue);
      const sameAsHectare =
        String(inputUnit).toLowerCase() === 'ha'
        && Number.isFinite(input)
        && Number.isFinite(hectare)
        && Math.abs(input - hectare) < 1e-9;
      if (sameAsHectare) return formatArea(hectareValue);
      if (Number.isFinite(hectare)) return `${inputValue} ${inputUnit} (~${formatArea(hectareValue)})`;
      return `${inputValue} ${inputUnit}`;
    }
    if (hectareValue != null) return formatArea(hectareValue);
    return '--';
  };

  const renderStateCard = (title, rows, accentBorder) => (
    <div style={{ ...cardStyle, borderColor: accentBorder || T.border }}>
      <div style={{ fontSize: 12, color: T.text, fontWeight: 800 }}>{title}</div>
      {(rows || []).map((row) => (
        <div key={`${title}-${row.label}`} style={{ display: 'grid', gap: 2 }}>
          <div style={keyStyle}>{row.label}</div>
          <div style={valueStyle}>{row.value || '--'}</div>
        </div>
      ))}
    </div>
  );

  const sectionHeader = (
    <div style={{ marginBottom: 4 }}>
      <div style={{ color: T.text, fontSize: 13, fontWeight: 800 }}>
        {isAdminView ? 'Ce que l agriculteur demande' : 'Resume de votre demande'}
      </div>
      <div style={{ color: T.textMuted, fontSize: 11 }}>
        Etat actuel - Etat voulu
      </div>
    </div>
  );

  if (type === 'modification_zone') {
    const current = payload.current_zone || {};
    const desired = payload.desired_changes || {};
    const desiredMeta = payload.desired_changes_meta || {};

    const currentRows = [
      { label: 'Zone', value: asText(current.name, item?.zone_name || `Zone ${current.id || item?.zone_id || '--'}`) },
      { label: 'Surface', value: formatArea(current.surface) },
      { label: 'Culture', value: asText(current.culture_type) },
      { label: 'Sol', value: asText(current.soil_type) },
    ];
    const desiredRows = [
      { label: 'Zone', value: desired.name ? asText(desired.name) : asText(current.name, item?.zone_name || '--') },
      {
        label: 'Surface',
        value: desired.surface != null
          ? formatSurfaceValue(desired.surface, desiredMeta.surface_input, desiredMeta.surface_unit)
          : formatArea(current.surface),
      },
      { label: 'Culture', value: desired.culture_type ? asText(desired.culture_type) : asText(current.culture_type) },
      { label: 'Sol', value: desired.soil_type ? asText(desired.soil_type) : asText(current.soil_type) },
    ];

    return (
      <div style={{ marginTop: 8 }}>
        {sectionHeader}
        <div style={stateGridStyle}>
          {renderStateCard('Etat actuel', currentRows, 'rgba(148,163,184,0.45)')}
          {renderStateCard('Etat voulu', desiredRows, 'rgba(34,211,238,0.55)')}
        </div>
      </div>
    );
  }

  if (type === 'reduction_zone') {
    const current = payload.current_zone || {};
    const mode = String(payload.action_mode || '').toLowerCase();
    const isRemove = mode === 'remove';
    const currentSurface = formatArea(current.surface);
    const targetSurface = isRemove
      ? '0 hectare'
      : formatSurfaceValue(payload.new_surface, payload.new_surface_input, payload.new_surface_unit);

    const currentRows = [
      { label: 'Zone', value: asText(current.name, item?.zone_name || `Zone ${current.id || item?.zone_id || '--'}`) },
      { label: 'Surface', value: currentSurface },
      { label: 'Culture', value: asText(current.culture_type) },
      { label: 'Sol', value: asText(current.soil_type) },
    ];
    const desiredRows = [
      { label: 'Action', value: isRemove ? 'Supprimer la zone' : 'Reduire la surface de la zone' },
      { label: 'Surface cible', value: targetSurface },
      { label: 'Transition', value: `${currentSurface} -> ${targetSurface}` },
      { label: 'Resultat attendu', value: isRemove ? 'Zone retiree de la ferme' : 'Zone conservee avec surface reduite' },
    ];

    return (
      <div style={{ marginTop: 8 }}>
        {sectionHeader}
        <div style={stateGridStyle}>
          {renderStateCard('Etat actuel', currentRows, 'rgba(148,163,184,0.45)')}
          {renderStateCard('Etat voulu', desiredRows, isRemove ? 'rgba(248,113,113,0.55)' : 'rgba(34,211,238,0.55)')}
        </div>
      </div>
    );
  }

  if (type === 'extension_zone') {
    const requestedSurface = formatSurfaceValue(
      payload.requested_surface,
      payload.requested_surface_input,
      payload.requested_surface_unit
    );
    const currentRows = [
      { label: 'Etat de la zone', value: 'Zone non creee pour le moment' },
      { label: 'Surface', value: '0 hectare' },
    ];
    const desiredRows = [
      { label: 'Nouvelle zone', value: asText(payload.requested_zone_name, '--') },
      { label: 'Culture', value: asText(payload.culture_type) },
      { label: 'Sol', value: asText(payload.soil_type) },
      { label: 'Surface cible', value: requestedSurface },
    ];

    return (
      <div style={{ marginTop: 8 }}>
        {sectionHeader}
        <div style={stateGridStyle}>
          {renderStateCard('Etat actuel', currentRows, 'rgba(148,163,184,0.45)')}
          {renderStateCard('Etat voulu', desiredRows, 'rgba(74,222,128,0.55)')}
        </div>
      </div>
    );
  }

  if (type === 'maintenance_node') {
    const zoneName = asText(payload.selected_zone_name, item?.zone_name || '--');
    const nodeSnapshot = payload.node_snapshot || {};
    const rows = [
      { label: 'Zone concernee', value: zoneName },
      { label: 'Noeud', value: asText(nodeSnapshot.node_public_id || nodeSnapshot.node_id || item?.node_id) },
    ];

    return (
      <div style={{ marginTop: 8 }}>
        <div style={{ color: T.text, fontSize: 13, fontWeight: 800, marginBottom: 8 }}>
          {isAdminView ? 'Details de la maintenance demandee' : 'Details de votre maintenance'}
        </div>
        {renderStateCard('Demande', rows, 'rgba(34,211,238,0.55)')}
      </div>
    );
  }

  return null;
}

// JURY-FUNC: Orchestre la logique metier pour: requests page.
export default function RequestsPage({ mode = 'auto' }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const role = useMemo(() => String(user?.role || '').toLowerCase(), [user?.role]);
  const isAdminView = useMemo(() => {
    if (mode === 'admin') return true;
    if (mode === 'farmer') return false;
    return role === 'admin';
  }, [mode, role]);
  const roleMismatch = useMemo(() => {
    if (mode === 'admin' && role !== 'admin') return true;
    if (mode === 'farmer' && role !== 'farmer') return true;
    return false;
  }, [mode, role]);

  const [loading, setLoading] = useState(true);
  const [submitting] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [adminFilters, setAdminFilters] = useState(ADMIN_FILTER_DEFAULT);
  const [farmerListMode, setFarmerListMode] = useState('active');
  const [adminListMode, setAdminListMode] = useState('active');
  const [adminActionDialog, setAdminActionDialog] = useState({
    open: false,
    requestId: null,
    action: '',
    reason: '',
    actionDate: todayInputDate(),
    adminPassword: '',
    error: '',
    passwordStep: false,
    busy: false,
  });
  const [requestDetailsDialog, setRequestDetailsDialog] = useState({
    open: false,
    item: null,
    requesterDisplay: '--',
    requesterEmail: '--',
    requesterPhone: '--',
    farmDisplay: '--',
    zoneDisplay: '--',
  });

  const [farmerConfirmDialog, setFarmerConfirmDialog] = useState({
    open: false,
    password: '',
    error: '',
    busy: false,
    body: null,
  });

  const [zones, setZones] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [cultures, setCultures] = useState(CULTURES);

  const [form, setForm] = useState({
    type: 'maintenance_node',
    description: '',
    selected_maintenance_zone_id: '',
    extension_zone_name: '',
    extension_culture_type: CULTURES[0]?.value || '',
    extension_surface: '',
    extension_soil_type: '',
    modification_zone_id: '',
    modification_surface: '',
    reduction_zone_id: '',
    reduction_mode: 'reduce',
    reduction_new_surface: '',
  });
  const visibleItems = useMemo(() => {
    if (!Array.isArray(items)) return [];
    if (isAdminView) {
      if (adminListMode === 'history') {
        return items.filter((item) => CLOSED_STATUSES.has(String(item?.status || '').toLowerCase()));
      }
      const activeItems = items.filter((item) => ACTIVE_STATUSES.has(String(item?.status || '').toLowerCase()));
      const targetStatus = String(adminFilters.status || '').trim().toLowerCase();
      if (!targetStatus) return activeItems;
      return activeItems.filter((item) => String(item?.status || '').toLowerCase() === targetStatus);
    }
    if (farmerListMode === 'history') {
      return items.filter((item) => CLOSED_STATUSES.has(String(item?.status || '').toLowerCase()));
    }
    return items.filter((item) => ACTIVE_STATUSES.has(String(item?.status || '').toLowerCase()));
  }, [adminFilters.status, adminListMode, farmerListMode, isAdminView, items]);
  const adminSearch = String(adminFilters.search || '').trim().toLowerCase();
  const displayedItems = useMemo(() => {
    if (!isAdminView || !adminSearch) return visibleItems;
    return visibleItems.filter((item) => {
      const payload = item?.payload_json || {};
      const fields = [
        item?.farmer_name,
        item?.farmer_email,
        item?.farmer_phone,
        item?.farm_name,
        item?.zone_name,
        item?.title,
        item?.description,
        payload?.contact_email,
        payload?.contact_phone,
      ];
      return fields.some((value) => String(value || '').toLowerCase().includes(adminSearch));
    });
  }, [adminSearch, isAdminView, visibleItems]);

  const inputStyle = InputStyle();

  const zonesById = useMemo(() => new Map((zones || []).map((z) => [String(z.id), z])), [zones]);
  const cultureOptions = useMemo(() => {
    return (cultures || []).map((item) => ({
      value: item.value,
      label: item.label || formatCultureLabel(item.value)
    }));
  }, [cultures]);
  const soilOptions = useMemo(() => {
    return (SOIL_TYPES || []).map((soil) => String(soil || '').trim()).filter(Boolean);
  }, []);
  const nextAutoZoneName = useMemo(() => {
    const infos = (zones || []).map((zone) => zoneNameToIndex(zone?.name)).filter((info) => info != null);
    const useAlpha = infos.some(i => i.type === 'alpha') || !infos.length;
    const maxIdx = infos.length ? Math.max(...infos.map(i => i.index)) : (zones.length - 1);
    const nextIdx = maxIdx + 1;

    if (useAlpha) {
      return `Zone ${indexToLetters(nextIdx)}`;
    }
    return `Zone ${nextIdx + 1}`;
  }, [zones]);
  const maintenanceZoneOptions = useMemo(
    () =>
      (zones || []).map((zone) => {
        return {
          id: zone.id,
          label: `${zone.name || `Zone ${zone.id}`}`,
        };
      }),
    [zones]
  );

  const currentModificationZone = useMemo(
    () => zonesById.get(String(form.modification_zone_id)),
    [form.modification_zone_id, zonesById]
  );
  const currentReductionZone = useMemo(
    () => zonesById.get(String(form.reduction_zone_id)),
    [form.reduction_zone_id, zonesById]
  );
  const selectedMaintenanceZone = useMemo(
    () => zonesById.get(String(form.selected_maintenance_zone_id)),
    [form.selected_maintenance_zone_id, zonesById]
  );

  const getHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    }),
    []
  );

  const buildAdminQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (adminListMode !== 'history' && adminFilters.status) params.set('status', adminFilters.status);
    if (adminFilters.type) params.set('type', adminFilters.type);
    const query = params.toString();
    return query ? `?${query}` : '';
  }, [adminFilters, adminListMode]);

  const fetchRequests = useCallback(async () => {
    setError('');
    try {
      const url = isAdminView
        ? `${API_URL}/api/admin/requests${buildAdminQuery()}`
        : `${API_URL}/api/requests/my`;
      const response = await fetch(url, { headers: getHeaders() });

      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (response.status === 403) {
        throw new Error('Acces interdit pour ce role.');
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Erreur chargement des demandes.');
      }

      const payload = await response.json();
      setItems(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setError(err.message || 'Erreur chargement des demandes.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [buildAdminQuery, getHeaders, isAdminView]);

  const fetchFarmerFormData = useCallback(async () => {
    if (isAdminView || !user?.id) return;
    try {
      const headers = getHeaders();
      const zonesRes = await fetch(`${API_URL}/api/zones/user/${user.id}`, { headers });

      if (zonesRes.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }

      const zonesPayload = zonesRes.ok ? await zonesRes.json() : [];
      const zonesList = Array.isArray(zonesPayload) ? zonesPayload : [];
      setZones(zonesList);
    } catch {
      // keep form usable even if these calls fail
    }
  }, [getHeaders, isAdminView, user?.id]);

  useEffect(() => {
    setLoading(true);
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    const interval = window.setInterval(fetchRequests, 12000);
    return () => window.clearInterval(interval);
  }, [fetchRequests]);

  useEffect(() => {
    fetchFarmerFormData();
  }, [fetchFarmerFormData]);

  useEffect(() => {
    let active = true;
    const loadCultures = async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/system-cultures`);
        const payload = await response.json().catch(() => ({}));
        const values = Array.isArray(payload?.cultures) ? payload.cultures : [];
        const mapped = values
          .map((value) => {
            const clean = String(value || '').trim();
            return { value: clean, label: formatCultureLabel(clean) };
          })
          .filter((item) => item.value);
        if (active && mapped.length) {
          setCultures(mapped);
          setForm((current) => {
            const hasCurrent = mapped.some((item) => item.value === current.extension_culture_type);
            return hasCurrent ? current : { ...current, extension_culture_type: mapped[0].value };
          });
        }
      } catch {
        // keep defaults
      }
    };
    loadCultures();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setForm((current) => {
      if (current.type !== 'extension_zone') return current;
      if (current.extension_zone_name === nextAutoZoneName) return current;
      return { ...current, extension_zone_name: nextAutoZoneName };
    });
  }, [nextAutoZoneName]);

  // JURY-FUNC: Orchestre la logique metier pour: reset form.
  const resetForm = () => {
      setForm({
        type: 'maintenance_node',
        description: '',
      selected_maintenance_zone_id: '',
      extension_zone_name: nextAutoZoneName,
      extension_culture_type: cultureOptions[0]?.value || '',
      extension_surface: '',
      extension_soil_type: '',
      modification_zone_id: '',
      modification_surface: '',
      reduction_zone_id: '',
      reduction_mode: 'reduce',
      reduction_new_surface: '',
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: on type change.
  const onTypeChange = (value) => {
    setForm((current) => ({
      ...current,
      type: value,
      description: value === 'maintenance_node' ? '' : current.description,
      extension_zone_name: value === 'extension_zone' ? nextAutoZoneName : current.extension_zone_name,
    }));
  };

  // JURY-FUNC: Transforme/formate les donnees pour: build farmer request payload.
  const buildFarmerRequestPayload = () => {
    const farmId = user?.farmId || user?.farm?.id || null;
    const type = form.type;
    const description = form.description?.trim() || null;

    if (type === 'maintenance_node') {
      const zoneId = Number(form.selected_maintenance_zone_id);
      if (!Number.isInteger(zoneId) || zoneId <= 0) {
        throw new Error('Choisis une zone concernee.');
      }
      const zoneName = selectedMaintenanceZone?.name || `Zone ${zoneId}`;
      return {
        type,
        farm_id: farmId,
        zone_id: zoneId,
        node_id: null,
        title: `Demande maintenance - ${zoneName}`,
        description: null,
        payload_json: {
          selected_zone_name: zoneName,
        },
      };
    }

    if (type === 'extension_zone') {
      const requestedSurface = toHectares(form.extension_surface);
      const requestedSurfaceInput = toPositiveNumber(form.extension_surface);
      if (!form.extension_zone_name.trim()) throw new Error('Nom de la nouvelle zone obligatoire.');
      if (!form.extension_culture_type.trim()) throw new Error('Type de culture obligatoire.');
      if (!form.extension_soil_type.trim()) throw new Error('Type de sol obligatoire.');
      if (!requestedSurface) throw new Error('Surface demandee invalide.');
      return {
        type,
        farm_id: farmId,
        zone_id: null,
        node_id: null,
        title: `Demande ajout zone - ${form.extension_zone_name.trim()}`,
        description,
        payload_json: {
          requested_zone_name: form.extension_zone_name.trim(),
          culture_type: form.extension_culture_type.trim(),
          requested_surface: requestedSurface,
          requested_surface_input: requestedSurfaceInput,
          requested_surface_unit: 'ha',
          soil_type: form.extension_soil_type.trim(),
        },
      };
    }

    if (type === 'modification_zone') {
      const zoneId = Number(form.modification_zone_id);
      if (!Number.isInteger(zoneId) || zoneId <= 0) throw new Error('Choisis une zone a modifier.');
      const desiredChanges = {};
      const desiredSurface = toHectares(form.modification_surface);
      const desiredSurfaceInput = toPositiveNumber(form.modification_surface);
      if (desiredSurface) desiredChanges.surface = desiredSurface;
      if (!Object.keys(desiredChanges).length) throw new Error('Ajoute au moins une modification souhaitee.');
      return {
        type,
        farm_id: farmId,
        zone_id: zoneId,
        node_id: null,
        title: `Demande modification - ${currentModificationZone?.name || `Zone ${zoneId}`}`,
        description,
        payload_json: {
          desired_changes: desiredChanges,
          desired_changes_meta: desiredSurface
            ? { surface_input: desiredSurfaceInput, surface_unit: 'ha' }
            : {},
        },
      };
    }

    if (type === 'reduction_zone') {
      const zoneId = Number(form.reduction_zone_id);
      if (!Number.isInteger(zoneId) || zoneId <= 0) throw new Error('Choisis une zone.');
      const actionMode = form.reduction_mode === 'remove' ? 'remove' : 'reduce';
      const payloadJson = { action_mode: actionMode };
      if (actionMode === 'reduce') {
        const newSurface = toHectares(form.reduction_new_surface);
        const newSurfaceInput = toPositiveNumber(form.reduction_new_surface);
        if (!newSurface) throw new Error('Nouvelle surface invalide.');
        const currentSurface = Number(currentReductionZone?.surface);
        if (Number.isFinite(currentSurface) && newSurface >= currentSurface) {
          throw new Error(`La nouvelle surface doit etre inferieure a ${formatArea(currentSurface)}.`);
        }
        payloadJson.new_surface = newSurface;
        payloadJson.new_surface_input = newSurfaceInput;
        payloadJson.new_surface_unit = 'ha';
      }
      return {
        type,
        farm_id: farmId,
        zone_id: zoneId,
        node_id: null,
        title: `Demande reduction - ${currentReductionZone?.name || `Zone ${zoneId}`}`,
        description,
        payload_json: payloadJson,
      };
    }

    throw new Error('Type de demande invalide.');
  };

  // JURY-FUNC: Orchestre la logique metier pour: on create request.
  const onCreateRequest = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const body = buildFarmerRequestPayload();
      setFarmerConfirmDialog({
        open: true,
        password: '',
        error: '',
        busy: false,
        body,
      });
    } catch (err) {
      setError(err.message || 'Creation de demande impossible.');
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: on confirm farmer request.
  const onConfirmFarmerRequest = async () => {
    if (!farmerConfirmDialog.password) {
      setFarmerConfirmDialog(c => ({ ...c, error: 'Mot de passe requis.' }));
      return;
    }
    setFarmerConfirmDialog(c => ({ ...c, busy: true, error: '' }));
    try {
      // Re-verify password
      const reauthRes = await fetch(`${API_URL}/api/auth/reauth`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ password: farmerConfirmDialog.password }),
      });
      const authPayload = await reauthRes.json().catch(() => ({}));
      if (!authPayload?.valid) {
        throw new Error('Mot de passe incorrect.');
      }

      // Submit actual request
      const response = await fetch(`${API_URL}/api/requests`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(farmerConfirmDialog.body),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Creation de demande impossible.');
      }

      resetForm();
      setShowCreate(false);
      setFarmerConfirmDialog({ open: false, password: '', error: '', busy: false, body: null });
      await fetchRequests();
      await fetchFarmerFormData();
      alert('Demande envoyee avec succes. Un email de confirmation vous a ete envoye.');
    } catch (err) {
      setFarmerConfirmDialog(c => ({ ...c, error: err.message || 'Erreur de confirmation.' }));
    } finally {
      setFarmerConfirmDialog(c => ({ ...c, busy: false }));
    }
  };

  // JURY-FUNC: Controle le cycle d execution pour: run admin action.
  const runAdminAction = async (requestId, action, adminMeta = '', adminPassword = '') => {
    setError('');
    try {
      let endpoint = '';
      let method = 'PATCH';
      let body = {};
      const cleanPassword = String(adminPassword || '').trim();

      if (action === 'mark_installed') {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/mark-installed`;
        method = 'POST';
        body = { status: 'mark_installed', note: adminMeta, admin_password: cleanPassword };
      } else if (action === 'complete') {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/complete`;
        method = 'POST';
        body = { status: 'completed', note: adminMeta, admin_password: cleanPassword };
      } else {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/status`;
        body = { status: action, note: adminMeta, admin_password: cleanPassword };
      }

      const response = await fetch(endpoint, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (response.status === 403) {
        const payload = await response.json().catch(() => ({}));
        const detail = String(payload?.detail || '').toLowerCase();
        if (detail.includes('mot de passe admin invalide')) {
          throw new Error('Mot de passe admin incorrect. Veuillez reessayer.');
        }
        throw new Error(payload?.detail || 'Acces refuse pour cette action.');
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Action admin impossible.');
      }

      const updatedItem = await response.json().catch(() => null);
      const nextStatus =
        action === 'complete'
          ? 'completed'
          : action === 'mark_installed'
            ? 'mark_installed'
            : action;
      const resolvedStatus = String(updatedItem?.status || nextStatus).toLowerCase();
      const optimisticUpdatedItem = {
        ...(updatedItem || {}),
        status: updatedItem?.status || nextStatus,
        admin_note: updatedItem?.admin_note ?? (adminMeta || null),
      };
      setItems((current) =>
        (Array.isArray(current) ? current : []).map((item) => {
          if (Number(item?.id) !== Number(requestId)) return item;
          return {
            ...item,
            ...optimisticUpdatedItem,
          };
        })
      );
      setRequestDetailsDialog((current) => {
        if (!current.open || Number(current.item?.id) !== Number(requestId)) return current;
        const targetStatus = String(adminFilters.status || '').trim().toLowerCase();
        const stillInActiveView = ACTIVE_STATUSES.has(resolvedStatus);
        const stillMatchesStatusFilter = !targetStatus || resolvedStatus === targetStatus;
        if (isAdminView && adminListMode !== 'history' && (!stillInActiveView || !stillMatchesStatusFilter)) {
          return {
            open: false,
            item: null,
            requesterDisplay: '--',
            requesterEmail: '--',
            requesterPhone: '--',
            farmDisplay: '--',
            zoneDisplay: '--',
          };
        }
        return {
          ...current,
          item: {
            ...(current.item || {}),
            ...optimisticUpdatedItem,
          },
        };
      });

      await fetchRequests();
      return true;
    } catch (err) {
      const message = err.message || 'Action admin impossible.';
      setAdminActionDialog((current) => ({ ...current, error: message }));
      return false;
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: open admin action dialog.
  const openAdminActionDialog = (requestId, action) => {
    setError('');
    setAdminActionDialog({
      open: true,
      requestId,
      action,
      reason: '',
      actionDate: todayInputDate(),
      adminPassword: '',
      error: '',
      passwordStep: false,
      busy: false,
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: close admin action dialog.
  const closeAdminActionDialog = () => {
    setAdminActionDialog((current) => {
      if (current.busy) return current;
      return {
        open: false,
        requestId: null,
        action: '',
        reason: '',
        actionDate: todayInputDate(),
        adminPassword: '',
        error: '',
        passwordStep: false,
        busy: false,
      };
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: continue admin action.
  const continueAdminAction = () => {
    if (!adminActionDialog.requestId || !adminActionDialog.action) return;
    const action = String(adminActionDialog.action || '').toLowerCase();
    const reason = String(adminActionDialog.reason || '').trim();
    const actionDate = String(adminActionDialog.actionDate || '').trim();
    const today = todayInputDate();

    if (isReasonAction(action)) {
      if (!reason) {
        setAdminActionDialog((current) => ({
          ...current,
          error: action === 'cancelled' ? 'Raison d annulation obligatoire.' : 'Raison de refus obligatoire.',
        }));
        return;
      }
    } else if (!actionDate) {
      setAdminActionDialog((current) => ({ ...current, error: 'Date obligatoire pour cette action.' }));
      return;
    } else if (isInstallationDateAction(action) && actionDate < today) {
      setAdminActionDialog((current) => ({ ...current, error: 'La date d installation ne peut pas etre dans le passe.' }));
      return;
    }

    setError('');
    setAdminActionDialog((current) => ({ ...current, error: '', passwordStep: true }));
  };

  // JURY-FUNC: Orchestre la logique metier pour: confirm admin action.
  const confirmAdminAction = async () => {
    if (!adminActionDialog.requestId || !adminActionDialog.action) return;
    const adminPassword = String(adminActionDialog.adminPassword || '').trim();
    if (!adminPassword) {
      setAdminActionDialog((current) => ({ ...current, error: 'Mot de passe admin obligatoire pour confirmer cette action.' }));
      return;
    }
    const action = String(adminActionDialog.action || '').toLowerCase();
    const adminMeta =
      isReasonAction(action)
        ? String(adminActionDialog.reason || '').trim()
        : String(adminActionDialog.actionDate || '').trim();

    if (!adminMeta) {
      setAdminActionDialog((current) => ({
        ...current,
        error: isReasonAction(action)
          ? (action === 'cancelled' ? 'Raison d annulation obligatoire.' : 'Raison de refus obligatoire.')
          : 'Date obligatoire pour cette action.',
      }));
      return;
    }

    setAdminActionDialog((current) => ({ ...current, error: '', busy: true }));
    const ok = await runAdminAction(
      adminActionDialog.requestId,
      adminActionDialog.action,
      adminMeta,
      adminPassword
    );
    if (!ok) {
      setAdminActionDialog((current) => ({ ...current, busy: false }));
      return;
    }
    setAdminActionDialog({
      open: false,
      requestId: null,
      action: '',
      reason: '',
      actionDate: todayInputDate(),
      adminPassword: '',
      error: '',
      passwordStep: false,
      busy: false,
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: open node diagnostic.
  const openNodeDiagnostic = (item, requesterDisplay, farmDisplay, zoneDisplay) => {
    const payload = item?.payload_json || {};
    const fallbackZoneId = Number(payload?.zone_snapshot?.id || 0);
    const zoneId = Number(item?.zone_id || fallbackZoneId || 0);
    const farmId = Number(item?.farm_id || payload?.farm_snapshot?.id || 0);
    if (!Number.isInteger(zoneId) || zoneId <= 0) {
      setError('Zone concernee introuvable pour ouvrir le diagnostic.');
      return;
    }

    const params = new URLSearchParams();
    params.set('section', 'nodes');
    params.set('zoneId', String(zoneId));
    if (Number.isInteger(farmId) && farmId > 0) params.set('farmId', String(farmId));
    if (item?.id) params.set('requestId', String(item.id));
    if (requesterDisplay && requesterDisplay !== '--') params.set('farmer', requesterDisplay);
    if (farmDisplay && farmDisplay !== '--') params.set('farm', farmDisplay);
    if (zoneDisplay && zoneDisplay !== '--') params.set('zone', zoneDisplay);
    navigate(`/nodes?${params.toString()}`);
  };

  // JURY-FUNC: Orchestre la logique metier pour: open request details dialog.
  const openRequestDetailsDialog = (item, context) => {
    setRequestDetailsDialog({
      open: true,
      item,
      requesterDisplay: context?.requesterDisplay || '--',
      requesterEmail: context?.requesterEmail || '--',
      requesterPhone: context?.requesterPhone || '--',
      farmDisplay: context?.farmDisplay || '--',
      zoneDisplay: context?.zoneDisplay || '--',
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: close request details dialog.
  const closeRequestDetailsDialog = () => {
    setRequestDetailsDialog({
      open: false,
      item: null,
      requesterDisplay: '--',
      requesterEmail: '--',
      requesterPhone: '--',
      farmDisplay: '--',
      zoneDisplay: '--',
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: render admin actions.
  const renderAdminActions = (item) => {
    const status = String(item.status || '').toLowerCase();
    const requestType = String(item.type || '').toLowerCase();
    const buttons = [];
    const requiresInstallation = INSTALLATION_REQUEST_TYPES.has(requestType);

    if (status === 'pending') {
      buttons.push({
        key: requiresInstallation ? 'approved_waiting_installation' : 'approved',
        label: 'Approuver',
        color: '#4ade80',
      });
      buttons.push({ key: 'rejected', label: 'Refuser', color: T.danger });
    } else if (status === 'approved') {
      if (requiresInstallation) {
        buttons.push({ key: 'approved_waiting_installation', label: 'Planifier installation', color: '#f59e0b' });
      } else {
        buttons.push({ key: 'complete', label: 'Terminer', color: '#4ade80' });
      }
      buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: '#f87171' });
    } else if (status === 'approved_waiting_installation') {
      buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: '#f87171' });
    } else if (status === 'mark_installed') {
      if (!requiresInstallation) {
        buttons.push({ key: 'complete', label: 'Terminer', color: '#4ade80' });
      }
      buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: '#f87171' });
    }

    if (!buttons.length) return null;
    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        {buttons.map((button) => (
          <button
            key={button.key}
            onClick={() => openAdminActionDialog(item.id, button.key)}
            style={{
              border: `1px solid ${button.color}`,
              background: 'transparent',
              color: button.color,
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {button.label}
          </button>
        ))}
      </div>
    );
  };

  if (roleMismatch) {
    return (
      <div style={{ padding: '24px 28px', minHeight: '100vh', color: T.text, background: T.bg }}>
        <div style={{ border: `1px solid ${T.border}`, background: T.card, borderRadius: 12, padding: 16 }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Acces non autorise pour cette page.</div>
          <button
            onClick={() => navigate(role === 'admin' ? '/admin/requests' : '/farmer/requests')}
            style={{
              background: T.gradient,
              color: '#04100b',
              border: 'none',
              borderRadius: 8,
              padding: '8px 12px',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            Aller vers ma page de demandes
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 28px', minHeight: '100vh', color: T.text, background: T.bg }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>
          {isAdminView ? 'Gestion des demandes' : 'Mes demandes'}
        </h1>
        {isAdminView ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() =>
                setAdminListMode((current) => {
                  const next = current === 'history' ? 'active' : 'history';
                  setAdminFilters((filters) => ({
                    ...filters,
                    status: next === 'history' ? '' : (filters.status || 'pending'),
                  }));
                  return next;
                })
              }
              style={{
                border: adminListMode === 'history' ? 'none' : `1px solid ${T.border}`,
                background: adminListMode === 'history' ? T.gradient : T.card,
                color: adminListMode === 'history' ? '#04100b' : T.text,
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              {adminListMode === 'history' ? 'Demandes en cours' : 'Historique complet'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowCreate((current) => !current)}
              style={{
                border: 'none',
                background: T.gradient,
                color: '#04100b',
                borderRadius: 10,
                padding: '8px 14px',
                cursor: 'pointer',
                fontWeight: 800,
              }}
            >
              {showCreate ? 'Fermer' : 'Ajouter une demande'}
            </button>
            <button
              onClick={() =>
                setFarmerListMode((current) => (current === 'history' ? 'active' : 'history'))
              }
              style={{
                border: farmerListMode === 'history' ? 'none' : `1px solid ${T.border}`,
                background: farmerListMode === 'history' ? T.gradient : T.card,
                color: farmerListMode === 'history' ? '#04100b' : T.text,
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              {farmerListMode === 'history' ? 'Demandes actives' : 'Historique'}
            </button>
          </div>
        )}
      </div>

      {!isAdminView && showCreate ? (
        <form
          onSubmit={onCreateRequest}
          style={{
            background: T.card,
            border: `1px solid ${T.border}`,
            borderRadius: 14,
            padding: 16,
            marginBottom: 18,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
          <CompactField label="Type de demande">
            <select
              value={form.type}
              onChange={(event) => onTypeChange(event.target.value)}
              style={inputStyle}
            >
              {REQUEST_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </CompactField>

          {form.type === 'maintenance_node' ? (
            <CompactField label="Zone concernee">
              <select
                value={form.selected_maintenance_zone_id}
                onChange={(event) => setForm((current) => ({ ...current, selected_maintenance_zone_id: event.target.value }))}
                style={inputStyle}
              >
                <option value="">Choisir une zone</option>
                {maintenanceZoneOptions.map((zoneOption) => (
                  <option key={zoneOption.id} value={zoneOption.id}>
                    {zoneOption.label}
                  </option>
                ))}
              </select>
              {!zones.length ? (
                <div style={{ marginTop: 6, fontSize: 12, color: T.textMuted }}>
                  Aucune zone disponible.
                </div>
              ) : null}
            </CompactField>
          ) : null}

          {form.type === 'extension_zone' ? (
            <>
              <CompactField label="Nom nouvelle zone">
                <input
                  value={form.extension_zone_name}
                  readOnly
                  style={{ ...inputStyle, opacity: 0.85 }}
                />
              </CompactField>
              <CompactField label="Culture">
                <select
                  value={form.extension_culture_type}
                  onChange={(event) => setForm((current) => ({ ...current, extension_culture_type: event.target.value }))}
                  style={inputStyle}
                >
                  <option value="">Choisir une culture</option>
                  {cultureOptions.map((culture) => (
                    <option key={culture.value} value={culture.value}>
                      {culture.label}
                    </option>
                  ))}
                </select>
              </CompactField>
              <CompactField label="Surface demandee (hectares)">
                <input
                  value={form.extension_surface}
                  onChange={(event) => setForm((current) => ({ ...current, extension_surface: event.target.value }))}
                  placeholder="Ex: 1.25"
                  style={inputStyle}
                />
              </CompactField>
              <CompactField label="Type de sol">
                <select
                  value={form.extension_soil_type}
                  onChange={(event) => setForm((current) => ({ ...current, extension_soil_type: event.target.value }))}
                  style={inputStyle}
                >
                  <option value="">Choisir un type de sol</option>
                  {soilOptions.map((soil) => (
                    <option key={soil} value={soil}>
                      {soil}
                    </option>
                  ))}
                </select>
              </CompactField>
            </>
          ) : null}

          {form.type === 'modification_zone' ? (
            <>
              <CompactField label="Zone a modifier">
                <select
                  value={form.modification_zone_id}
                  onChange={(event) => setForm((current) => ({ ...current, modification_zone_id: event.target.value }))}
                  style={inputStyle}
                >
                  <option value="">Choisir une zone</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zoneLabel(zone)}
                    </option>
                  ))}
                </select>
              </CompactField>
              <div style={{ gridColumn: '1 / -1', color: T.textSub, fontSize: 12 }}>
                {currentModificationZone ? `Etat actuel: ${zoneLabel(currentModificationZone)}` : 'Choisir une zone pour voir son etat actuel.'}
              </div>
              <CompactField label="Nouvelle surface (hectares)">
                <input
                  value={form.modification_surface}
                  onChange={(event) => setForm((current) => ({ ...current, modification_surface: event.target.value }))}
                  placeholder="Ex: 2.0"
                  style={inputStyle}
                />
              </CompactField>
            </>
          ) : null}

          {form.type === 'reduction_zone' ? (
            <>
              <CompactField label="Zone cible">
                <select
                  value={form.reduction_zone_id}
                  onChange={(event) => setForm((current) => ({ ...current, reduction_zone_id: event.target.value }))}
                  style={inputStyle}
                >
                  <option value="">Choisir une zone</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zoneLabel(zone)}
                    </option>
                  ))}
                </select>
              </CompactField>
              <CompactField label="Action">
                <select
                  value={form.reduction_mode}
                  onChange={(event) => setForm((current) => ({ ...current, reduction_mode: event.target.value }))}
                  style={inputStyle}
                >
                  <option value="reduce">Reduire la surface</option>
                  <option value="remove">Supprimer la zone</option>
                </select>
              </CompactField>
              {form.reduction_mode === 'reduce' ? (
                <CompactField label="Nouvelle surface (hectares)">
                  <input
                    value={form.reduction_new_surface}
                    onChange={(event) => setForm((current) => ({ ...current, reduction_new_surface: event.target.value }))}
                    placeholder="Ex: 0.8"
                    style={inputStyle}
                  />
                </CompactField>
              ) : null}
            </>
          ) : null}

          {form.type !== 'maintenance_node' ? (
            <CompactField label="Description" fullWidth>
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Ajoutez plus de details pour accelerer et faciliter l'acceptation de votre demande..."
                rows={3}
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </CompactField>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            style={{
              gridColumn: '1 / -1',
              background: T.gradient,
              color: '#04100b',
              border: 'none',
              borderRadius: 10,
              padding: '10px 14px',
              fontWeight: 800,
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? 'Envoi...' : 'Envoyer demande'}
          </button>
        </form>
      ) : null}

      {isAdminView ? (
        <div
          style={{
            marginBottom: 18,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setAdminFilters((current) => ({ ...current, status: 'pending' }))}
              style={{
                border: adminFilters.status === 'pending' ? 'none' : `1px solid ${T.border}`,
                background: adminFilters.status === 'pending' ? T.gradient : T.card,
                color: adminFilters.status === 'pending' ? '#04100b' : T.text,
                borderRadius: 999,
                padding: '7px 12px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12,
              }}
            >
              Non traitees
            </button>
            <button
              onClick={() => setAdminFilters((current) => ({ ...current, status: 'approved_waiting_installation' }))}
              style={{
                border: adminFilters.status === 'approved_waiting_installation' ? 'none' : '1px solid #f59e0b',
                background: adminFilters.status === 'approved_waiting_installation' ? 'rgba(245,158,11,0.22)' : 'transparent',
                color: '#fbbf24',
                borderRadius: 999,
                padding: '7px 12px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12,
              }}
            >
              En attente installation
            </button>
          </div>

          <select
            value={adminFilters.type}
            onChange={(event) => setAdminFilters((current) => ({ ...current, type: event.target.value }))}
            style={inputStyle}
          >
            <option value="">Tous types</option>
            {REQUEST_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <input
            value={adminFilters.search}
            onChange={(event) => setAdminFilters((current) => ({ ...current, search: event.target.value }))}
            placeholder="Rechercher un agriculteur (nom, email, telephone...)"
            style={inputStyle}
          />
        </div>
      ) : null}

      {error && !adminActionDialog.open && !requestDetailsDialog.open && !farmerConfirmDialog.open ? (
        <div style={{ marginBottom: 12, background: 'rgba(239,68,68,0.1)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: 10 }}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>Chargement...</div>
      ) : displayedItems.length === 0 ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>
          {isAdminView
            ? (adminListMode === 'history' ? 'Aucun historique de demande.' : 'Aucune demande active en attente.')
            : (farmerListMode === 'history' ? 'Aucune demande dans l historique.' : 'Aucune demande active.')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {displayedItems.map((item) => {
            const status = String(item.status || '').toLowerCase();
            const typeLabel = REQUEST_TYPE_LABELS[String(item.type || '').toLowerCase()] || item.type;
            const displayTitle = cleanRequestTitle(item.title);
            const payload = item?.payload_json || {};
            const requesterName = String(item?.farmer_name || '').trim();
            const requesterEmail = String(item?.farmer_email || payload?.contact_email || '').trim();
            const requesterPhone = String(item?.farmer_phone || payload?.contact_phone || '').trim();
            const requesterDisplay = requesterName || requesterEmail || `Utilisateur #${item.farmer_id}`;
            const farmDisplay = String(item?.farm_name || '').trim() || '--';
            const zoneDisplay =
              String(item?.zone_name || '').trim()
              || String(payload?.zone_snapshot?.name || '').trim()
              || String(payload?.selected_zone_name || '').trim()
              || '--';
            const cardTitle = isAdminView
              ? `${typeLabel} - ${requesterDisplay}`
              : (displayTitle || typeLabel);
            const isHistoryMode = !isAdminView && farmerListMode === 'history';
            const style = isHistoryMode && HISTORY_DECISION_STYLE[status]
              ? HISTORY_DECISION_STYLE[status]
              : (
              !isAdminView && FARMER_STATUS_STYLE_OVERRIDES[status]
                ? FARMER_STATUS_STYLE_OVERRIDES[status]
                : STATUS_STYLE[status]
            ) || { color: T.textSub, bg: 'transparent', border: T.border };
            const statusLabel = isHistoryMode && HISTORY_DECISION_LABELS[status]
              ? HISTORY_DECISION_LABELS[status]
              : (
              !isAdminView && FARMER_STATUS_LABEL_OVERRIDES[status]
                ? FARMER_STATUS_LABEL_OVERRIDES[status]
                : STATUS_LABELS[status]
            ) || status;
            const closedAtLabel = CLOSED_AT_LABELS[status] || 'Cloturee le';
            return (
              <div
                key={item.id}
                onClick={() =>
                  openRequestDetailsDialog(item, {
                    requesterDisplay,
                    requesterEmail,
                    requesterPhone,
                    farmDisplay,
                    zoneDisplay,
                  })
                }
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openRequestDetailsDialog(item, {
                      requesterDisplay,
                      requesterEmail,
                      requesterPhone,
                      farmDisplay,
                      zoneDisplay,
                    });
                  }
                }}
                style={{
                  border: `1px solid ${T.border}`,
                  background: T.card,
                  borderRadius: 14,
                  padding: 14,
                  display: 'grid',
                  gap: 10,
                  boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                  borderLeft: `4px solid ${style.border || T.accent}`,
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 900, color: T.text, fontSize: 17 }}>{cardTitle}</div>
                    <div style={{ marginTop: 3, color: T.textMuted, fontSize: 11 }}>
                      {isAdminView ? 'Demande en attente de decision admin' : 'Suivi de votre demande'}
                    </div>
                  </div>
                  <span
                    style={{
                      color: style.color,
                      border: `1px solid ${style.border}`,
                      background: style.bg,
                      borderRadius: 999,
                      fontSize: 11,
                      padding: '3px 10px',
                      fontWeight: 700,
                    }}
                  >
                    {statusLabel}
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 8,
                  }}
                >
                  <MetaItem label="Cree le" value={formatDate(item.created_at)} />
                  {item.closed_at ? <MetaItem label={closedAtLabel} value={formatDate(item.closed_at)} /> : null}
                  {isAdminView ? <MetaItem label="Utilisateur" value={requesterDisplay} /> : null}
                  {isAdminView ? <MetaItem label="Email" value={requesterEmail || '--'} /> : null}
                  {isAdminView ? <MetaItem label="Telephone" value={requesterPhone || '--'} /> : null}
                  {isAdminView ? <MetaItem label="Ferme" value={farmDisplay} /> : null}
                  {isAdminView ? <MetaItem label="Zone" value={zoneDisplay} /> : null}
                </div>

                <div style={{ color: T.textMuted, fontSize: 12, fontWeight: 700 }}>
                  Cliquer pour voir tous les details
                </div>
              </div>
            );
          })}
        </div>
      )}

      {requestDetailsDialog.open && requestDetailsDialog.item ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2100,
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 920,
              maxHeight: '90vh',
              overflowY: 'auto',
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 14,
              padding: 16,
              position: 'relative',
              display: 'grid',
              gap: 12,
            }}
          >
            <button
              type="button"
              onClick={closeRequestDetailsDialog}
              aria-label="Fermer"
              title="Fermer"
              style={{
                position: 'sticky',
                top: 0,
                justifySelf: 'end',
                zIndex: 2,
                width: 34,
                height: 34,
                borderRadius: 10,
                border: `1px solid ${T.border}`,
                background: 'rgba(5,12,9,0.92)',
                color: T.text,
                fontSize: 20,
                lineHeight: '28px',
                fontWeight: 800,
                cursor: 'pointer',
                marginBottom: -46,
              }}
            >
              &times;
            </button>
            {(() => {
              const item = requestDetailsDialog.item;
              const status = String(item?.status || '').toLowerCase();
              const requestType = String(item?.type || '').toLowerCase();
              const typeLabel = REQUEST_TYPE_LABELS[requestType] || item?.type || '--';
              const displayTitle = cleanRequestTitle(item?.title);
              const isHistoryMode = !isAdminView && farmerListMode === 'history';
              const style = isHistoryMode && HISTORY_DECISION_STYLE[status]
                ? HISTORY_DECISION_STYLE[status]
                : (
                !isAdminView && FARMER_STATUS_STYLE_OVERRIDES[status]
                  ? FARMER_STATUS_STYLE_OVERRIDES[status]
                  : STATUS_STYLE[status]
              ) || { color: T.textSub, bg: 'transparent', border: T.border };
              const statusLabel = isHistoryMode && HISTORY_DECISION_LABELS[status]
                ? HISTORY_DECISION_LABELS[status]
                : (
                !isAdminView && FARMER_STATUS_LABEL_OVERRIDES[status]
                  ? FARMER_STATUS_LABEL_OVERRIDES[status]
                  : STATUS_LABELS[status]
              ) || status;

              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 900, color: T.text, fontSize: 19 }}>
                      {isAdminView ? `${typeLabel} - ${requestDetailsDialog.requesterDisplay}` : (displayTitle || typeLabel)}
                    </div>
                    <span
                      style={{
                        color: style.color,
                        border: `1px solid ${style.border}`,
                        background: style.bg,
                        borderRadius: 999,
                        fontSize: 11,
                        padding: '3px 10px',
                        fontWeight: 700,
                      }}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: 8,
                    }}
                  >
                    <MetaItem label="Cree le" value={formatDate(item.created_at)} />
                    {item.closed_at ? <MetaItem label={CLOSED_AT_LABELS[status] || 'Cloturee le'} value={formatDate(item.closed_at)} /> : null}
                    {isAdminView ? <MetaItem label="Utilisateur" value={requestDetailsDialog.requesterDisplay} /> : null}
                    {isAdminView ? <MetaItem label="Email" value={requestDetailsDialog.requesterEmail || '--'} /> : null}
                    {isAdminView ? <MetaItem label="Telephone" value={requestDetailsDialog.requesterPhone || '--'} /> : null}
                    {isAdminView ? <MetaItem label="Ferme" value={requestDetailsDialog.farmDisplay || '--'} /> : null}
                    {isAdminView ? <MetaItem label="Zone" value={requestDetailsDialog.zoneDisplay || '--'} /> : null}
                  </div>

                  {!isNoiseDescription(item.description) ? (
                    <div
                      style={{
                        color: T.text,
                        fontSize: 13,
                        lineHeight: 1.55,
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: `1px solid ${T.border}`,
                        background: 'rgba(255,255,255,0.02)',
                      }}
                    >
                      {item.description}
                    </div>
                  ) : null}

                  {item.admin_note && !isSystemAutoAdminNote(item.admin_note) ? (
                    <div style={{ color: '#a5f3fc', fontSize: 12 }}>
                      {status === 'rejected' || status === 'cancelled' ? 'Raison admin: ' : 'Date action admin: '}
                      {formatAdminInfoValue(item.admin_note)}
                    </div>
                  ) : null}

                  {renderPayloadDetails(item, { isAdminView })}

                  {isAdminView && requestType === 'maintenance_node' ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                      <button
                        onClick={() => openNodeDiagnostic(item, requestDetailsDialog.requesterDisplay, requestDetailsDialog.farmDisplay, requestDetailsDialog.zoneDisplay)}
                        style={{
                          border: '1px solid #22d3ee',
                          background: 'transparent',
                          color: '#22d3ee',
                          borderRadius: 8,
                          padding: '6px 10px',
                          fontSize: 12,
                          cursor: 'pointer',
                        }}
                      >
                        Ouvrir diagnostic noeuds
                      </button>
                    </div>
                  ) : null}

                  {isAdminView && INSTALLATION_REQUEST_TYPES.has(requestType) && ['approved_waiting_installation', 'mark_installed'].includes(status) ? (
                    <div
                      style={{
                        border: '1px solid rgba(245,158,11,0.35)',
                        background: 'rgba(245,158,11,0.10)',
                        color: '#fcd34d',
                        borderRadius: 10,
                        padding: '9px 10px',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      Confirmation automatique: la demande sera cloturee apres reception des donnees reelles du noeud installe.
                    </div>
                  ) : null}

                  {isAdminView ? renderAdminActions(item) : null}

                </>
              );
            })()}
          </div>
        </div>
      ) : null}

      {adminActionDialog.open ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2600,
            padding: 16,
            backdropFilter: 'blur(6px)',
          }}
        >
          {(() => {
            const actionLabel = ADMIN_ACTION_LABELS[adminActionDialog.action] || adminActionDialog.action;
            const actionKey = String(adminActionDialog.action || '').toLowerCase();
            const needsReason = isReasonAction(actionKey);
            const isPasswordStep = Boolean(adminActionDialog.passwordStep);
            const reasonLabel = actionKey === 'cancelled' ? 'Raison d annulation' : 'Raison du refus';
            const firstStepButtonLabel = needsReason ? 'Valider raison' : 'Valider date';
            return (
              <div
                style={{
                  width: '100%',
                  maxWidth: 580,
                  background: 'linear-gradient(180deg, rgba(7,18,13,0.96), rgba(4,10,7,0.98))',
                  border: `1px solid ${T.border}`,
                  borderRadius: 18,
                  padding: 18,
                  boxShadow: '0 28px 52px rgba(0,0,0,0.5)',
                  display: 'grid',
                  gap: 12,
                  position: 'relative',
                }}
              >
                <button
                  type="button"
                  onClick={closeAdminActionDialog}
                  disabled={adminActionDialog.busy}
                  aria-label="Fermer"
                  title="Fermer"
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    border: `1px solid ${T.border}`,
                    background: 'rgba(5,12,9,0.92)',
                    color: T.text,
                    fontSize: 20,
                    lineHeight: '28px',
                    fontWeight: 800,
                    cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                    opacity: adminActionDialog.busy ? 0.55 : 1,
                  }}
                >
                  &times;
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', paddingRight: 44 }}>
                  <div>
                    <div style={{ fontSize: 19, fontWeight: 900, color: T.text }}>Validation administrateur</div>
                    <div style={{ color: T.textSub, fontSize: 13, marginTop: 3 }}>
                      Action: <strong style={{ color: T.text }}>{actionLabel}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        borderRadius: 999,
                        padding: '4px 10px',
                        fontWeight: 800,
                        border: `1px solid ${!adminActionDialog.passwordStep ? '#22c55e77' : T.border}`,
                        background: !adminActionDialog.passwordStep ? 'rgba(34,197,94,0.16)' : 'rgba(255,255,255,0.03)',
                        color: !adminActionDialog.passwordStep ? '#86efac' : T.textMuted,
                      }}
                    >
                      1/2 Details
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        borderRadius: 999,
                        padding: '4px 10px',
                        fontWeight: 800,
                        border: `1px solid ${adminActionDialog.passwordStep ? '#22d3ee77' : T.border}`,
                        background: adminActionDialog.passwordStep ? 'rgba(34,211,238,0.16)' : 'rgba(255,255,255,0.03)',
                        color: adminActionDialog.passwordStep ? '#67e8f9' : T.textMuted,
                      }}
                    >
                      2/2 Mot de passe
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    border: `1px solid ${T.border}`,
                    background: 'rgba(255,255,255,0.02)',
                    borderRadius: 12,
                    padding: 11,
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  {!isPasswordStep ? (
                    needsReason ? (
                      <CompactField label={`${reasonLabel} (obligatoire)`} fullWidth>
                        <textarea
                          value={adminActionDialog.reason}
                          onChange={(event) => setAdminActionDialog((current) => ({ ...current, reason: event.target.value, error: '' }))}
                          rows={3}
                          placeholder={actionKey === 'cancelled' ? 'Ex: demande annulee apres verification admin.' : 'Ex: informations insuffisantes pour valider.'}
                          style={{ ...inputStyle, resize: 'vertical' }}
                        />
                      </CompactField>
                    ) : (
                      <CompactField label="Date action (obligatoire)" fullWidth>
                        <input
                          type="date"
                          value={adminActionDialog.actionDate}
                          min={isInstallationDateAction(adminActionDialog.action) ? todayInputDate() : undefined}
                          onChange={(event) => setAdminActionDialog((current) => ({ ...current, actionDate: event.target.value, error: '' }))}
                          style={inputStyle}
                        />
                      </CompactField>
                    )
                  ) : (
                    <CompactField label={needsReason ? `${reasonLabel} confirmee` : 'Date confirmee'} fullWidth>
                      <div
                        style={{
                          ...inputStyle,
                          minHeight: 40,
                          display: 'flex',
                          alignItems: 'center',
                        }}
                      >
                        {needsReason ? (adminActionDialog.reason || '--') : (adminActionDialog.actionDate || '--')}
                      </div>
                    </CompactField>
                  )}

                  {isPasswordStep ? (
                    <CompactField label="Mot de passe admin (obligatoire)" fullWidth>
                      <input
                        type="password"
                        name="adminPassword"
                        autoComplete="current-password"
                        autoFocus
                        value={adminActionDialog.adminPassword}
                        onChange={(event) => setAdminActionDialog((current) => ({ ...current, adminPassword: event.target.value, error: '' }))}
                        placeholder="Saisir le mot de passe administrateur"
                        style={inputStyle}
                      />
                    </CompactField>
                  ) : null}
                </div>

                {isPasswordStep ? (
                  <div
                    style={{
                      border: '1px solid rgba(34,211,238,0.35)',
                      background: 'rgba(34,211,238,0.10)',
                      color: '#a5f3fc',
                      borderRadius: 10,
                      padding: '9px 10px',
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    Verification de securite: confirmez votre mot de passe pour appliquer cette action.
                  </div>
                ) : null}

                {adminActionDialog.error ? (
                  <div
                    style={{
                      background: 'rgba(239,68,68,0.12)',
                      color: '#fca5a5',
                      border: '1px solid rgba(239,68,68,0.35)',
                      borderRadius: 10,
                      padding: 10,
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {adminActionDialog.error}
                  </div>
                ) : null}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2 }}>
                  <button
                    onClick={closeAdminActionDialog}
                    disabled={adminActionDialog.busy}
                    style={{
                      border: `1px solid ${T.border}`,
                      background: 'transparent',
                      color: T.textSub,
                      borderRadius: 9,
                      padding: '8px 12px',
                      cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Fermer
                  </button>
                  {isPasswordStep ? (
                    <button
                      onClick={() =>
                        setAdminActionDialog((current) => ({ ...current, passwordStep: false, adminPassword: '', error: '' }))
                      }
                      disabled={adminActionDialog.busy}
                      style={{
                        border: `1px solid ${T.border}`,
                        background: 'transparent',
                        color: T.textSub,
                        borderRadius: 9,
                        padding: '8px 12px',
                        cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Retour
                    </button>
                  ) : null}
                  <button
                    onClick={isPasswordStep ? confirmAdminAction : continueAdminAction}
                    disabled={adminActionDialog.busy}
                    style={{
                      border: 'none',
                      background: T.gradient,
                      color: '#04100b',
                      borderRadius: 9,
                      padding: '8px 14px',
                      fontWeight: 900,
                      cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                      opacity: adminActionDialog.busy ? 0.75 : 1,
                    }}
                  >
                    {adminActionDialog.busy ? 'Traitement...' : (isPasswordStep ? 'Confirmer action' : firstStepButtonLabel)}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      ) : null}

      {/* Farmer Confirm Dialog */}
      {farmerConfirmDialog.open && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            backdropFilter: 'blur(10px)',
          }}
        >
          <div
            style={{
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 24,
              padding: 30,
              width: '100%',
              maxWidth: 400,
              boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: 25 }}>
              <div
                style={{
                  background: 'rgba(212,175,55,0.1)',
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 15px',
                }}
              >
                <i className="fas fa-shield-alt" style={{ color: T.gold, fontSize: 24 }}></i>
              </div>
              <h3 style={{ margin: 0, color: T.text, fontSize: 20 }}>Confirmation de Securite</h3>
              <p style={{ margin: '8px 0 0', color: T.textMuted, fontSize: 13 }}>
                Veuillez confirmer votre mot de passe pour envoyer cette demande.
              </p>
            </div>

            <input
              type="password"
              placeholder="Votre mot de passe"
              value={farmerConfirmDialog.password}
              onChange={(e) => setFarmerConfirmDialog((c) => ({ ...c, password: e.target.value }))}
              style={{
                ...inputStyle,
                marginBottom: 15,
                textAlign: 'center',
              }}
              autoFocus
            />

            {farmerConfirmDialog.error && (
              <div
                style={{
                  color: '#f87171',
                  fontSize: 12,
                  textAlign: 'center',
                  marginBottom: 15,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                {farmerConfirmDialog.error}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 12 }}>
              <button
                type="button"
                onClick={() => setFarmerConfirmDialog({ open: false, password: '', error: '', busy: false, body: null })}
                disabled={farmerConfirmDialog.busy}
                style={{
                  background: 'transparent',
                  color: T.textMuted,
                  border: `1px solid ${T.border}`,
                  padding: '12px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                ANNULER
              </button>
              <button
                type="button"
                onClick={onConfirmFarmerRequest}
                disabled={farmerConfirmDialog.busy}
                style={{
                  background: 'linear-gradient(135deg, #d4af37, #f1c40f)',
                  color: '#000',
                  border: 'none',
                  padding: '12px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 800,
                }}
              >
                {farmerConfirmDialog.busy ? 'VERIFICATION...' : 'CONFIRMER L\'ENVOI'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


