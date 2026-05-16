/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useMemo, useState, memo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../utils/helpers';
import { API_URL } from '../../config/api';
import { CULTURES, SF_CSS } from './constants';
import { InputField } from './components';
import { SOIL_TYPES } from '../Signup/constants';
import { getAuthToken } from '../../utils/authToken';
import AdminSettingsPanel from './AdminSettingsPanel';

const StaticStyles = memo(() => <style>{SF_CSS}</style>);

// JURY-FUNC: Orchestre la logique metier pour: num.
const num = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const parsed = Number(text.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};
// JURY-FUNC: Orchestre la logique metier pour: txt.
const txt = (value) => String(value ?? '').trim();
// JURY-FUNC: Orchestre la logique metier pour: headers.
const headers = (token) => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) });
// JURY-FUNC: Orchestre la logique metier pour: index to letters.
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

// JURY-FUNC: Orchestre la logique metier pour: zone name to index.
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

// JURY-FUNC: Orchestre la logique metier pour: map zone.
const mapZone = (zone, nodes = []) => ({
  id: zone.id,
  name: zone.name ?? '',
  cultureType: zone.culture_type ?? 'tomate',
  surface: zone.surface != null ? String(zone.surface) : '',
  nodeIds: nodes.map((n) => n.node_id).join(', '),
  cultureJustification: zone.culture_justification ?? '',
  soilTypeOverride: zone.soil_type_override ?? '',
});

