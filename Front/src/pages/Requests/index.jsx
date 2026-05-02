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

const STATUS_LABELS = {
  pending: 'En attente',
  approved: 'Approuvee',
  approved_waiting_installation: 'Approuvee - installation',
  mark_installed: 'Installee',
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
  mark_installed: 'Marquer installee',
  complete: 'Terminer',
};

const ADMIN_FILTER_DEFAULT = { status: '', type: '', priority: '' };
const ACTIVE_STATUSES = new Set(['pending', 'approved', 'approved_waiting_installation', 'mark_installed']);
const CLOSED_STATUSES = new Set(['completed', 'rejected', 'cancelled']);
const HISTORY_DECISION_LABELS = {
  completed: 'Approuvee',
  rejected: 'Refusee',
  cancelled: 'Refusee',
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
const APPROVED_HISTORY_STATUSES = new Set(['completed']);
const REFUSED_STATUSES = new Set(['rejected', 'cancelled']);

function formatDate(value) {
  if (!value) return '--';
  try {
    return new Date(value).toLocaleString('fr-FR');
  } catch {
    return value;
  }
}

function toPositiveNumber(value) {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function toHectares(value) {
  const parsed = toPositiveNumber(value);
  if (!parsed) return null;
  return Number(parsed.toFixed(6));
}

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

function zoneNameToIndex(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const match = raw.match(/^(?:zone\s+)?([a-z]+)$/i);
  if (!match) return null;
  const letters = match[1].toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function formatCultureLabel(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  const spaced = clean.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function CompactField({ label, children, fullWidth = false }) {
  return (
    <div style={fullWidth ? { gridColumn: '1 / -1' } : undefined}>
      <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>{label}</div>
      {children}
    </div>
  );
}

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

function zoneLabel(zone) {
  const culture = zone?.culture_type ? ` | ${zone.culture_type}` : '';
  const surface = zone?.surface != null ? ` | ${zone.surface} ha` : '';
  return `${zone?.name || `Zone ${zone?.id}`}${culture}${surface}`;
}

function renderPayloadDetails(item) {
  const payload = item?.payload_json || {};
  const type = String(item?.type || '').toLowerCase();
  const lines = [];

  if (payload.contact_phone) lines.push(`Contact: ${payload.contact_phone}`);

  if (type === 'maintenance_node') {
    const snap = payload.node_snapshot || {};
    if (snap.zone_name) lines.push(`Zone: ${snap.zone_name}`);
    if (!snap.zone_name && payload.zone_snapshot?.name) lines.push(`Zone: ${payload.zone_snapshot.name}`);
    if (!snap.zone_name && payload.selected_zone_name) lines.push(`Zone: ${payload.selected_zone_name}`);
  }

  if (type === 'extension_zone') {
    if (payload.requested_zone_name) lines.push(`Nouvelle zone: ${payload.requested_zone_name}`);
    if (payload.culture_type) lines.push(`Culture: ${payload.culture_type}`);
    if (payload.requested_surface_input != null && payload.requested_surface_unit) {
      const sameAsHectare =
        payload.requested_surface_unit === 'ha'
        && Number.isFinite(Number(payload.requested_surface_input))
        && Number.isFinite(Number(payload.requested_surface))
        && Math.abs(Number(payload.requested_surface_input) - Number(payload.requested_surface)) < 1e-9;
      if (sameAsHectare) {
        lines.push(`Surface demandee: ${payload.requested_surface} ha`);
      } else {
        lines.push(`Surface demandee: ${payload.requested_surface_input} ${payload.requested_surface_unit} (~${payload.requested_surface} ha)`);
      }
    } else if (payload.requested_surface != null) {
      lines.push(`Surface demandee: ${payload.requested_surface} ha`);
    }
    if (payload.soil_type) lines.push(`Sol: ${payload.soil_type}`);
  }

  if (type === 'modification_zone') {
    const current = payload.current_zone || {};
    const desired = payload.desired_changes || {};
    if (Object.keys(current).length) {
      lines.push(`Etat actuel: ${current.name || `Zone ${current.id}`} | Culture=${current.culture_type || '--'} | Surface=${current.surface ?? '--'} | Sol=${current.soil_type_override || '--'}`);
    }
    if (Object.keys(desired).length) {
      lines.push(`Souhaite: ${Object.entries(desired).map(([k, v]) => `${k}=${v}`).join(' | ')}`);
    }
  }

  if (type === 'reduction_zone') {
    const current = payload.current_zone || {};
    if (Object.keys(current).length) {
      lines.push(`Zone actuelle: ${current.name || `Zone ${current.id}`} | Surface=${current.surface ?? '--'} ha`);
    }
    if (payload.action_mode) lines.push(`Action: ${payload.action_mode}`);
    if (payload.new_surface_input != null && payload.new_surface_unit) {
      const sameAsHectare =
        payload.new_surface_unit === 'ha'
        && Number.isFinite(Number(payload.new_surface_input))
        && Number.isFinite(Number(payload.new_surface))
        && Math.abs(Number(payload.new_surface_input) - Number(payload.new_surface)) < 1e-9;
      if (sameAsHectare) {
        lines.push(`Nouvelle surface: ${payload.new_surface} ha`);
      } else {
        lines.push(`Nouvelle surface: ${payload.new_surface_input} ${payload.new_surface_unit} (~${payload.new_surface} ha)`);
      }
    } else if (payload.new_surface != null) {
      lines.push(`Nouvelle surface: ${payload.new_surface} ha`);
    }
  }

  if (!lines.length) return null;
  return (
    <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
      {lines.map((line) => (
        <div key={line} style={{ color: '#a5f3fc', fontSize: 12 }}>
          {line}
        </div>
      ))}
    </div>
  );
}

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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [adminFilters, setAdminFilters] = useState(ADMIN_FILTER_DEFAULT);
  const [adminListMode, setAdminListMode] = useState('active');
  const [adminHistoryDecision, setAdminHistoryDecision] = useState('approved');
  const [farmerListMode, setFarmerListMode] = useState('active');
  const [adminActionDialog, setAdminActionDialog] = useState({
    open: false,
    requestId: null,
    action: '',
    note: '',
    busy: false,
  });

  const [zones, setZones] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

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
        const historical = items.filter((item) =>
          CLOSED_STATUSES.has(String(item?.status || '').toLowerCase())
        );
        if (adminHistoryDecision === 'refused') {
          return historical.filter((item) =>
            REFUSED_STATUSES.has(String(item?.status || '').toLowerCase())
          );
        }
        return historical.filter((item) =>
          APPROVED_HISTORY_STATUSES.has(String(item?.status || '').toLowerCase())
        );
      }
      return items.filter((item) => ACTIVE_STATUSES.has(String(item?.status || '').toLowerCase()));
    }
    if (farmerListMode === 'history') {
      return items.filter((item) => CLOSED_STATUSES.has(String(item?.status || '').toLowerCase()));
    }
    return items.filter((item) => ACTIVE_STATUSES.has(String(item?.status || '').toLowerCase()));
  }, [adminHistoryDecision, adminListMode, farmerListMode, isAdminView, items]);

  const inputStyle = InputStyle();

  const zonesById = useMemo(() => new Map((zones || []).map((z) => [String(z.id), z])), [zones]);
  const cultureOptions = useMemo(() => {
    const map = new Map((CULTURES || []).map((item) => [String(item.value || '').trim(), item.label || formatCultureLabel(item.value)]));
    (zones || []).forEach((zone) => {
      const key = String(zone?.culture_type || '').trim();
      if (key && !map.has(key)) {
        map.set(key, formatCultureLabel(key));
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [zones]);
  const soilOptions = useMemo(() => {
    const set = new Set((SOIL_TYPES || []).map((soil) => String(soil || '').trim()).filter(Boolean));
    const farmSoil = String(user?.farm?.soil_type || user?.soil_type || '').trim();
    if (farmSoil) set.add(farmSoil);
    (zones || []).forEach((zone) => {
      const zoneSoil = String(zone?.soil_type_override || '').trim();
      if (zoneSoil) set.add(zoneSoil);
    });
    return Array.from(set);
  }, [zones, user?.farm?.soil_type, user?.soil_type]);
  const nextAutoZoneName = useMemo(() => {
    const indexes = (zones || []).map((zone) => zoneNameToIndex(zone?.name)).filter((idx) => idx != null);
    const nextIndex = indexes.length ? Math.max(...indexes) + 1 : zones.length;
    return `Zone ${indexToLetters(nextIndex)}`;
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
    if (adminListMode !== 'active') return '';
    const params = new URLSearchParams();
    if (adminFilters.status) params.set('status', adminFilters.status);
    if (adminFilters.type) params.set('type', adminFilters.type);
    if (adminFilters.priority) params.set('priority', adminFilters.priority);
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
    setForm((current) => {
      if (current.type !== 'extension_zone') return current;
      if (current.extension_zone_name === nextAutoZoneName) return current;
      return { ...current, extension_zone_name: nextAutoZoneName };
    });
  }, [nextAutoZoneName]);

  const resetForm = () => {
      setForm({
        type: 'maintenance_node',
        description: '',
      selected_maintenance_zone_id: '',
      extension_zone_name: nextAutoZoneName,
      extension_culture_type: CULTURES[0]?.value || '',
      extension_surface: '',
      extension_soil_type: '',
      modification_zone_id: '',
      modification_surface: '',
      reduction_zone_id: '',
      reduction_mode: 'reduce',
      reduction_new_surface: '',
    });
  };

  const onTypeChange = (value) => {
    setForm((current) => ({
      ...current,
      type: value,
      extension_zone_name: value === 'extension_zone' ? nextAutoZoneName : current.extension_zone_name,
    }));
  };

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
        description,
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
          throw new Error(`La nouvelle surface doit etre inferieure a ${currentSurface} ha.`);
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

  const onCreateRequest = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const body = buildFarmerRequestPayload();
      const response = await fetch(`${API_URL}/api/requests`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(body),
      });

      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Creation de demande impossible.');
      }

      resetForm();
      setShowCreate(false);
      await fetchRequests();
      await fetchFarmerFormData();
    } catch (err) {
      setError(err.message || 'Creation de demande impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  const runAdminAction = async (requestId, action, note = '') => {
    setError('');
    try {
      let endpoint = '';
      let method = 'PATCH';
      let body = {};

      if (action === 'mark_installed') {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/mark-installed`;
        method = 'POST';
        body = { status: 'mark_installed', note };
      } else if (action === 'complete') {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/complete`;
        method = 'POST';
        body = { status: 'completed', note };
      } else {
        endpoint = `${API_URL}/api/admin/requests/${requestId}/status`;
        body = { status: action, note };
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
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Action admin impossible.');
      }

      await fetchRequests();
      return true;
    } catch (err) {
      setError(err.message || 'Action admin impossible.');
      return false;
    }
  };

  const openAdminActionDialog = (requestId, action) => {
    setAdminActionDialog({
      open: true,
      requestId,
      action,
      note: '',
      busy: false,
    });
  };

  const closeAdminActionDialog = () => {
    setAdminActionDialog((current) => {
      if (current.busy) return current;
      return { open: false, requestId: null, action: '', note: '', busy: false };
    });
  };

  const confirmAdminAction = async () => {
    if (!adminActionDialog.requestId || !adminActionDialog.action) return;
    setAdminActionDialog((current) => ({ ...current, busy: true }));
    const ok = await runAdminAction(
      adminActionDialog.requestId,
      adminActionDialog.action,
      (adminActionDialog.note || '').trim()
    );
    setAdminActionDialog({
      open: false,
      requestId: null,
      action: '',
      note: '',
      busy: false,
    });
    if (!ok) return;
  };

  const renderAdminActions = (item) => {
    const status = String(item.status || '').toLowerCase();
    const requestType = String(item.type || '').toLowerCase();
    const buttons = [];
    const installationRequiredTypes = new Set(['maintenance_node', 'extension_zone']);

    if (status === 'pending') {
      buttons.push({ key: 'approved', label: 'Approuver', color: '#4ade80' });
      buttons.push({ key: 'rejected', label: 'Refuser', color: T.danger });
    } else if (status === 'approved') {
      if (installationRequiredTypes.has(requestType)) {
        buttons.push({ key: 'approved_waiting_installation', label: 'En attente installation', color: '#f59e0b' });
      } else {
        buttons.push({ key: 'complete', label: 'Terminer', color: '#4ade80' });
      }
      buttons.push({ key: 'cancelled', label: 'Annuler', color: '#f87171' });
    } else if (status === 'approved_waiting_installation') {
      buttons.push({ key: 'mark_installed', label: 'Marquer installee', color: '#22d3ee' });
      buttons.push({ key: 'cancelled', label: 'Annuler', color: '#f87171' });
    } else if (status === 'mark_installed') {
      buttons.push({ key: 'complete', label: 'Terminer', color: '#4ade80' });
      buttons.push({ key: 'cancelled', label: 'Annuler', color: '#f87171' });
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
        {!isAdminView ? (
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
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setAdminListMode('active')}
              style={{
                border: adminListMode === 'active' ? 'none' : `1px solid ${T.border}`,
                background: adminListMode === 'active' ? T.gradient : T.card,
                color: adminListMode === 'active' ? '#04100b' : T.text,
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              Actives
            </button>
            <button
              onClick={() => {
                setAdminListMode('history');
              }}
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
              Historique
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
              <CompactField label="Surface demandee">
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
              <CompactField label="Nouvelle surface">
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
                <CompactField label="Nouvelle surface">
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

          <CompactField label="Description" fullWidth>
            <textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="Details utiles pour validation"
              rows={3}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </CompactField>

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

      {isAdminView && adminListMode === 'active' ? (
        <div
          style={{
            marginBottom: 18,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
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

          <select
            value={adminFilters.priority}
            onChange={(event) => setAdminFilters((current) => ({ ...current, priority: event.target.value }))}
            style={inputStyle}
          >
            <option value="">Toutes priorites</option>
            <option value="low">Basse</option>
            <option value="medium">Moyenne</option>
            <option value="high">Haute</option>
          </select>
        </div>
      ) : null}

      {isAdminView && adminListMode === 'history' ? (
        <div
          style={{
            marginBottom: 18,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
          <button
            onClick={() => setAdminHistoryDecision('approved')}
            style={{
              border: adminHistoryDecision === 'approved' ? 'none' : `1px solid ${T.border}`,
              background: adminHistoryDecision === 'approved' ? T.gradient : T.card,
              color: adminHistoryDecision === 'approved' ? '#04100b' : T.text,
              borderRadius: 10,
              padding: '10px 12px',
              cursor: 'pointer',
              fontWeight: 700,
              textAlign: 'left',
            }}
          >
            Approuvees
          </button>
          <button
            onClick={() => setAdminHistoryDecision('refused')}
            style={{
              border: adminHistoryDecision === 'refused' ? 'none' : `1px solid ${T.border}`,
              background: adminHistoryDecision === 'refused' ? T.gradient : T.card,
              color: adminHistoryDecision === 'refused' ? '#04100b' : T.text,
              borderRadius: 10,
              padding: '10px 12px',
              cursor: 'pointer',
              fontWeight: 700,
              textAlign: 'left',
            }}
          >
            Refusees
          </button>
        </div>
      ) : null}

      {error ? (
        <div style={{ marginBottom: 12, background: 'rgba(239,68,68,0.1)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: 10 }}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>Chargement...</div>
      ) : visibleItems.length === 0 ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>
          {isAdminView && adminListMode === 'history' && adminHistoryDecision === 'refused'
            ? 'Aucune demande refusee dans l historique.'
            : isAdminView && adminListMode === 'history' && adminHistoryDecision === 'approved'
              ? 'Aucune demande approuvee dans l historique.'
              : (isAdminView ? adminListMode === 'history' : farmerListMode === 'history')
              ? 'Aucune demande dans l historique.'
              : 'Aucune demande active.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visibleItems.map((item) => {
            const status = String(item.status || '').toLowerCase();
            const isHistoryMode = isAdminView ? adminListMode === 'history' : farmerListMode === 'history';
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
              <div key={item.id} style={{ border: `1px solid ${T.border}`, background: T.card, borderRadius: 12, padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 800, color: T.text }}>{item.title}</div>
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

                <div style={{ marginTop: 6, color: T.textSub, fontSize: 13 }}>
                  Type: <strong style={{ color: T.text }}>{item.type}</strong>
                </div>
                <div style={{ marginTop: 4, color: T.textSub, fontSize: 13 }}>
                  Cree le: {formatDate(item.created_at)}
                </div>
                {item.closed_at ? (
                  <div style={{ marginTop: 4, color: T.textSub, fontSize: 13 }}>
                    {closedAtLabel}: {formatDate(item.closed_at)}
                  </div>
                ) : null}
                {isAdminView ? (
                  <div style={{ marginTop: 4, color: T.textSub, fontSize: 13 }}>
                    Agriculteur #{item.farmer_id} | Ferme #{item.farm_id || '--'} | Zone #{item.zone_id || '--'}
                  </div>
                ) : null}
                {item.description ? (
                  <div style={{ marginTop: 8, color: T.text, fontSize: 13, lineHeight: 1.55 }}>{item.description}</div>
                ) : null}
                {item.admin_note ? (
                  <div style={{ marginTop: 8, color: '#a5f3fc', fontSize: 12 }}>
                    Note admin: {item.admin_note}
                  </div>
                ) : null}
                {renderPayloadDetails(item)}
                {isAdminView ? renderAdminActions(item) : null}
              </div>
            );
          })}
        </div>
      )}

      {adminActionDialog.open ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 520,
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 14,
              padding: 16,
            }}
          >
            <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 8 }}>
              Confirmer l action
            </div>
            <div style={{ color: T.textSub, fontSize: 13, marginBottom: 12 }}>
              Action: <strong style={{ color: T.text }}>{ADMIN_ACTION_LABELS[adminActionDialog.action] || adminActionDialog.action}</strong>
            </div>

            <CompactField label="Note admin (optionnel)" fullWidth>
              <textarea
                value={adminActionDialog.note}
                onChange={(event) => setAdminActionDialog((current) => ({ ...current, note: event.target.value }))}
                rows={3}
                placeholder="Ex: Intervention prevue demain matin"
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </CompactField>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button
                onClick={closeAdminActionDialog}
                disabled={adminActionDialog.busy}
                style={{
                  border: `1px solid ${T.border}`,
                  background: 'transparent',
                  color: T.textSub,
                  borderRadius: 8,
                  padding: '8px 12px',
                  cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                }}
              >
                Annuler
              </button>
              <button
                onClick={confirmAdminAction}
                disabled={adminActionDialog.busy}
                style={{
                  border: 'none',
                  background: T.gradient,
                  color: '#04100b',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontWeight: 800,
                  cursor: adminActionDialog.busy ? 'not-allowed' : 'pointer',
                  opacity: adminActionDialog.busy ? 0.75 : 1,
                }}
              >
                {adminActionDialog.busy ? 'Traitement...' : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
