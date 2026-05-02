import { useEffect, useMemo, useState, memo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../utils/helpers';
import { API_URL } from '../../config/api';
import { CULTURES, SF_CSS } from './constants';
import { InputField } from './components';
import { SOIL_TYPES } from '../Signup/constants';
import { getAuthToken } from '../../utils/authToken';

const StaticStyles = memo(() => <style>{SF_CSS}</style>);
const SENSITIVE_FIELDS = ['total_surface', 'soil_type'];

const num = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const parsed = Number(text.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};
const txt = (value) => String(value ?? '').trim();
const headers = (token) => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) });
const indexToLetters = (index) => {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
};

const zoneNameToIndex = (name) => {
  const raw = txt(name);
  if (!raw) return null;
  const m = raw.match(/^(?:zone\s+)?([a-z]+)$/i);
  if (!m) return null;
  const letters = m[1].toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
};

const mapZone = (zone, nodes = []) => ({
  id: zone.id,
  name: zone.name ?? '',
  cultureType: zone.culture_type ?? 'tomate',
  surface: zone.surface != null ? String(zone.surface) : '',
  nodeIds: nodes.map((n) => n.node_id).join(', '),
  cultureJustification: zone.culture_justification ?? '',
  soilTypeOverride: zone.soil_type_override ?? '',
});