// JURY-FUNC: Orchestre la logique metier pour: farmer settings panel.
function FarmerSettingsPanel() {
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
  const [sensitiveChanges] = useState([]);

  const [zoneEditor, setZoneEditor] = useState(null); // {mode:'add'|'edit', zoneId, ...}
  const [verificationResult, setVerificationResult] = useState(null);
  const [zoneDeleteTarget, setZoneDeleteTarget] = useState(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [cultureOptions, setCultureOptions] = useState(CULTURES);

  // JURY-FUNC: Orchestre la logique metier pour: api.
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

  // JURY-FUNC: Orchestre la logique metier pour: show success.
  const showSuccess = (message) => {
    setSuccessMsg(message);
    window.setTimeout(() => setSuccessMsg(''), 2000);
  };

  // JURY-FUNC: Orchestre la logique metier pour: emit config changed.
  const emitConfigChanged = () => {
    window.dispatchEvent(new CustomEvent('farm-config-changed'));
  };

  // JURY-FUNC: Recupere les donnees pour: load all.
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
    let active = true;
    const loadCultures = async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/system-cultures`);
        const payload = await response.json().catch(() => ({}));
        const values = Array.isArray(payload?.cultures) ? payload.cultures : [];
        const mapped = values.map((value) => {
          const clean = String(value || '').trim();
          const label = clean ? clean.replace(/_/g, ' ') : '';
          return { value: clean, label: label ? label.charAt(0).toUpperCase() + label.slice(1) : clean };
        }).filter((item) => item.value);
        if (active && mapped.length) {
          setCultureOptions(mapped);
        }
      } catch {
        // fallback to static constants
      }
    };
    loadCultures();
    return () => {
      active = false;
    };
  }, []);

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
  const surfaceGap = useMemo(() => Number((totalFarm - totalUsed).toFixed(2)), [totalFarm, totalUsed]);
  const hasSurfaceOverflow = surfaceGap < 0;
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

  // JURY-FUNC: Met a jour les donnees pour: set farm field.
  const setFarmField = (key, val) => setFarmData((s) => ({ ...s, [key]: val }));

  // JURY-FUNC: Orchestre la logique metier pour: close edit.
  const closeEdit = () => {
    setEditMode(null);
    setZoneEditor(null);
    setVerificationResult(null);
    setReauthOpen(false);
    setConfirmChecked(false);
    setPendingFarmSave(false);
  };

  // JURY-FUNC: Orchestre la logique metier pour: perform zone save.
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

  // JURY-FUNC: Orchestre la logique metier pour: perform zone delete.
  const performZoneDelete = async () => {
    if (!zoneDeleteTarget) return;
    await api(`${API_URL}/api/zones/${zoneDeleteTarget.id}`, { method: 'DELETE' });
    setFarmData((s) => ({ ...s, zones: s.zones.filter((z) => z.id !== zoneDeleteTarget.id) }));
    setZoneDeleteTarget(null);
    await loadAll();
    emitConfigChanged();
    showSuccess('Zone supprimee avec succes.');
  };

  // JURY-FUNC: Orchestre la logique metier pour: confirm reauth action.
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

  // JURY-FUNC: Orchestre la logique metier pour: open add zone.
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
      cultureType: cultureOptions[0]?.value || 'tomate',
      nodeIds: '',
      cultureJustification: '',
      soilTypeOverride: '',
      reason: '',
    });
  };
  // JURY-FUNC: Orchestre la logique metier pour: open edit zone.
  const openEditZone = (zone) => {
    setVerificationResult(null);
    setZoneEditor({
      mode: 'edit',
      zoneId: zone.id,
      name: zone.name || '',
      surface: zone.surface || '',
      cultureType: zone.cultureType || cultureOptions[0]?.value || 'tomate',
      nodeIds: zone.nodeIds || '',
      cultureJustification: zone.cultureJustification || '',
      soilTypeOverride: zone.soilTypeOverride || '',
      reason: '',
    });
  };

  // JURY-FUNC: Met a jour les donnees pour: set zone editor field.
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

  // JURY-FUNC: Valide les preconditions/regles pour: validate zone draft.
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

  // JURY-FUNC: Orchestre la logique metier pour: save zone draft.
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

  // JURY-FUNC: Supprime ou nettoie les donnees pour: delete zone.
  const deleteZone = async () => {
    if (!zoneDeleteTarget) return;
    setError('');
    setReauthPassword('');
    setConfirmChecked(false);
    setReauthAction('zone-delete');
    setReauthOpen(true);
  };

  // JURY-FUNC: Orchestre la logique metier pour: change password.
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
    <div style={{ padding: '0 22px', paddingBottom: 60, background: T.bg, minHeight: '100vh', color: T.text }}>
      <StaticStyles />
      <div style={{ maxWidth: 1360, margin: '0 auto', width: '100%' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            margin: '28px 0 18px',
            border: `1px solid ${T.border}`,
            background: 'linear-gradient(180deg, rgba(9,22,15,0.92), rgba(5,12,9,0.95))',
            borderRadius: 16,
            padding: '14px 16px',
          }}
        >
          <div>
            <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 900, color: T.accent }}>Parametres ferme</h1>
            <p style={{ margin: 0, fontSize: 13, color: T.textMuted }}>Consultation de la ferme, des zones et de la securite du compte.</p>
          </div>
          <div
            style={{
              border: '1px solid rgba(245,158,11,0.35)',
              background: 'rgba(245,158,11,0.12)',
              color: '#fbbf24',
              borderRadius: 999,
              padding: '5px 11px',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            Mode consultation
          </div>
        </div>

      {error ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #F8717130', background: '#F8717110', color: '#FCA5A5' }}>{error}</div> : null}
      {successMsg ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #4ADE8030', background: '#4ADE8015', color: '#86EFAC' }}>{successMsg}</div> : null}
      <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(201,168,76,0.35)', background: 'rgba(201,168,76,0.08)', color: '#FCD34D', fontSize: 13 }}>
        Pour modifier la ferme ou les zones, creez une demande depuis la page <strong>Gestion des demandes</strong>.
      </div>

      <div>
          {loadingData ? <div style={{ marginBottom: 12, color: T.textSub }}>Chargement...</div> : null}
          <div
            className="sf-card"
            style={{
              marginBottom: 18,
              border: hasSurfaceOverflow ? '1px solid rgba(248,113,113,0.45)' : undefined,
              background: hasSurfaceOverflow ? 'rgba(127,29,29,0.12)' : undefined,
            }}
          >
            <div style={{ fontSize: 13, color: hasSurfaceOverflow ? '#FCA5A5' : T.textSub, fontWeight: 700 }}>
              {hasSurfaceOverflow
                ? `${totalUsed} hectare utilises / ${totalFarm} hectare total - Depassement: ${Math.abs(surfaceGap)} hectare`
                : `${totalUsed} hectare utilises / ${totalFarm} hectare total - ${Math.max(remaining, 0)} hectare disponibles`}
            </div>
            {hasSurfaceOverflow ? (
              <div style={{ marginTop: 6, fontSize: 12, color: '#FCA5A5' }}>
                La surface utilisee depasse la surface totale. Verifiez les zones avant toute nouvelle modification.
              </div>
            ) : null}
          </div>

          <div className="sf-card" style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>Configuration ferme</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: T.textMuted }}>Identite, sol et surface globale.</p>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: isEditMode ? '#FCD34D' : T.textMuted }}>
                Lecture seule
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div>
                <label className="sf-label">Nom de la ferme</label>
                <input className="sf-input" type="text" value={farmData.farmName} disabled onChange={(e) => setFarmField('farmName', e.target.value)} />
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
                  disabled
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
                <input className="sf-input" type="number" value={farmData.totalSurface} disabled onChange={(e) => setFarmField('totalSurface', e.target.value)} />
              </div>
            </div>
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
            <div style={{ marginBottom: 10, fontSize: 12, color: T.textMuted }}>
              Modification des zones disponible uniquement via demandes.
            </div>
            {farmData.zones.map((z) => (
              <div key={z.id} className="sf-zone-card" style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <div style={{ fontWeight: 800, color: T.text }}>{z.name}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999, border: `1px solid ${T.border}`, color: T.textSub, background: 'rgba(255,255,255,0.03)' }}>
                        Surface: {z.surface} ha
                      </span>
                      <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999, border: '1px solid rgba(201,168,76,0.3)', color: T.accent, background: 'rgba(201,168,76,0.1)' }}>
                        Culture: {z.cultureType}
                      </span>
                    </div>
                  </div>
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
                      {cultureOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <InputField label="Mot de passe actuel" value={currentPassword} onChange={setCurrentPassword} type="password" name="currentPassword" autoComplete="current-password" placeholder="********" />
                <InputField label="Nouveau mot de passe" value={newPassword} onChange={setNewPassword} type="password" name="newPassword" autoComplete="new-password" placeholder="********" />
                <InputField label="Confirmation" value={confirmPassword} onChange={setConfirmPassword} type="password" name="confirmPassword" autoComplete="new-password" placeholder="********" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: passwordMessage.toLowerCase().includes('mis a jour') ? '#4ADE80' : '#F87171' }}>{passwordMessage}</span>
                <button onClick={changePassword} disabled={loadingSave} style={{ padding: '10px 16px', background: '#F87171', border: 'none', borderRadius: 8, color: '#000', fontWeight: 800, fontSize: 13, cursor: loadingSave ? 'not-allowed' : 'pointer', opacity: loadingSave ? 0.6 : 1 }}>
                  {loadingSave ? 'Mise a jour...' : 'Mettre a jour'}
                </button>
              </div>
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
            <input className="sf-input" type="password" name="reauthPassword" autoComplete="current-password" value={reauthPassword} onChange={(e) => setReauthPassword(e.target.value)} placeholder="Mot de passe" />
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

// JURY-FUNC: Orchestre la logique metier pour: settings farm setup.
export default function SettingsFarmSetup() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  return isAdmin ? <AdminSettingsPanel /> : <FarmerSettingsPanel />;
}















