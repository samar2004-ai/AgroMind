/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\AdminSettingsPanel.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { memo, useEffect, useMemo, useState } from 'react';
import { API_URL } from '../../config/api';
import { T } from '../../utils/helpers';
import { getAuthToken } from '../../utils/authToken';
import { InputField } from './components';
import { SF_CSS } from './constants';

const StaticStyles = memo(() => <style>{SF_CSS}</style>);

// JURY-FUNC: Orchestre la logique metier pour: headers.
const headers = (token) => ({
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

// JURY-FUNC: Transforme/formate les donnees pour: format date.
const formatDate = (value) => {
  if (!value) return 'Jamais';
  try {
    return new Date(value).toLocaleString('fr-FR');
  } catch {
    return String(value);
  }
};

// JURY-FUNC: Orchestre la logique metier pour: admin settings panel.
export default function AdminSettingsPanel() {
  const REQUIRED_CULTURES = ['pomme_de_terre'];
  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [savingCultures, setSavingCultures] = useState(false);
  const [registrationMode, setRegistrationMode] = useState('open');
  const [savedMode, setSavedMode] = useState('open');
  const [cultures, setCultures] = useState([]);
  const [lockedCultures, setLockedCultures] = useState([]);
  const [newCulture, setNewCulture] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [modePassword, setModePassword] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // JURY-FUNC: Orchestre la logique metier pour: api.
  const api = async (url, options = {}) => {
    const token = getAuthToken();
    const response = await fetch(url, {
      ...options,
      headers: { ...headers(token), ...(options.headers || {}) },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.detail || `Erreur HTTP ${response.status}`);
    }
    return body;
  };

  // JURY-FUNC: Recupere les donnees pour: load settings.
  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api(`${API_URL}/api/auth/admin/system-settings`);
      const mode = String(data?.registration_mode || 'open').toLowerCase() === 'restricted' ? 'restricted' : 'open';
      const systemCultures = Array.isArray(data?.cultures) ? data.cultures : [];
      const enforcedCultures = enforceCultures(systemCultures, systemCultures);
      setRegistrationMode(mode);
      setSavedMode(mode);
      setCultures(enforcedCultures);
      setLockedCultures(enforcedCultures);
      setUpdatedAt(data?.updated_at || null);
    } catch (e) {
      setError(e.message || 'Impossible de charger les parametres admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modeLabel = useMemo(
    () => (registrationMode === 'restricted' ? 'Inscriptions restreintes' : 'Inscriptions ouvertes'),
    [registrationMode]
  );

  const normalizeCulture = (value) => {
    const raw = String(value || '').trim().toLowerCase().replace(/[-\s]+/g, '_');
    return raw.replace(/[^a-z0-9_]/g, '').replace(/^_+|_+$/g, '').replace(/_+/g, '_');
  };

  const enforceCultures = (list, locked = lockedCultures) => {
    const normalizedList = Array.isArray(list) ? list.map(normalizeCulture) : [];
    const normalizedLocked = Array.isArray(locked) ? locked.map(normalizeCulture) : [];
    const normalizedRequired = REQUIRED_CULTURES.map(normalizeCulture);
    return Array.from(new Set([...normalizedList, ...normalizedLocked, ...normalizedRequired].filter(Boolean)));
  };

  const cultureLabel = (value) => {
    const clean = String(value || '').trim();
    if (!clean) return '';
    const spaced = clean.replace(/_/g, ' ');
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  };

  // JURY-FUNC: Orchestre la logique metier pour: save registration mode.
  const saveRegistrationMode = async () => {
    setError('');
    setSuccessMsg('');
    if (!modePassword.trim()) {
      setError('Mot de passe obligatoire pour confirmer.');
      return;
    }
    setSavingMode(true);
    try {
      const data = await api(`${API_URL}/api/auth/admin/system-settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          registration_mode: registrationMode,
          admin_password: modePassword,
        }),
      });
      const mode = String(data?.registration_mode || 'open').toLowerCase() === 'restricted' ? 'restricted' : 'open';
      setRegistrationMode(mode);
      setSavedMode(mode);
      setUpdatedAt(data?.updated_at || null);
      setModePassword('');
      setSuccessMsg('Parametres admin mis a jour.');
    } catch (e) {
      setError(e.message || 'Echec de mise a jour.');
    } finally {
      setSavingMode(false);
    }
  };

  const addCulture = () => {
    const normalized = normalizeCulture(newCulture);
    if (!normalized) {
      setError('Nom de culture invalide.');
      return;
    }
    if (cultures.includes(normalized)) {
      setError('Cette culture existe deja.');
      return;
    }
    setError('');
    setCultures((prev) => [...prev, normalized]);
    setNewCulture('');
  };

  const saveCultures = async () => {
    setError('');
    setSuccessMsg('');
    if (!modePassword.trim()) {
      setError('Mot de passe obligatoire pour confirmer.');
      return;
    }
    const finalCultures = enforceCultures(cultures);
    if (!finalCultures.length) {
      setError('La liste des cultures ne peut pas etre vide.');
      return;
    }
    const hadAutoRestore = finalCultures.length !== cultures.length;
    setCultures(finalCultures);
    setSavingCultures(true);
    try {
      const data = await api(`${API_URL}/api/auth/admin/system-settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          cultures: finalCultures,
          admin_password: modePassword,
        }),
      });
      const nextCultures = Array.isArray(data?.cultures) ? data.cultures : [];
      const enforcedNext = enforceCultures(nextCultures, nextCultures);
      setCultures(enforcedNext);
      setLockedCultures(enforcedNext);
      setUpdatedAt(data?.updated_at || null);
      setModePassword('');
      setSuccessMsg(
        hadAutoRestore
          ? 'Cultures mises a jour (suppression desactivee, liste restauree automatiquement).'
          : 'Cultures globales mises a jour.'
      );
    } catch (e) {
      setError(e.message || 'Echec de mise a jour des cultures.');
    } finally {
      setSavingCultures(false);
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: change password.
  const changePassword = async () => {
    setPasswordMessage('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage('Remplissez mot de passe actuel, nouveau et confirmation.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage('Les mots de passe ne correspondent pas.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMessage('Le mot de passe doit contenir au moins 6 caracteres.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordMessage('Le nouveau mot de passe doit etre different de l actuel.');
      return;
    }

    setSavingPassword(true);
    try {
      await api(`${API_URL}/api/auth/change-password`, {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setPasswordMessage('Mot de passe admin mis a jour.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (e) {
      setPasswordMessage(e.message || 'Echec de mise a jour du mot de passe.');
    } finally {
      setSavingPassword(false);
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
            <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 900, color: T.accent }}>Backstage AgroMind</h1>
            <p style={{ margin: 0, fontSize: 13, color: T.textMuted }}>Controle des inscriptions, cultures globales et securite administrateur.</p>
          </div>
          <div
            style={{
              border: '1px solid rgba(74,222,128,0.35)',
              background: 'rgba(74,222,128,0.12)',
              color: '#86efac',
              borderRadius: 999,
              padding: '5px 11px',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            Administration systeme
          </div>
        </div>

      {loading ? <div style={{ marginBottom: 12, color: T.textSub }}>Chargement...</div> : null}
      {error ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #F8717130', background: '#F8717110', color: '#FCA5A5' }}>{error}</div> : null}
      {successMsg ? <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 10, border: '1px solid #4ADE8030', background: '#4ADE8015', color: '#86EFAC' }}>{successMsg}</div> : null}

      <div className="sf-card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>Inscriptions nouvelles</h3>
          </div>
          <div
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              border: `1px solid ${registrationMode === 'restricted' ? '#F8717130' : '#4ADE8030'}`,
              background: registrationMode === 'restricted' ? '#EF444415' : '#4ADE8015',
              color: registrationMode === 'restricted' ? '#F87171' : '#4ADE80',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            {modeLabel}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => setRegistrationMode('open')}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: `1px solid ${registrationMode === 'open' ? T.accent : 'rgba(255,255,255,0.2)'}`,
              background: registrationMode === 'open' ? 'rgba(201,168,76,0.14)' : 'transparent',
              color: registrationMode === 'open' ? T.accent : T.textSub,
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            Ouvrir les inscriptions
          </button>
          <button
            type="button"
            onClick={() => setRegistrationMode('restricted')}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: `1px solid ${registrationMode === 'restricted' ? '#F8717130' : 'rgba(255,255,255,0.2)'}`,
              background: registrationMode === 'restricted' ? '#EF444415' : 'transparent',
              color: registrationMode === 'restricted' ? '#F87171' : T.textSub,
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            Restreindre les inscriptions
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, alignItems: 'end' }}>
          <InputField
            label="Mot de passe admin (confirmation)"
            value={modePassword}
            onChange={setModePassword}
            type="password"
            name="adminPasswordConfirm"
            autoComplete="current-password"
            placeholder="********"
          />
          <button
            type="button"
            disabled={savingMode || registrationMode === savedMode || !modePassword.trim()}
            onClick={saveRegistrationMode}
            style={{
              padding: '10px 14px',
              height: 44,
              borderRadius: 8,
              border: 'none',
              background: T.accent,
              color: '#000',
              cursor: savingMode || registrationMode === savedMode || !modePassword.trim() ? 'not-allowed' : 'pointer',
              fontWeight: 800,
              opacity: savingMode || registrationMode === savedMode || !modePassword.trim() ? 0.6 : 1,
            }}
          >
            {savingMode ? 'Validation...' : 'Enregistrer'}
          </button>
        </div>

        <div style={{ marginTop: 10, fontSize: 12, color: T.textMuted }}>
          Derniere mise a jour: {formatDate(updatedAt)}
        </div>
      </div>

      <div className="sf-card" style={{ marginBottom: 18 }}>
        <div style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>Cultures globales</h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: T.textMuted }}>
            Ajoutez des cultures disponibles pour tous les utilisateurs. Suppression desactivee.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {cultures.map((item) => (
            <div key={item} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 999, border: '1px solid rgba(201,168,76,0.25)', background: 'rgba(201,168,76,0.12)' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{cultureLabel(item)}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, alignItems: 'end' }}>
          <InputField
            label="Nouvelle culture"
            value={newCulture}
            onChange={setNewCulture}
            placeholder="Ex: pomme_de_terre"
          />
          <button type="button" onClick={addCulture} style={{ padding: '10px 14px', height: 44, borderRadius: 8, border: `1px solid ${T.accent}`, background: 'transparent', color: T.accent, fontWeight: 800, cursor: 'pointer' }}>
            Ajouter
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, alignItems: 'end', marginTop: 10 }}>
          <InputField
            label="Mot de passe "
            value={modePassword}
            onChange={setModePassword}
            type="password"
            name="adminPasswordConfirmCultures"
            autoComplete="current-password"
            placeholder="********"
          />
          <button
            type="button"
            disabled={savingCultures || !modePassword.trim()}
            onClick={saveCultures}
            style={{
              padding: '10px 14px',
              height: 44,
              borderRadius: 8,
              border: 'none',
              background: T.accent,
              color: '#000',
              cursor: savingCultures || !modePassword.trim() ? 'not-allowed' : 'pointer',
              fontWeight: 800,
              opacity: savingCultures || !modePassword.trim() ? 0.6 : 1,
            }}
          >
            {savingCultures ? 'Validation...' : 'Enregistrer les cultures'}
          </button>
        </div>
      </div>

      <div className="sf-card" style={{ marginBottom: 12, border: '1px solid rgba(248,113,113,0.25)' }}>
        <h3 style={{ fontSize: 18, fontWeight: 800, color: '#F87171', margin: '0 0 8px' }}>Securite du compte</h3>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: T.textMuted }}>
          Changement du mot de passe de connexion.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <InputField label="Mot de passe actuel" value={currentPassword} onChange={setCurrentPassword} type="password" name="currentPassword" autoComplete="current-password" placeholder="********" />
          <InputField label="Nouveau mot de passe" value={newPassword} onChange={setNewPassword} type="password" name="newPassword" autoComplete="new-password" placeholder="********" />
          <InputField label="Confirmation" value={confirmPassword} onChange={setConfirmPassword} type="password" name="confirmPassword" autoComplete="new-password" placeholder="********" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: passwordMessage.toLowerCase().includes('mis a jour') ? '#4ADE80' : '#F87171' }}>{passwordMessage}</span>
          <button
            onClick={changePassword}
            disabled={savingPassword}
            style={{
              padding: '10px 16px',
              background: '#F87171',
              border: 'none',
              borderRadius: 8,
              color: '#000',
              fontWeight: 800,
              fontSize: 13,
              cursor: savingPassword ? 'not-allowed' : 'pointer',
              opacity: savingPassword ? 0.6 : 1,
            }}
          >
            {savingPassword ? 'Mise a jour...' : 'Mettre a jour'}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}