export default function SettingsFarmSetup() {
  const { user, updateUser } = useAuth();
  const [editMode, setEditMode] = useState(null); // null | 'all'
  const [farmData, setFarmData] = useState({ farmId: null, farmName: '', location: '', soilType: '', totalSurface: '', zones: [] });
  const [capacity, setCapacity] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadingSave, setLoadingSave] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [pendingFarmSave, setPendingFarmSave] = useState(false);
  const [reauthAction, setReauthAction] = useState(null); // null | 'farm-save' | 'zone-save' | 'zone-delete'
  const [originalValues, setOriginalValues] = useState(null);
  const [sensitiveChanges, setSensitiveChanges] = useState([]);

  const [zoneEditor, setZoneEditor] = useState(null); // {mode:'add'|'edit', zoneId, ...}
  const [verificationResult, setVerificationResult] = useState(null);
  const [zoneDeleteTarget, setZoneDeleteTarget] = useState(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');

  const api = async (url, options = {}) => {
    const token = getAuthToken();
    const merged = {
      ...options,
      headers: { ...headers(token), ...(options.headers || {}) },
    };
    const res = await fetch(url, merged);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.detail || `Erreur HTTP ${res.status}`);
    return body;
  };

  const showSuccess = (message) => {
    setSuccessMsg(message);
    window.setTimeout(() => setSuccessMsg(''), 2000);
  };

  const emitConfigChanged = () => {
    window.dispatchEvent(new CustomEvent('farm-config-changed'));
  };

  const loadAll = async () => {
    if (!user?.id) return;
    setLoadingData(true);
    setError('');
    try {
      const token = getAuthToken();
      const farms = await api(`${API_URL}/api/farms/user/${user.id}`, { headers: headers(token) });
      const farm = farms?.[0];
      if (!farm) return;
      const zones = await api(`${API_URL}/api/zones/farm/${farm.id}`);
      const nodeLists = await Promise.all(
        zones.map(async (z) => {
          try {
            return await api(`${API_URL}/api/nodes/zone/${z.id}`);
          } catch {
            return [];
          }
        })
      );
      setFarmData({
        farmId: farm.id,
        farmName: farm.farm_name ?? '',
        location: farm.location ?? '',
        soilType: farm.soil_type ?? '',
        totalSurface: farm.total_surface != null ? String(farm.total_surface) : '',
        zones: zones.map((z, i) => mapZone(z, nodeLists[i])),
      });
      setCapacity(await api(`${API_URL}/api/farms/${farm.id}/capacity`));
      updateUser({ farmId: farm.id, farmName: farm.farm_name ?? '', farm: { id: farm.id, farmName: farm.farm_name ?? '' } });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!error) return undefined;
    const timer = window.setTimeout(() => setError(''), 3000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (!successMsg) return undefined;
    const timer = window.setTimeout(() => setSuccessMsg(''), 2500);
    return () => window.clearTimeout(timer);
  }, [successMsg]);

  const totalUsed = useMemo(() => capacity?.used_surface ?? 0, [capacity]);
  const totalFarm = useMemo(() => capacity?.total_surface ?? num(farmData.totalSurface) ?? 0, [capacity, farmData.totalSurface]);
  const remaining = useMemo(() => capacity?.remaining_surface ?? Math.max(totalFarm - totalUsed, 0), [capacity, totalFarm, totalUsed]);
  const soilTypeOptions = useMemo(() => {
    const current = txt(farmData.soilType);
    if (!current) return SOIL_TYPES;
    return SOIL_TYPES.includes(current) ? SOIL_TYPES : [current, ...SOIL_TYPES];
  }, [farmData.soilType]);
  const zoneSoilTypeOptions = useMemo(() => {
    const current = txt(zoneEditor?.soilTypeOverride);
    if (!current) return SOIL_TYPES;
    return SOIL_TYPES.includes(current) ? SOIL_TYPES : [current, ...SOIL_TYPES];
  }, [zoneEditor?.soilTypeOverride]);
  const isEditMode = editMode === 'all';

  const setFarmField = (key, val) => setFarmData((s) => ({ ...s, [key]: val }));

  const openEditMode = () => {
    setEditMode('all');
    setError('');
    setOriginalValues({
      farm_name: txt(farmData.farmName),
      total_surface: num(farmData.totalSurface),
      soil_type: txt(farmData.soilType) || null,
      location: txt(farmData.location) || null,
    });
    setSensitiveChanges([]);
  };

  const closeEdit = () => {
    setEditMode(null);
    setZoneEditor(null);
    setVerificationResult(null);
    setReauthOpen(false);
    setConfirmChecked(false);
    setPendingFarmSave(false);
  };

  const validateFarmDraft = () => {
    const farmName = txt(farmData.farmName);
    const surface = num(farmData.totalSurface);
    const selectedSoilType = txt(farmData.soilType);

    if (!farmName || farmName.length < 2) {
      setError('Le nom de la ferme est obligatoire (min 2 caracteres).');
      return false;
    }
    if (!selectedSoilType || !soilTypeOptions.includes(selectedSoilType)) {
      setError('Veuillez choisir un type de sol valide depuis la liste.');
      return false;
    }
    if (surface == null || surface <= 0) {
      setError('La surface totale doit etre un nombre positif.');
      return false;
    }
    if (surface < totalUsed) {
      setError(`La surface totale ne peut pas etre inferieure a ${totalUsed} hectare.`);
      return false;
    }
    return true;
  };

  const requestFarmSave = () => {
    setError('');
    if (!validateFarmDraft()) {
      return;
    }
    const currentValues = {
      farm_name: txt(farmData.farmName),
      total_surface: num(farmData.totalSurface),
      soil_type: txt(farmData.soilType) || null,
      location: txt(farmData.location) || null,
    };
    const baseValues = originalValues ? { ...originalValues } : currentValues;

    const hasAnyChange =
      (baseValues.farm_name || '') !== (currentValues.farm_name || '') ||
      baseValues.total_surface !== currentValues.total_surface ||
      (baseValues.soil_type || '') !== (currentValues.soil_type || '');

    if (!hasAnyChange) {
      setError('Aucune modification detectee.');
      return;
    }
    const changes = [];
    if ((baseValues.farm_name || '') !== (currentValues.farm_name || '')) {
      changes.push(`Nom de la ferme: ${baseValues.farm_name || '-'} -> ${currentValues.farm_name || '-'}`);
    }

    if (SENSITIVE_FIELDS.includes('total_surface') && baseValues.total_surface !== currentValues.total_surface) {
      changes.push(`Surface totale: ${baseValues.total_surface ?? '-'} hectare -> ${currentValues.total_surface ?? '-'} hectare`);
    }
    if (SENSITIVE_FIELDS.includes('soil_type') && (baseValues.soil_type || '') !== (currentValues.soil_type || '')) {
      changes.push(`Type de sol: ${baseValues.soil_type || '-'} -> ${currentValues.soil_type || '-'}`);
    }

    setSensitiveChanges(changes);
    setPendingFarmSave(true);
    setReauthPassword('');
    setConfirmChecked(false);
    setReauthAction('farm-save');
    setReauthOpen(true);
  };

  const performZoneSave = async () => {
    if (!zoneEditor || !verificationResult?.valid) return;
    const selectedZoneSoilType = txt(zoneEditor.soilTypeOverride);
    if (selectedZoneSoilType && !SOIL_TYPES.includes(selectedZoneSoilType)) {
      setError('Veuillez choisir un type de sol de zone valide depuis la liste.');
      return;
    }
    const payload = {
      farm_id: farmData.farmId,
      name: txt(zoneEditor.name),
      culture_type: zoneEditor.cultureType,
      culture_justification: txt(zoneEditor.cultureJustification) || null,
      surface: num(zoneEditor.surface),
      soil_type_override: txt(zoneEditor.soilTypeOverride) || null,
      reason: txt(zoneEditor.reason) || null,
      gps_lat: null,
      gps_lng: null,
    };
    let savedZone;
    if (zoneEditor.mode === 'add') {
      const res = await api(`${API_URL}/api/zones`, { method: 'POST', body: JSON.stringify(payload) });
      savedZone = res.zone ?? res;
    } else {
      const res = await api(`${API_URL}/api/zones/${zoneEditor.zoneId}`, { method: 'PUT', body: JSON.stringify(payload) });
      savedZone = res.zone ?? res;
    }

    const desiredNodeIds = String(zoneEditor.nodeIds || '')
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean);
    const currentNodes = await api(`${API_URL}/api/nodes/zone/${savedZone.id}`);
    const currentIds = currentNodes.map((n) => n.node_id);
    const toDelete = currentNodes.filter((n) => !desiredNodeIds.includes(n.node_id));
    const toAdd = desiredNodeIds.filter((id) => !currentIds.includes(id));
    await Promise.all(
      toDelete.map((n) =>
        api(`${API_URL}/api/nodes/${n.node_id}/status?status=inactive`, { method: 'PATCH' })
      )
    );
    for (const id of toAdd) {
      await api(`${API_URL}/api/nodes`, { method: 'POST', body: JSON.stringify({ zone_id: savedZone.id, node_id: id, name: id }) });
    }

    setZoneEditor(null);
    setVerificationResult(null);
    await loadAll();
    emitConfigChanged();
    showSuccess('Zone enregistree avec succes.');
  };

  const performZoneDelete = async () => {
    if (!zoneDeleteTarget) return;
    await api(`${API_URL}/api/zones/${zoneDeleteTarget.id}`, { method: 'DELETE' });
    setFarmData((s) => ({ ...s, zones: s.zones.filter((z) => z.id !== zoneDeleteTarget.id) }));
    setZoneDeleteTarget(null);
    await loadAll();
    emitConfigChanged();
    showSuccess('Zone supprimee avec succes.');
  };

  const confirmReauthAction = async () => {
    setError('');
    if (!confirmChecked) {
      setError('Veuillez cocher la confirmation avant de continuer.');
      return;
    }
    if (!txt(reauthPassword)) {
      setError('Entrez votre mot de passe pour confirmer.');
      return;
    }
    setLoadingSave(true);
    try {
      const reauth = await api(`${API_URL}/api/auth/reauth`, {
        method: 'POST',
        body: JSON.stringify({ password: reauthPassword }),
      });
      if (!reauth.valid) {
        throw new Error('Mot de passe incorrect.');
      }
      if (reauthAction === 'farm-save') {
        if (!pendingFarmSave) return;
        await api(`${API_URL}/api/farms/${farmData.farmId}`, {
          method: 'PUT',
          body: JSON.stringify({
            farm_name: txt(farmData.farmName),
            location: txt(farmData.location) || null,
            soil_type: txt(farmData.soilType) || null,
            total_surface: num(farmData.totalSurface),
          }),
        });
        setPendingFarmSave(false);
        await loadAll();
        emitConfigChanged();
        showSuccess('Ferme mise a jour avec succes.');
        closeEdit();
      } else if (reauthAction === 'zone-save') {
        await performZoneSave();
      } else if (reauthAction === 'zone-delete') {
        await performZoneDelete();
      }
      setReauthOpen(false);
      setReauthPassword('');
      setReauthAction(null);
      setConfirmChecked(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingSave(false);
    }
  };

  const openAddZone = () => {
    const maxIndex = farmData.zones.reduce((max, z) => {
      const idx = zoneNameToIndex(z.name);
      return idx != null && idx > max ? idx : max;
    }, -1);
    const defaultZoneName = `Zone ${indexToLetters(maxIndex + 1)}`;

    setVerificationResult(null);
    setZoneEditor({
      mode: 'add',
      zoneId: null,
      name: defaultZoneName,
      surface: '',
      cultureType: CULTURES[0]?.value || 'tomate',
      nodeIds: '',
      cultureJustification: '',
      soilTypeOverride: '',
      reason: '',
    });
  };
  const openEditZone = (zone) => {
    setVerificationResult(null);
    setZoneEditor({
      mode: 'edit',
      zoneId: zone.id,
      name: zone.name || '',
      surface: zone.surface || '',
      cultureType: zone.cultureType || CULTURES[0]?.value || 'tomate',
      nodeIds: zone.nodeIds || '',
      cultureJustification: zone.cultureJustification || '',
      soilTypeOverride: zone.soilTypeOverride || '',
      reason: '',
    });
  };

  const setZoneEditorField = (key, value) => {
    setVerificationResult(null);
    setZoneEditor((s) => ({ ...s, [key]: value }));
  };

  const duplicateCultureZone = useMemo(() => {
    if (!zoneEditor?.cultureType) return null;
    return farmData.zones.find((z) => z.cultureType === zoneEditor.cultureType && z.id !== zoneEditor.zoneId) || null;
  }, [farmData.zones, zoneEditor]);

  const remainingAfterDraft = useMemo(() => {
    if (!zoneEditor) return remaining;
    const draftSurface = num(zoneEditor.surface) || 0;
    if (zoneEditor.mode === 'add') return remaining - draftSurface;
    const current = farmData.zones.find((z) => z.id === zoneEditor.zoneId);
    const oldSurface = num(current?.surface) || 0;
    return remaining + oldSurface - draftSurface;
  }, [zoneEditor, remaining, farmData.zones]);

  const validateZoneDraft = async () => {
    if (!zoneEditor) return;
    const selectedZoneSoilType = txt(zoneEditor.soilTypeOverride);
    if (selectedZoneSoilType && !SOIL_TYPES.includes(selectedZoneSoilType)) {
      setError('Veuillez choisir un type de sol de zone valide depuis la liste.');
      return;
    }
    setError('');
    setVerificationResult(null);
    try {
      const payload = {
        farm_id: farmData.farmId,
        name: txt(zoneEditor.name),
        culture_type: zoneEditor.cultureType,
        culture_justification: txt(zoneEditor.cultureJustification) || null,
        surface: num(zoneEditor.surface),
        soil_type_override: txt(zoneEditor.soilTypeOverride) || null,
        reason: txt(zoneEditor.reason) || null,
        gps_lat: null,
        gps_lng: null,
      };
      const action = zoneEditor.mode === 'add' ? 'ADD' : 'UPDATE';
      const dry = await api(`${API_URL}/api/farms/${farmData.farmId}/zones/validate-change`, {
        method: 'POST',
        body: JSON.stringify({ action, zone_id: zoneEditor.zoneId, payload }),
      });
      setVerificationResult(dry);
    } catch (e) {
      setError(e.message);
    }
  };

  const saveZoneDraft = async () => {
    if (!zoneEditor) return;
    if (!verificationResult?.valid) {
      return;
    }
    setError('');
    setReauthPassword('');
    setConfirmChecked(false);
    setReauthAction('zone-save');
    setReauthOpen(true);
  };

  const deleteZone = async () => {
    if (!zoneDeleteTarget) return;
    setError('');
    setReauthPassword('');
    setConfirmChecked(false);
    setReauthAction('zone-delete');
    setReauthOpen(true);
  };

  const changePassword = async () => {
    setPasswordMessage('');
    if (!currentPassword || !newPassword || !confirmPassword) return setPasswordMessage('Remplissez mot de passe actuel, nouveau et confirmation.');
    if (newPassword !== confirmPassword) return setPasswordMessage('Les mots de passe ne correspondent pas.');
    if (newPassword.length < 6) return setPasswordMessage('Le mot de passe doit contenir au moins 6 caracteres.');
    if (newPassword === currentPassword) return setPasswordMessage('Le nouveau mot de passe doit etre different de l actuel.');

    setLoadingSave(true);
    try {
      await api(`${API_URL}/api/auth/change-password`, {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setPasswordMessage('Mot de passe mis a jour avec succes.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (e) {
      setPasswordMessage(e.message || 'Echec de mise a jour du mot de passe.');
    } finally {
      setLoadingSave(false);
    }
  };

  return (
    <div style={{ padding: '0 28px', paddingBottom: 60, background: T.bg, minHeight: '100vh', color: T.text }}>
      <StaticStyles />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '32px 0 28px' }}>
        <div>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 800, color: T.accent }}>Parametres</h1>
          <p style={{ margin: 0, fontSize: 14, color: T.textMuted }}>Ferme, zones, noeuds et preferences de suivi.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {!isEditMode ? (
            <button type="button" onClick={openEditMode} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(74,222,128,0.6)', background: 'rgba(74,222,128,0.1)', color: '#86EFAC', fontWeight: 700, cursor: 'pointer' }}>
              Activer edition
            </button>
          ) : (
            <button type="button" onClick={closeEdit} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(248,113,113,0.6)', background: 'rgba(248,113,113,0.1)', color: '#FCA5A5', fontWeight: 700, cursor: 'pointer' }}>
              Terminer edition
            </button>
          )}
        </div>
      </div>

      {error ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #F8717130', background: '#F8717110', color: '#FCA5A5' }}>{error}</div> : null}
      {successMsg ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #4ADE8030', background: '#4ADE8015', color: '#86EFAC' }}>{successMsg}</div> : null}

      <div>
          {loadingData ? <div style={{ marginBottom: 12, color: T.textSub }}>Chargement...</div> : null}
          <div className="sf-card" style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 13, color: T.textSub, fontWeight: 700 }}>
              {totalUsed} hectare utilises / {totalFarm} hectare total - {Math.max(remaining, 0)} hectare disponibles
            </div>
          </div>

          <div className="sf-card" style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>Configuration ferme</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: T.textMuted }}>Identite, sol et surface globale.</p>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: isEditMode ? '#FCD34D' : T.textMuted }}>
                {isEditMode ? 'Edition active' : 'Lecture seule'}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
              <div>
                <label className="sf-label">Nom de la ferme</label>
                <input className="sf-input" type="text" value={farmData.farmName} disabled={!isEditMode} onChange={(e) => setFarmField('farmName', e.target.value)} />
              </div>
              <div>
                <label className="sf-label">Emplacement</label>
                <input
                  className="sf-input"
                  type="text"
                  value={farmData.location || 'Localisation verrouillee'}
                  disabled
                  readOnly
                />
              </div>
              <div>
                <label className="sf-label">Type de sol</label>
                <select
                  className="sf-input sf-select"
                  value={farmData.soilType}
                  disabled={!isEditMode}
                  onChange={(e) => setFarmField('soilType', e.target.value)}
                >
                  <option value="">Selectionner un type de sol</option>
                  {soilTypeOptions.map((soilType) => (
                    <option key={soilType} value={soilType}>{soilType}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sf-label">Surface totale</label>
                <input className="sf-input" type="number" value={farmData.totalSurface} disabled={!isEditMode} onChange={(e) => setFarmField('totalSurface', e.target.value)} />
              </div>
            </div>
            {isEditMode ? (
              <div style={{ marginTop: 10, fontSize: 12, color: '#FCD34D' }}>
                Minimum actuel: {totalUsed} hectare
              </div>
            ) : null}
            {isEditMode ? (
              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button type="button" onClick={requestFarmSave} style={{ padding: '9px 12px', borderRadius: 8, border: 'none', background: T.accent, color: '#000', cursor: 'pointer', fontWeight: 700 }}>
                  Confirmer et sauvegarder
                </button>
              </div>
            ) : null}
          </div>

          <div className="sf-card" style={{ marginBottom: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>Gestion des zones</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: T.textMuted }}>Cultures, surfaces et affectation des noeuds.</p>
              </div>
              {isEditMode ? (
                <button
                  type="button"
                  disabled={remaining <= 0}
                  title={remaining <= 0 ? "Augmentez d'abord la surface de la ferme" : ''}
                  onClick={openAddZone}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(201,168,76,0.5)', background: remaining > 0 ? 'transparent' : 'rgba(255,255,255,0.08)', color: T.accent, cursor: remaining > 0 ? 'pointer' : 'not-allowed' }}
                >
                  Ajouter une zone
                </button>
              ) : null}
            </div>
            {farmData.zones.map((z) => (
              <div key={z.id} className="sf-zone-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div><strong>{z.name}</strong> - {z.surface} hectare - {z.cultureType}</div>
                  {isEditMode ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => openEditZone(z)} className="sf-edit-btn">Modifier</button>
                      <button type="button" onClick={() => setZoneDeleteTarget(z)} className="sf-remove-btn">Supprimer</button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

                                    {zoneEditor ? (
              <div
                style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1300 }}
                onClick={() => { setZoneEditor(null); setVerificationResult(null); }}
              >
                <div
                  className="sf-zone-card"
                  style={{ width: '100%', maxWidth: 500, margin: '0 16px', background: '#07120a' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ fontWeight: 800, marginBottom: 10 }}>
                    {zoneEditor.mode === 'add' ? 'Ajouter une zone' : `Modifier la zone - ${zoneEditor.name || 'Zone'}`}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <input className="sf-input" placeholder="Nom zone" value={zoneEditor.name} onChange={(e) => setZoneEditorField('name', e.target.value)} />
                    <input className="sf-input" type="number" placeholder="Surface" value={zoneEditor.surface} onChange={(e) => setZoneEditorField('surface', e.target.value)} />
                    <select className="sf-input sf-select" value={zoneEditor.cultureType} onChange={(e) => setZoneEditorField('cultureType', e.target.value)}>
                      {CULTURES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                    <input className="sf-input" placeholder="Noeuds (optionnel)" value={zoneEditor.nodeIds} onChange={(e) => setZoneEditorField('nodeIds', e.target.value.toUpperCase())} />
                    <select
                      className="sf-input sf-select"
                      style={{ gridColumn: '1 / -1' }}
                      value={zoneEditor.soilTypeOverride}
                      onChange={(e) => setZoneEditorField('soilTypeOverride', e.target.value)}
                    >
                      <option value="">Type de sol de la ferme (defaut)</option>
                      {zoneSoilTypeOptions.map((soilType) => (
                        <option key={soilType} value={soilType}>{soilType}</option>
                      ))}
                    </select>
                  </div>
                  {duplicateCultureZone ? (
                    <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, background: '#FBBF2415', border: '1px solid #FBBF2440', color: '#FCD34D', fontSize: 12 }}>
                      La culture {zoneEditor.cultureType} existe deja dans {duplicateCultureZone.name}
                    </div>
                  ) : null}
                  {duplicateCultureZone ? (
                    <input className="sf-input" style={{ marginTop: 8 }} placeholder="Ex: Parcelle physiquement separee au nord" value={zoneEditor.cultureJustification} onChange={(e) => setZoneEditorField('cultureJustification', e.target.value)} />
                  ) : null}
                  <div style={{ marginTop: 8, fontSize: 12, color: T.textSub }}>
                    Reste apres cette zone: {remainingAfterDraft.toFixed(2)} hectare
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" onClick={validateZoneDraft} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(201,168,76,0.5)', background: 'transparent', color: T.accent, cursor: 'pointer' }}>Verifier</button>
                    <button
                      type="button"
                      disabled={loadingSave || !verificationResult?.valid}
                      onClick={saveZoneDraft}
                      title={!verificationResult?.valid ? 'Verifier d abord pour activer la confirmation' : ''}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: 'none',
                        background: verificationResult?.valid ? T.accent : 'rgba(255,255,255,0.18)',
                        color: verificationResult?.valid ? '#000' : 'rgba(255,255,255,0.65)',
                        fontWeight: 700,
                        cursor: verificationResult?.valid ? 'pointer' : 'not-allowed',
                      }}
                    >
                      Confirmer et enregistrer
                    </button>
                    <button type="button" onClick={() => { setZoneEditor(null); setVerificationResult(null); }} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(248,113,113,0.5)', background: 'transparent', color: '#FCA5A5', cursor: 'pointer' }}>Annuler</button>
                  </div>
                  {verificationResult !== null ? (
                    <div style={{ marginTop: 10 }}>
                      {!verificationResult.valid ? (
                        <div style={{ color: '#FCA5A5', fontSize: 12 }}>
                          <div style={{ marginBottom: 6, fontWeight: 700 }}>
                            Verification echouee. Corrige les points ci-dessous puis reessaie.
                          </div>
                          {(verificationResult.errors || []).map((er, i) => <div key={i}>{er}</div>)}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: '#86EFAC' }}>
                          Impact: restant {verificationResult.impact?.remaining_before} hectare -> {verificationResult.impact?.remaining_after} hectare
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="sf-card" style={{ marginBottom: 12, border: '1px solid rgba(248,113,113,0.25)' }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: '#F87171', margin: '0 0 8px' }}>Securite du compte</h3>
              <p style={{ margin: '0 0 18px', fontSize: 13, color: T.textMuted }}>
                Changez votre mot de passe depuis cette section.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
                <InputField label="Mot de passe actuel" value={currentPassword} onChange={setCurrentPassword} type="password" placeholder="********" />
                <InputField label="Nouveau mot de passe" value={newPassword} onChange={setNewPassword} type="password" placeholder="********" />
                <InputField label="Confirmation" value={confirmPassword} onChange={setConfirmPassword} type="password" placeholder="********" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: passwordMessage.toLowerCase().includes('mis a jour') ? '#4ADE80' : '#F87171' }}>{passwordMessage}</span>
                <button onClick={changePassword} disabled={loadingSave} style={{ padding: '10px 16px', background: '#F87171', border: 'none', borderRadius: 8, color: '#000', fontWeight: 800, fontSize: 13, cursor: loadingSave ? 'not-allowed' : 'pointer', opacity: loadingSave ? 0.6 : 1 }}>
                  {loadingSave ? 'Mise a jour...' : 'Mettre a jour'}
                </button>
              </div>
          </div>
        </div>

      {reauthOpen ? (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1400 }}>
          <div style={{ width: 420, maxWidth: '90vw', padding: 18, borderRadius: 12, border: '1px solid rgba(201,168,76,0.3)', background: '#07120a' }}>
            <div style={{ fontWeight: 800, marginBottom: 10 }}>{reauthAction === 'farm-save' ? 'Modification sensible detectee' : 'Confirmation de securite'}</div>
            <div style={{ fontSize: 13, color: T.textSub, marginBottom: 8 }}>
              {reauthAction === 'farm-save' ? 'Champs sensibles modifies :' : null}
              {reauthAction === 'zone-save' ? 'Entrez votre mot de passe pour confirmer la modification de la zone.' : null}
              {reauthAction === 'zone-delete' ? 'Entrez votre mot de passe pour confirmer la suppression de la zone.' : null}
            </div>
            {reauthAction === 'farm-save' && sensitiveChanges.length > 0 ? (
              <div style={{ marginBottom: 10, fontSize: 13, color: T.text }}>
                {sensitiveChanges.map((line, idx) => (
                  <div key={idx}>{line}</div>
                ))}
              </div>
            ) : null}
            <input className="sf-input" type="password" value={reauthPassword} onChange={(e) => setReauthPassword(e.target.value)} placeholder="Mot de passe" />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12, color: T.textSub }}>
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
              />
              J ai verifie les informations et je confirme cette action.
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" onClick={() => { setReauthOpen(false); setReauthAction(null); setConfirmChecked(false); }} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: T.textSub, cursor: 'pointer' }}>Annuler</button>
              <button type="button" disabled={loadingSave || !confirmChecked || !txt(reauthPassword)} onClick={confirmReauthAction} style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: T.accent, color: '#000', fontWeight: 700, cursor: loadingSave || !confirmChecked || !txt(reauthPassword) ? 'not-allowed' : 'pointer', opacity: loadingSave || !confirmChecked || !txt(reauthPassword) ? 0.5 : 1 }}>Confirmer</button>
            </div>
          </div>
        </div>
      ) : null}

      {zoneDeleteTarget ? (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1400 }}>
          <div style={{ width: 420, maxWidth: '90vw', padding: 18, borderRadius: 12, border: '1px solid rgba(248,113,113,0.4)', background: '#120707' }}>
            <div style={{ fontWeight: 800, marginBottom: 10 }}>Confirmer la suppression</div>
            <div style={{ fontSize: 13, color: T.textSub, marginBottom: 8 }}>
              Supprimer {zoneDeleteTarget.name} ? Cette action est irreversible.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" onClick={() => setZoneDeleteTarget(null)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', color: T.textSub, cursor: 'pointer' }}>Annuler</button>
              <button type="button" disabled={loadingSave} onClick={deleteZone} style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: '#EF4444', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Supprimer</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}













