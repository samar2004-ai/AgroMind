/*
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { getAuthHeaders } from '../../utils/authToken';
import { T } from '../../utils/helpers';

const STATUS_LABELS = {
  pending_review: 'En attente validation',
  approved_waiting_installation: 'En attente installation',
  active: 'Actif',
  rejected: 'Refusee / Desactivee',
};

const STATUS_STYLE = {
  pending_review: { color: '#fbbf24', bg: 'rgba(251,191,36,0.14)', border: '#fbbf24' },
  approved_waiting_installation: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
  active: { color: '#34d399', bg: 'rgba(52,211,153,0.14)', border: '#34d399' },
  rejected: { color: '#f87171', bg: 'rgba(248,113,113,0.14)', border: '#f87171' },
};

const STATUS_TABS = [
  { key: 'pending_review', label: 'Demandes' },
  { key: 'approved_waiting_installation', label: 'Installation' },
  { key: 'active', label: 'Inscrits' },
  { key: 'rejected', label: 'Refuses' },
];

const ALL_STATUSES_QUERY = 'pending_review,approved_waiting_installation,active,rejected';

// JURY-FUNC: Orchestre la logique metier pour: has readable location.
function hasReadableLocation(value) {
  const clean = String(value || '').trim();
  if (!clean) return false;
  return clean !== '--' && clean.toLowerCase() !== 'null';
}

// JURY-FUNC: Orchestre la logique metier pour: coords key.
function coordsKey(lat, lng) {
  if (lat == null || lng == null) return null;
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;
  return `${latNum.toFixed(5)},${lngNum.toFixed(5)}`;
}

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

// JURY-FUNC: Orchestre la logique metier pour: open native date picker.
function openDatePicker(input) {
  if (!input || typeof input.showPicker !== 'function') return;
  try {
    input.showPicker();
  } catch {
    // Some browsers only allow showPicker from direct user gestures.
  }
}

// JURY-FUNC: Orchestre la logique metier pour: calendar only date input.
function CalendarOnlyDateInput({ value, onChange, min, ariaLabel }) {
  return (
    <input
      type="date"
      value={value}
      min={min}
      aria-label={ariaLabel}
      inputMode="none"
      onClick={(event) => openDatePicker(event.currentTarget)}
      onFocus={(event) => openDatePicker(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') event.preventDefault();
      }}
      onPaste={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
      onChange={(event) => onChange(event.target.value)}
      style={{
        width: '100%',
        borderRadius: 10,
        border: `1px solid ${T.border}`,
        background: T.inputBg,
        color: T.text,
        padding: 10,
        cursor: 'pointer',
      }}
    />
  );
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

// JURY-FUNC: Transforme/formate les donnees pour: normalize installation date for api.
function normalizeInstallationDateForApi(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return `${clean}T09:00:00`;
  return clean;
}

// JURY-FUNC: Transforme/formate les donnees pour: build registration title.
function buildRegistrationTitle(item) {
  const fullName = `${String(item?.first_name || '').trim()} ${String(item?.last_name || '').trim()}`.trim() || '--';
  const farmName = String(item?.farm_name || '').trim() || 'Ferme non precisee';
  const status = String(item?.status || '').toLowerCase();

  if (status === 'active') return ` ${fullName} - ${farmName}`;
  if (status === 'rejected') return `Inscription refusee: ${fullName} - ${farmName}`;
  if (status === 'approved_waiting_installation') return `En attente d'installation  : ${fullName} - ${farmName}`;
  return `Demande d'inscription de ${fullName} - ${farmName}`;
}

// JURY-FUNC: Orchestre la logique metier pour: status badge.
function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  const style = STATUS_STYLE[normalized] || { color: T.textSub, bg: 'transparent', border: T.border };
  return (
    <span
      style={{
        color: style.color,
        border: `1px solid ${style.border}`,
        background: style.bg,
        borderRadius: 999,
        fontSize: 11,
        padding: '3px 10px',
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {STATUS_LABELS[normalized] || normalized}
    </span>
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

// JURY-FUNC: Orchestre la logique metier pour: registration details modal.
function RegistrationDetailsModal({
  open,
  item,
  locationDisplay,
  note,
  actionDate,
  adminPassword,
  plannedInstallationAt,
  pendingAction,
  approvePasswordModalOpen,
  busy,
  actionError,
  onClose,
  onNoteChange,
  onActionDateChange,
  onAdminPasswordChange,
  onPlannedInstallationAtChange,
  onPickAction,
  onCancelPendingAction,
  onOpenApprovePasswordModal,
  onCloseApprovePasswordModal,
  onConfirmPendingAction,
}) {
  if (!open || !item) return null;

  const status = String(item.status || '').toLowerCase();
  const canApprove = status === 'pending_review';
  const canActivate = status === 'approved_waiting_installation';
  const canDeactivate = status === 'active';
  const canManage = canApprove || canActivate || canDeactivate;
  const confirmTargetAction = canManage ? String(pendingAction || '') : '';
  const actionLabelByKey = {
    approve: 'Valider',
    reject: 'Refuser',
    activate: 'Activer apres installation',
    deactivate: 'Desactiver client',
  };
  const confirmTargetLabel = actionLabelByKey[confirmTargetAction] || '--';
  const isRejectAction = confirmTargetAction === 'reject';
  const showActionDate = !!confirmTargetAction && !isRejectAction && confirmTargetAction !== 'approve';
  const inlineActivatePasswordStep = confirmTargetAction === 'activate' && approvePasswordModalOpen;
  const passwordDialogOpen = canManage && !!confirmTargetAction && approvePasswordModalOpen && !inlineActivatePasswordStep;
  const inputStyle = {
    width: '100%',
    borderRadius: 10,
    border: `1px solid ${T.border}`,
    background: T.inputBg,
    color: T.text,
    padding: 10,
  };

  const zones = Array.isArray(item.zones_json) ? item.zones_json : [];
  const infoRowStyle = {
    display: 'grid',
    gridTemplateColumns: '170px 1fr',
    gap: 8,
    alignItems: 'start',
    fontSize: 13,
  };
  const labelStyle = { color: T.textMuted, fontWeight: 700 };
  const valueStyle = { color: T.textSub };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2600,
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 760,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: T.card,
          border: `1px solid ${T.border}`,
          borderRadius: 14,
          padding: 16,
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Fermer"
          title="Fermer"
          style={{
            position: 'sticky',
            top: 0,
            float: 'right',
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
            cursor: busy ? 'not-allowed' : 'pointer',
            opacity: busy ? 0.55 : 1,
            marginLeft: 10,
          }}
        >
          ×
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap', paddingRight: 44 }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: T.text }}>
            {buildRegistrationTitle(item)}
          </div>
          <StatusBadge status={status} />
        </div>

        <div
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 10,
            border: `1px solid ${T.border}`,
            background: 'rgba(255,255,255,0.02)',
            display: 'grid',
            gap: 8,
          }}
        >
          <div style={infoRowStyle}>
            <div style={labelStyle}>Email</div>
            <div style={valueStyle}>{item.email}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Telephone</div>
            <div style={valueStyle}>{item.phone || '--'}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Ferme</div>
            <div style={valueStyle}>{item.farm_name || '--'}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Surface totale</div>
            <div style={valueStyle}>{formatArea(item.total_surface)}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Type de sol</div>
            <div style={valueStyle}>{item.soil_type || '--'}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Creee le</div>
            <div style={valueStyle}>{formatDate(item.created_at)}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Validee le</div>
            <div style={valueStyle}>{formatDate(item.approved_at)}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Installation terminee</div>
            <div style={valueStyle}>{formatDate(item.installation_completed_at)}</div>
          </div>
          <div style={infoRowStyle}>
            <div style={labelStyle}>Localisation</div>
            <div style={valueStyle}>{locationDisplay}</div>
          </div>
        </div>

        <div style={{ marginTop: 14, fontSize: 12, color: T.textMuted, fontWeight: 700 }}>Zones demandees</div>
        <div
          style={{
            marginTop: 6,
            display: 'grid',
            gap: 6,
            padding: 10,
            borderRadius: 10,
            border: `1px solid ${T.border}`,
            background: 'rgba(255,255,255,0.02)',
          }}
        >
          {zones.length === 0 ? (
            <div style={{ color: T.textMuted, fontSize: 12 }}>Aucune zone fournie.</div>
          ) : (
            zones.map((zone, index) => (
              <div key={`${zone?.name || 'zone'}-${index}`} style={{ color: '#a5f3fc', fontSize: 12 }}>
                {zone?.name || `Zone ${index + 1}`} | {zone?.culture || '--'} | {formatArea(zone?.surface)}
              </div>
            ))
          )}
        </div>

        {canManage && confirmTargetAction ? (
          <div
            style={{
              marginTop: 12,
              padding: 11,
              borderRadius: 12,
              border: `1px solid ${T.border}`,
              background: 'rgba(255,255,255,0.02)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 12, color: T.textMuted, fontWeight: 800 }}>
              Details action admin: {confirmTargetLabel}
            </div>
            {isRejectAction ? (
              <textarea
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
                rows={3}
                style={{
                  width: '100%',
                  borderRadius: 10,
                  border: '1px solid #f87171',
                  background: T.inputBg,
                  color: T.text,
                  padding: 10,
                  resize: 'vertical',
                }}
                placeholder="Raison du refus (obligatoire)"
              />
            ) : null}
            {showActionDate && !inlineActivatePasswordStep ? (
              <CalendarOnlyDateInput
                value={actionDate}
                onChange={onActionDateChange}
                ariaLabel="Date action admin"
              />
            ) : null}
            {confirmTargetAction === 'approve' ? (
              <>
                <CalendarOnlyDateInput
                  value={plannedInstallationAt}
                  onChange={onPlannedInstallationAtChange}
                  min={new Date().toISOString().slice(0, 10)}
                  ariaLabel="Date prevue installation"
                />
                <div style={{ fontSize: 11, color: T.textMuted }}>
                  Date prevue d'installation (obligatoire). Selection via calendrier uniquement, puis envoi email au client.
                </div>
              </>
            ) : null}
            {actionError && !approvePasswordModalOpen ? (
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
                {actionError}
              </div>
            ) : null}

            {inlineActivatePasswordStep ? (
              <>
                <div>
                  <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>
                    Date d'installation confirmee
                  </div>
                  <div
                    style={{
                      color: T.text,
                      border: `1px solid ${T.border}`,
                      background: T.inputBg,
                      borderRadius: 10,
                      padding: 10,
                    }}
                  >
                    {actionDate || '--'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>
                    Mot de passe admin
                  </div>
                  <input
                    type="password"
                    name="adminPasswordActivate"
                    autoComplete="current-password"
                    autoFocus
                    value={adminPassword}
                    onChange={(event) => onAdminPasswordChange(event.target.value)}
                    placeholder="Saisir le mot de passe administrateur"
                    style={inputStyle}
                  />
                </div>
                {actionError ? (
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
                    {actionError}
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={onCloseApprovePasswordModal}
                    disabled={busy}
                    style={{
                      border: `1px solid ${T.border}`,
                      background: 'transparent',
                      color: T.textSub,
                      borderRadius: 8,
                      padding: '8px 12px',
                      cursor: busy ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Modifier date
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmPendingAction(confirmTargetAction)}
                    disabled={busy}
                    style={{
                      border: '1px solid #22d3ee',
                      background: 'rgba(34,211,238,0.16)',
                      color: '#22d3ee',
                      borderRadius: 8,
                      padding: '8px 12px',
                      fontWeight: 800,
                      cursor: busy ? 'not-allowed' : 'pointer',
                      opacity: busy ? 0.75 : 1,
                    }}
                  >
                    {busy ? 'Traitement...' : 'Confirmer activation'}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!confirmTargetAction || confirmTargetAction === 'approve' ? (
              <button
                onClick={onClose}
                disabled={busy}
                style={{
                  border: `1px solid ${T.border}`,
                  background: 'transparent',
                  color: T.textSub,
                  borderRadius: 8,
                  padding: '8px 12px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                }}
              >
                Fermer
              </button>
            ) : null}

            {canApprove ? (
              <>
                <button
                  onClick={() => {
                    if (confirmTargetAction === 'approve') {
                      onOpenApprovePasswordModal();
                      return;
                    }
                    onPickAction('approve');
                  }}
                  disabled={busy}
                  style={{
                    border: confirmTargetAction === 'approve' ? '1px solid #4ade80' : `1px solid ${T.border}`,
                    background: confirmTargetAction === 'approve' ? 'rgba(74,222,128,0.16)' : 'transparent',
                    color: confirmTargetAction === 'approve' ? '#4ade80' : T.textSub,
                    borderRadius: 8,
                    padding: '8px 12px',
                    fontWeight: 700,
                    cursor: busy ? 'not-allowed' : 'pointer',
                    opacity: busy ? 0.75 : 1,
                  }}
                >
                  {busy ? 'Traitement...' : confirmTargetAction === 'approve' ? 'Continuer' : actionLabelByKey.approve}
                </button>
                {confirmTargetAction !== 'approve' ? (
                  <button
                    onClick={() => {
                      if (confirmTargetAction === 'reject') {
                        onOpenApprovePasswordModal();
                        return;
                      }
                      onPickAction('reject');
                    }}
                    disabled={busy}
                    style={{
                      border: confirmTargetAction === 'reject' ? '1px solid #f87171' : `1px solid ${T.border}`,
                      background: confirmTargetAction === 'reject' ? 'rgba(248,113,113,0.16)' : 'transparent',
                      color: confirmTargetAction === 'reject' ? '#f87171' : T.textSub,
                      borderRadius: 8,
                      padding: '8px 12px',
                      fontWeight: 700,
                      cursor: busy ? 'not-allowed' : 'pointer',
                      opacity: busy ? 0.75 : 1,
                    }}
                  >
                    {busy ? 'Traitement...' : confirmTargetAction === 'reject' ? 'Continuer' : actionLabelByKey.reject}
                  </button>
                ) : null}
              </>
            ) : null}

            {canActivate && !inlineActivatePasswordStep ? (
              <button
                onClick={() => {
                  if (confirmTargetAction === 'activate') {
                    onOpenApprovePasswordModal();
                    return;
                  }
                  onPickAction('activate');
                }}
                disabled={busy}
                style={{
                  border: confirmTargetAction === 'activate' ? '1px solid #22d3ee' : `1px solid ${T.border}`,
                  background: confirmTargetAction === 'activate' ? 'rgba(34,211,238,0.16)' : 'transparent',
                  color: confirmTargetAction === 'activate' ? '#22d3ee' : T.textSub,
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontWeight: 700,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  opacity: busy ? 0.75 : 1,
                }}
              >
                {busy ? 'Traitement...' : confirmTargetAction === 'activate' ? 'Valider date' : actionLabelByKey.activate}
              </button>
            ) : null}

            {canDeactivate ? (
              <button
                onClick={() => {
                  if (confirmTargetAction === 'deactivate') {
                    onOpenApprovePasswordModal();
                    return;
                  }
                  onPickAction('deactivate');
                }}
                disabled={busy}
                style={{
                  border: confirmTargetAction === 'deactivate' ? '1px solid #f87171' : `1px solid ${T.border}`,
                  background: confirmTargetAction === 'deactivate' ? 'rgba(248,113,113,0.16)' : 'transparent',
                  color: confirmTargetAction === 'deactivate' ? '#f87171' : T.textSub,
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontWeight: 700,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  opacity: busy ? 0.75 : 1,
                }}
              >
                {busy ? 'Traitement...' : confirmTargetAction === 'deactivate' ? 'Continuer' : actionLabelByKey.deactivate}
              </button>
            ) : null}

          </div>
        </div>

        {passwordDialogOpen ? (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 3000,
              padding: 16,
              backdropFilter: 'blur(6px)',
            }}
          >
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
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 19, fontWeight: 900, color: T.text }}>Validation administrateur</div>
                  <div style={{ color: T.textSub, fontSize: 13, marginTop: 3 }}>
                    Action: <strong style={{ color: T.text }}>{confirmTargetLabel}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11,
                      borderRadius: 999,
                      padding: '4px 10px',
                      fontWeight: 800,
                      border: `1px solid ${T.border}`,
                      background: 'rgba(255,255,255,0.03)',
                      color: T.textMuted,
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
                      border: '1px solid #22d3ee77',
                      background: 'rgba(34,211,238,0.16)',
                      color: '#67e8f9',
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
                {isRejectAction ? (
                  <div>
                    <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>
                      Raison du refus
                    </div>
                    <div
                      style={{
                        color: T.text,
                        border: `1px solid ${T.border}`,
                        background: T.inputBg,
                        borderRadius: 10,
                        padding: 10,
                        minHeight: 44,
                      }}
                    >
                      {note || '--'}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>
                      {confirmTargetAction === 'approve' ? 'Date prevue installation' : 'Date action'}
                    </div>
                    <div
                      style={{
                        color: T.text,
                        border: `1px solid ${T.border}`,
                        background: T.inputBg,
                        borderRadius: 10,
                        padding: 10,
                      }}
                    >
                      {confirmTargetAction === 'approve' ? plannedInstallationAt : actionDate}
                    </div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 4, fontWeight: 700 }}>
                    Mot de passe admin (obligatoire)
                  </div>
                  <input
                    type="password"
                    name="adminPasswordConfirmAction"
                    autoComplete="current-password"
                    autoFocus
                    value={adminPassword}
                    onChange={(event) => onAdminPasswordChange(event.target.value)}
                    placeholder="Saisir le mot de passe administrateur"
                    style={inputStyle}
                  />
                </div>
              </div>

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

              {actionError ? (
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
                  {actionError}
                </div>
              ) : null}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  onClick={onCancelPendingAction}
                  disabled={busy}
                  style={{
                    border: `1px solid ${T.border}`,
                    background: 'transparent',
                    color: T.textSub,
                    borderRadius: 8,
                    padding: '8px 12px',
                    cursor: busy ? 'not-allowed' : 'pointer',
                  }}
                >
                  Annuler
                </button>
                <button
                  onClick={onCloseApprovePasswordModal}
                  disabled={busy}
                  style={{
                    border: `1px solid ${T.border}`,
                    background: 'transparent',
                    color: T.textSub,
                    borderRadius: 9,
                    padding: '8px 12px',
                    cursor: busy ? 'not-allowed' : 'pointer',
                  }}
                >
                  Retour
                </button>
                <button
                  onClick={() => onConfirmPendingAction(confirmTargetAction)}
                  disabled={busy}
                  style={{
                    border: 'none',
                    background: T.gradient,
                    color: '#04100b',
                    borderRadius: 9,
                    padding: '8px 14px',
                    fontWeight: 900,
                    cursor: busy ? 'not-allowed' : 'pointer',
                    opacity: busy ? 0.75 : 1,
                  }}
                >
                  {busy ? 'Traitement...' : 'Valider action'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: registrations page.
export default function RegistrationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = String(user?.role || '').toLowerCase();
  const isAdmin = role === 'admin';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('pending_review');
  const [filterQuery, setFilterQuery] = useState('');
  const [items, setItems] = useState([]);
  const [locationLabels, setLocationLabels] = useState({});
  const [details, setDetails] = useState({
    open: false,
    item: null,
    note: '',
    actionDate: todayInputDate(),
    adminPassword: '',
    plannedInstallationAt: '',
    pendingAction: '',
    approvePasswordModalOpen: false,
    actionError: '',
    busy: false,
  });

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    }),
    []
  );

  const fetchRegistrations = useCallback(async () => {
    setError('');
    try {
      const response = await fetch(
        `${API_URL}/api/auth/registrations?status=${encodeURIComponent(ALL_STATUSES_QUERY)}`,
        { headers }
      );
      if (response.status === 401) {
        window.dispatchEvent(new Event('sf-auth-expired'));
        return;
      }
      if (response.status === 403) {
        throw new Error('Acces admin requis.');
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Erreur chargement des inscriptions.');
      }
      const payload = await response.json();
      setItems(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setItems([]);
      setError(err.message || 'Erreur chargement des inscriptions.');
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    setLoading(true);
    fetchRegistrations();
  }, [fetchRegistrations]);

  useEffect(() => {
    const interval = window.setInterval(fetchRegistrations, 15000);
    return () => window.clearInterval(interval);
  }, [fetchRegistrations]);

  useEffect(() => {
    const targets = (items || [])
      .filter((item) => !hasReadableLocation(item?.location))
      .map((item) => ({ key: coordsKey(item?.gps_lat, item?.gps_lng), lat: item?.gps_lat, lng: item?.gps_lng }))
      .filter((entry) => entry.key && !locationLabels[entry.key]);

    if (!targets.length) return;

    let cancelled = false;
    const uniqueTargets = Array.from(new Map(targets.map((entry) => [entry.key, entry])).values());

    // JURY-FUNC: Orchestre la logique metier pour: resolve labels.
    const resolveLabels = async () => {
      const updates = {};

      await Promise.all(
        uniqueTargets.map(async (entry) => {
          try {
            const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(entry.lat)}&lon=${encodeURIComponent(entry.lng)}&zoom=13&addressdetails=1&accept-language=fr`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('reverse-geocode-failed');
            const data = await response.json();
            const address = data?.address || {};
            const city = address.city || address.town || address.village || address.municipality || address.suburb || address.county;
            const region = address.state || address.state_district || address.region;
            let label = '';
            if (city && region) label = `${city}, ${region}`;
            else if (city) label = String(city);
            else if (data?.display_name) {
              const parts = String(data.display_name).split(',').map((part) => part.trim()).filter(Boolean);
              label = parts.slice(0, 2).join(', ');
            }
            updates[entry.key] = label || `GPS ${entry.key}`;
          } catch {
            updates[entry.key] = `GPS ${entry.key}`;
          }
        })
      );

      if (!cancelled && Object.keys(updates).length) {
        setLocationLabels((current) => ({ ...current, ...updates }));
      }
    };

    resolveLabels();
    return () => {
      cancelled = true;
    };
  }, [items, locationLabels]);

  const formatLocationDisplay = useCallback(
    (item) => {
      const explicitLocation = hasReadableLocation(item?.location) ? String(item.location).trim() : '';
      const key = coordsKey(item?.gps_lat, item?.gps_lng);
      const coordsText = key ? key.replace(',', ', ') : '';
      const resolved = key ? locationLabels[key] : '';

      if (explicitLocation && coordsText) return `${explicitLocation} | GPS: ${coordsText}`;
      if (explicitLocation) return explicitLocation;
      if (resolved && coordsText && !resolved.startsWith('GPS ')) return `${resolved} | GPS: ${coordsText}`;
      if (coordsText) return `GPS: ${coordsText}`;
      return '--';
    },
    [locationLabels]
  );

  const normalizedFilterQuery = String(filterQuery || '').trim().toLowerCase();
  const filteredItems = useMemo(() => {
    const byStatus = items.filter((item) => String(item?.status || '').toLowerCase() === activeTab);
    if (!normalizedFilterQuery) return byStatus;

    return byStatus.filter((item) => {
      const firstName = String(item?.first_name || '').toLowerCase();
      const lastName = String(item?.last_name || '').toLowerCase();
      const fullName = `${firstName} ${lastName}`.trim();
      const phone = String(item?.phone || '').toLowerCase();
      const email = String(item?.email || '').toLowerCase();
      const farm = String(item?.farm_name || '').toLowerCase();
      return (
        firstName.includes(normalizedFilterQuery) ||
        lastName.includes(normalizedFilterQuery) ||
        fullName.includes(normalizedFilterQuery) ||
        phone.includes(normalizedFilterQuery) ||
        email.includes(normalizedFilterQuery) ||
        farm.includes(normalizedFilterQuery)
      );
    });
  }, [activeTab, items, normalizedFilterQuery]);
  const targetRegistrationId = Number(searchParams.get('registrationId') || 0);

  const countsByStatus = useMemo(() => {
    const counts = {
      pending_review: 0,
      approved_waiting_installation: 0,
      active: 0,
      rejected: 0,
    };
    items.forEach((item) => {
      const status = String(item?.status || '').toLowerCase();
      if (status in counts) counts[status] += 1;
    });
    return counts;
  }, [items]);

  // JURY-FUNC: Orchestre la logique metier pour: open details.
  const openDetails = (item) => {
    setDetails({
      open: true,
      item,
      note: '',
      actionDate: todayInputDate(),
      adminPassword: '',
      plannedInstallationAt: '',
      pendingAction: '',
      approvePasswordModalOpen: false,
      actionError: '',
      busy: false,
    });
  };

  useEffect(() => {
    if (!targetRegistrationId || !items.length) return;
    const target = items.find((item) => Number(item?.id) === targetRegistrationId);
    if (!target) return;
    const targetStatus = String(target?.status || '').toLowerCase();
    if (targetStatus && targetStatus !== activeTab) {
      setActiveTab(targetStatus);
    }
    setDetails({
      open: true,
      item: target,
      note: '',
      actionDate: todayInputDate(),
      adminPassword: '',
      plannedInstallationAt: '',
      pendingAction: '',
      approvePasswordModalOpen: false,
      actionError: '',
      busy: false,
    });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('registrationId');
    setSearchParams(nextParams, { replace: true });
  }, [activeTab, items, searchParams, setSearchParams, targetRegistrationId]);

  // JURY-FUNC: Orchestre la logique metier pour: close details.
  const closeDetails = () => {
    if (details.busy) return;
    setDetails({
      open: false,
      item: null,
      note: '',
      actionDate: todayInputDate(),
      adminPassword: '',
      plannedInstallationAt: '',
      pendingAction: '',
      approvePasswordModalOpen: false,
      actionError: '',
      busy: false,
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: pick pending action.
  const pickPendingAction = (action) => {
    setDetails((current) => {
      if (!current?.item || current.busy) return current;
      return {
        ...current,
        pendingAction: action,
        adminPassword: '',
        actionDate: action === 'activate' ? '' : todayInputDate(),
        note: '',
        approvePasswordModalOpen: false,
        actionError: '',
        plannedInstallationAt: action === 'approve' ? current.plannedInstallationAt : '',
      };
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: cancel pending action.
  const cancelPendingAction = () => {
    setDetails((current) => {
      if (!current || current.busy) return current;
      return {
        ...current,
        pendingAction: '',
        adminPassword: '',
        actionDate: todayInputDate(),
        note: '',
        approvePasswordModalOpen: false,
        actionError: '',
        plannedInstallationAt: '',
      };
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: open admin password modal.
  const openApprovePasswordModal = () => {
    const action = String(details.pendingAction || '').trim();
    if (!action) return;
    const cleanNote = String(details.note || '').trim();
    const cleanActionDate = String(details.actionDate || '').trim();
    const cleanPlannedInstallationDate = String(details.plannedInstallationAt || '').trim();
    const plannedInstallationAtPayload = normalizeInstallationDateForApi(cleanPlannedInstallationDate);

    let validationMessage = '';
    if (action === 'reject' && !cleanNote) {
      validationMessage = 'Raison du refus obligatoire.';
    } else if (action === 'approve' && !plannedInstallationAtPayload) {
      validationMessage = 'Date d installation prevue obligatoire.';
    } else if (action !== 'reject' && action !== 'approve' && !cleanActionDate) {
      validationMessage = 'Date action obligatoire.';
    }

    if (validationMessage) {
      setDetails((current) => ({ ...current, actionError: validationMessage }));
      return;
    }
    setError('');
    setDetails((current) => ({
      ...current,
      approvePasswordModalOpen: true,
      adminPassword: '',
      actionError: '',
    }));
  };

  // JURY-FUNC: Orchestre la logique metier pour: close admin password modal.
  const closeApprovePasswordModal = () => {
    setDetails((current) => ({ ...current, approvePasswordModalOpen: false, adminPassword: '', actionError: '' }));
  };

  // JURY-FUNC: Orchestre la logique metier pour: apply action.
  const applyAction = async (action) => {
    if (!details.item || details.busy) return;

    const cleanNote = String(details.note || '').trim();
    const cleanActionDate = String(details.actionDate || '').trim();
    const cleanAdminPassword = String(details.adminPassword || '').trim();
    const cleanPlannedInstallationDate = String(details.plannedInstallationAt || '').trim();
    const plannedInstallationAtPayload = normalizeInstallationDateForApi(cleanPlannedInstallationDate);
    const actionMeta = action === 'reject' ? cleanNote : cleanActionDate;
    setDetails((current) => ({ ...current, busy: true, actionError: '' }));
    setError('');

    try {
      if (['approve', 'reject', 'activate', 'deactivate'].includes(action)) {
        if (!cleanAdminPassword) throw new Error('Mot de passe admin obligatoire pour confirmer cette action.');
      }
      if (action === 'reject' && !cleanNote) {
        throw new Error('Raison du refus obligatoire.');
      }
      if (action !== 'reject' && !cleanActionDate) {
        throw new Error('Date action obligatoire.');
      }
      if (action === 'approve') {
        if (!plannedInstallationAtPayload) throw new Error('Date d installation prevue obligatoire.');
      }

      if (action === 'approve' || action === 'reject') {
        const response = await fetch(`${API_URL}/api/auth/registrations/${details.item.id}/review`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            action,
            note: actionMeta || null,
            admin_password: cleanAdminPassword,
            planned_installation_at: action === 'approve' ? plannedInstallationAtPayload : null,
          }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.detail || 'Operation invalide.');
        }
      } else if (action === 'activate') {
        const response = await fetch(`${API_URL}/api/auth/registrations/${details.item.id}/activate`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ note: actionMeta || null, admin_password: cleanAdminPassword }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.detail || 'Activation impossible.');
        }
      } else if (action === 'deactivate') {
        const response = await fetch(`${API_URL}/api/auth/registrations/${details.item.id}/deactivate`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ note: actionMeta || null, admin_password: cleanAdminPassword }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.detail || 'Desactivation impossible.');
        }
      }

      closeDetails();
      fetchRegistrations();
    } catch (err) {
      setDetails((current) => ({ ...current, busy: false, actionError: err.message || 'Erreur action admin.' }));
    }
  };

  if (!isAdmin) {
    return (
      <div style={{ padding: '24px 28px', minHeight: '100vh', color: T.text, background: T.bg }}>
        <div style={{ border: `1px solid ${T.border}`, background: T.card, borderRadius: 12, padding: 16 }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Acces non autorise pour cette page.</div>
          <button
            onClick={() => navigate('/')}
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
            Retour dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 28px', minHeight: '100vh', color: T.text, background: T.bg }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Gestion des inscriptions</h1>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count = countsByStatus[tab.key] || 0;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  border: active ? 'none' : `1px solid ${T.border}`,
                  background: active ? T.gradient : T.card,
                  color: active ? '#04100b' : T.text,
                  borderRadius: 999,
                  padding: '7px 12px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: 12,
                }}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={filterQuery}
          onChange={(event) => setFilterQuery(event.target.value)}
          placeholder="Filtrer: nom / prenom / telephone / email / ferme"
          style={{
            width: '100%',
            maxWidth: 700,
            marginLeft: 'auto',
            borderRadius: 10,
            border: `1px solid ${T.border}`,
            background: T.inputBg,
            color: T.text,
            padding: '10px 12px',
            fontSize: 13,
            outline: 'none',
          }}
        />
      </div>

      {error ? (
        <div style={{ marginBottom: 12, background: 'rgba(239,68,68,0.1)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: 10 }}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>Chargement...</div>
      ) : filteredItems.length === 0 ? (
        <div style={{ color: T.textSub, fontSize: 14 }}>
          {normalizedFilterQuery ? 'Aucune demande ne correspond au filtre.' : 'Aucune demande dans cette section.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredItems.map((item) => {
            const zonesCount = Array.isArray(item?.zones_json) ? item.zones_json.length : 0;
            const normalizedStatus = String(item?.status || '').toLowerCase();
            const statusStyle = STATUS_STYLE[normalizedStatus] || { border: T.border };
            return (
              <div
                key={item.id}
                onClick={() => openDetails(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openDetails(item);
                  }
                }}
                style={{
                  border: `1px solid ${T.border}`,
                  background: T.card,
                  borderRadius: 14,
                  padding: 14,
                  display: 'grid',
                  gap: 10,
                  cursor: 'pointer',
                  transition: 'border-color .16s ease, transform .16s ease, box-shadow .16s ease',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                  borderLeft: `4px solid ${statusStyle.border || T.accent}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 260 }}>
                    <div style={{ color: T.text, fontWeight: 900, fontSize: 17 }}>
                      {buildRegistrationTitle(item)}
                    </div>
                    <div style={{ color: T.textMuted, fontSize: 11, marginTop: 3 }}>
                      Cliquer pour ouvrir le detail complet
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <StatusBadge status={item.status} />
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: 8,
                  }}
                >
                  <MetaItem label="Ferme" value={item.farm_name || '--'} />
                  <MetaItem label="Email" value={item.email || '--'} />
                  <MetaItem label="Zones" value={`${zonesCount} zone(s)`} />
                  <MetaItem label="Cree le" value={formatDate(item.created_at)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RegistrationDetailsModal
        open={details.open}
        item={details.item}
        locationDisplay={details.item ? formatLocationDisplay(details.item) : '--'}
        note={details.note}
        actionDate={details.actionDate}
        adminPassword={details.adminPassword}
        plannedInstallationAt={details.plannedInstallationAt}
        pendingAction={details.pendingAction}
        approvePasswordModalOpen={details.approvePasswordModalOpen}
        busy={details.busy}
        actionError={details.actionError}
        onClose={closeDetails}
        onNoteChange={(note) => setDetails((current) => ({ ...current, note, actionError: '' }))}
        onActionDateChange={(actionDate) => setDetails((current) => ({ ...current, actionDate, actionError: '' }))}
        onAdminPasswordChange={(adminPassword) => setDetails((current) => ({ ...current, adminPassword, actionError: '' }))}
        onPlannedInstallationAtChange={(plannedInstallationAt) => setDetails((current) => ({ ...current, plannedInstallationAt, actionError: '' }))}
        onPickAction={pickPendingAction}
        onCancelPendingAction={cancelPendingAction}
        onOpenApprovePasswordModal={openApprovePasswordModal}
        onCloseApprovePasswordModal={closeApprovePasswordModal}
        onConfirmPendingAction={applyAction}
      />
    </div>
  );
}


