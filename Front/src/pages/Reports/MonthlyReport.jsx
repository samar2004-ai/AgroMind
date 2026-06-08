/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\MonthlyReport.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

import { API_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../utils/helpers';
import { getAuthHeaders } from '../../utils/authToken';
import { cleanBrokenText } from '../../utils/textClean';

const STATUS_COLOR = {
  NORMAL: '#15803d',
  WARNING: '#b45309',
  CRITICAL: '#b91c1c',
  NO_DATA: '#475569',
};

const STATUS_BG = {
  NORMAL: '#e8f7ed',
  WARNING: '#fff5e9',
  CRITICAL: '#feeceb',
  NO_DATA: '#eef2f7',
};

const PRINT_CSS = `
@media print {
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    overflow: visible !important;
  }
  .no-print { display: none !important; }
  body * { visibility: hidden !important; }
  #agromind-print-root, #agromind-print-root * { visibility: visible !important; }
  #agromind-print-root {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    max-width: none !important;
    width: 100% !important;
    margin: 0 !important;
    border: none !important;
    padding: 0 !important;
    background: #fff !important;
    z-index: 9999 !important;
  }
  #agromind-print-root .report-page {
    box-shadow: none !important;
    border: none !important;
    border-radius: 0 !important;
    margin: 0 !important;
    max-width: none !important;
    width: 100% !important;
  }
  @page { size: A4 portrait; margin: 10mm; }
}
`;

// JURY-FUNC: Orchestre la logique metier pour: to month value.
function toMonthValue(v) {
  if (v && /^\d{4}-\d{2}$/.test(v)) return v;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// JURY-FUNC: Orchestre la logique metier pour: prev month.
function prevMonth(mv) {
  if (!/^\d{4}-\d{2}$/.test(mv || '')) return mv;
  const [y, m] = mv.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

function monthIndexValue(mv) {
  if (!/^\d{4}-\d{2}$/.test(mv || '')) return 0;
  const [year, month] = mv.split('-').map(Number);
  return year * 12 + month;
}

// JURY-FUNC: Orchestre la logique metier pour: water from entry.
function waterFromEntry(entry) {
  try {
    if (!entry) return null;
    const s = parseFloat(entry?.start);
    const e = parseFloat(entry?.end);
    const hasAdded = String(entry?.added ?? '').trim() !== '';
    const a = hasAdded ? parseFloat(entry?.added) : 0;
    if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
    if (hasAdded) {
      if (!Number.isFinite(a) || a < 0) return null;
      const exact = s + a - e;
      if (exact < 0) return null;
      return +exact.toFixed(2);
    }
    if (e > s) return null;
    return +(s - e).toFixed(2);
  } catch {
    return null;
  }
}

// JURY-FUNC: Transforme/formate les donnees pour: format count.
function formatCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR').format(n);
}

// JURY-FUNC: Transforme/formate les donnees pour: normalize label.
function normalizeLabel(v) {
  return cleanBrokenText(String(v || ''))
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// JURY-FUNC: Orchestre la logique metier pour: clamp percent.
function clampPercent(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

// JURY-FUNC: Orchestre la logique metier pour: zone status.
function zoneStatus(avgScore) {
  if (avgScore >= 70) return 'NORMAL';
  if (avgScore >= 40) return 'WARNING';
  return 'CRITICAL';
}

// JURY-FUNC: Orchestre la logique metier pour: farmer status label.
function farmerStatusLabel(statusKey) {
  const key = String(statusKey || 'NO_DATA').toUpperCase();
  if (key === 'NORMAL') return 'Bon';
  if (key === 'WARNING') return 'A suivre';
  if (key === 'CRITICAL') return 'Urgent';
  return 'Pas de donnees';
}

// JURY-FUNC: Orchestre la logique metier pour: status badge.
function statusBadge(status) {
  const key = String(status || 'NO_DATA').toUpperCase();
  return {
    color: STATUS_COLOR[key] || STATUS_COLOR.NO_DATA,
    background: STATUS_BG[key] || STATUS_BG.NO_DATA,
    border: `1px solid ${STATUS_COLOR[key] || STATUS_COLOR.NO_DATA}33`,
  };
}

// JURY-FUNC: Orchestre la logique metier pour: metric box.
function metricBox(label, value, sub, color) {
  return {
    label,
    value,
    sub,
    color,
  };
}

// JURY-FUNC: Orchestre la logique metier pour: score color.
function scoreColor(score) {
  if (score >= 70) return '#15803d';
  if (score >= 40) return '#b45309';
  return '#b91c1c';
}

// JURY-FUNC: Transforme/formate les donnees pour: build zone notes.
function buildZoneNotes(z) {
  const notes = [];
  if ((z.critical_alerts || 0) > 0) notes.push(`${z.critical_alerts} alerte(s) urgente(s) sur cette zone.`);
  if ((z.alerts_total || 0) === 0) notes.push('Aucune alerte ce mois-ci.');
  if ((z.avg_score || 0) >= 70) notes.push('Zone stable, continue comme ca.');
  if ((z.avg_score || 0) < 40) notes.push('Zone sensible: verifier eau et etat des plantes.');
  if (notes.length === 0) notes.push('Zone a suivre regulierement.');
  return notes.slice(0, 2);
}

// JURY-FUNC: Orchestre la logique metier pour: monthly report.
export default function MonthlyReport({ zoneId, farmId, initialMonth }) {
  const { logout } = useAuth();
  const [month, setMonth] = useState(toMonthValue(initialMonth));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [waterStart, setWaterStart] = useState('');
  const [waterEnd, setWaterEnd] = useState('');
  const [waterAdditions, setWaterAdditions] = useState(['']);
  const [prevWaterEntry, setPrevWaterEntry] = useState(null);
  const [waterEntryExists, setWaterEntryExists] = useState(false);
  const [waterSyncError, setWaterSyncError] = useState('');
  const [waterDirty, setWaterDirty] = useState(false);
  const [waterSaving, setWaterSaving] = useState(false);
  const [waterInfo, setWaterInfo] = useState('');
  const reportContentRef = useRef(null);

  const prevMonthValue = prevMonth(month);
  const waterScopeQuery = useMemo(
    () => (farmId ? `farm_id=${farmId}` : `zone_id=${zoneId}`),
    [farmId, zoneId]
  );

  useEffect(() => {
    if (!farmId && !zoneId) return;
    let cancelled = false;
    setWaterSyncError('');
    setWaterInfo('');

    // JURY-FUNC: Recupere les donnees pour: fetch water entries.
    const fetchWaterEntries = async () => {
      try {
        const currentUrl = `${API_URL}/api/reports/monthly-water?month=${encodeURIComponent(month)}&${waterScopeQuery}`;
        const prevUrl = `${API_URL}/api/reports/monthly-water?month=${encodeURIComponent(prevMonthValue)}&${waterScopeQuery}`;

        const [currentRes, prevRes] = await Promise.all([
          fetch(currentUrl, { headers: getAuthHeaders() }),
          fetch(prevUrl, { headers: getAuthHeaders() }),
        ]);

        if (currentRes.status === 401 || prevRes.status === 401) {
          logout();
          throw new Error('Session expiree. Reconnecte-toi.');
        }
        if (!currentRes.ok || !prevRes.ok) {
          throw new Error('Impossible de charger les donnees eau.');
        }

        const [currentPayload, prevPayload] = await Promise.all([currentRes.json(), prevRes.json()]);
        if (cancelled) return;

        setWaterStart(currentPayload?.exists ? (currentPayload?.start ?? '') : '');
        setWaterEnd(currentPayload?.exists ? (currentPayload?.end ?? '') : '');
        const addedValue = currentPayload?.exists ? currentPayload?.added : null;
        if (String(addedValue ?? '').trim() !== '') {
          setWaterAdditions([String(addedValue)]);
        } else {
          setWaterAdditions(['']);
        }
        setWaterEntryExists(Boolean(currentPayload?.exists));
        setWaterDirty(false);
        setPrevWaterEntry(prevPayload?.exists ? prevPayload : null);
      } catch (e) {
        if (cancelled) return;
        setWaterStart('');
        setWaterEnd('');
        setWaterAdditions(['']);
        setWaterEntryExists(false);
        setWaterDirty(false);
        setPrevWaterEntry(null);
        setWaterSyncError(e.message || 'Erreur synchronisation eau.');
      }
    };

    fetchWaterEntries();
    return () => {
      cancelled = true;
    };
  }, [month, prevMonthValue, waterScopeQuery, farmId, zoneId, logout]);

  const additionsMeta = useMemo(() => {
    const raw = Array.isArray(waterAdditions) ? waterAdditions : [];
    const cleaned = raw.map((v) => String(v ?? '').trim());
    const filled = cleaned.filter((v) => v !== '');
    const parsed = filled.map((v) => Number(v));
    const invalid = parsed.some((n) => !Number.isFinite(n) || n < 0);
    const total = invalid ? null : parsed.reduce((sum, n) => sum + n, 0);
    return {
      hasAny: filled.length > 0,
      count: filled.length,
      invalid,
      total,
    };
  }, [waterAdditions]);
  const waterAddedTotal = additionsMeta.total;

  const waterCalc = useMemo(() => {
    const hasStart = String(waterStart).trim() !== '';
    const hasEnd = String(waterEnd).trim() !== '';
    const hasAdded = additionsMeta.hasAny;

    if (!hasStart && !hasEnd && !hasAdded) {
      return {
        used: null,
        reliability: 'NONE',
        methodLabel: 'Donnees en attente',
        issue: 'empty',
      };
    }

    const s = parseFloat(waterStart);
    const e = parseFloat(waterEnd);
    const a = hasAdded ? waterAddedTotal : 0;

    if (!hasStart || !hasEnd) {
      return {
        used: null,
        reliability: 'LOW',
        methodLabel: 'Donnees incompletes',
        issue: 'missing_start_end',
      };
    }

    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e < 0) {
      return {
        used: null,
        reliability: 'LOW',
        methodLabel: 'Valeurs a verifier',
        issue: 'invalid_start_end',
      };
    }

    if (hasAdded && (additionsMeta.invalid || !Number.isFinite(a) || a < 0)) {
      return {
        used: null,
        reliability: 'LOW',
        methodLabel: 'Ajustements a verifier',
        issue: 'invalid_added',
      };
    }

    if (hasAdded) {
      const exact = +(s + a - e).toFixed(2);
      if (exact < 0) {
        return {
          used: null,
          reliability: 'LOW',
          methodLabel: 'Valeurs a corriger',
          issue: 'negative_result',
        };
      }
      return {
        used: exact,
        reliability: 'HIGH',
        methodLabel: "Calcul d'apres releves",
        issue: null,
      };
    }

    if (e <= s) {
      return {
        used: +(s - e).toFixed(2),
        reliability: 'MEDIUM',
        methodLabel: 'Estimation calculee',
        issue: null,
      };
    }

    return {
      used: null,
      reliability: 'LOW',
      methodLabel: 'Ajustement requis',
      issue: 'missing_added_with_refill',
    };
  }, [waterStart, waterEnd, additionsMeta.hasAny, additionsMeta.invalid, waterAddedTotal]);

  const waterUsed = waterCalc.used;

  const prevWaterUsed = useMemo(() => waterFromEntry(prevWaterEntry), [prevWaterEntry]);
  const waterDelta =
    waterUsed !== null && prevWaterUsed !== null ? +(waterUsed - prevWaterUsed).toFixed(2) : null;
  const waterReliability = waterCalc.reliability;
  const waterMethodLabel = waterCalc.methodLabel;
  const waterCanExport = waterReliability === 'HIGH' || waterReliability === 'MEDIUM';
  const waterInvalid = waterReliability === 'LOW';
  const currentMonth = toMonthValue(new Date());
  const selectedMonthIndex = monthIndexValue(month);
  const currentMonthIndex = monthIndexValue(currentMonth);
  const isPastMonth = selectedMonthIndex < currentMonthIndex;
  const isFutureMonth = selectedMonthIndex > currentMonthIndex;
  const reportLocked = isPastMonth && waterEntryExists;
  const waterFormEditable = !reportLocked && !isFutureMonth;

  useEffect(() => {
    if (document.getElementById('agromind-print-css')) return undefined;
    const style = document.createElement('style');
    style.id = 'agromind-print-css';
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    return () => {
      document.getElementById('agromind-print-css')?.remove();
    };
  }, []);

  const fetchReport = useCallback(async () => {
    if (!zoneId && !farmId) {
      setError('zoneId ou farmId requis.');
      return null;
    }

    setLoading(true);
    setError('');
    try {
      const endpoint = farmId
        ? `${API_URL}/api/reports/monthly/farm/${farmId}?month=${encodeURIComponent(month)}&include_text=true`
        : `${API_URL}/api/reports/monthly/${zoneId}?month=${encodeURIComponent(month)}&include_text=true`;

      const res = await fetch(endpoint, { headers: getAuthHeaders() });

      if (res.status === 401) {
        logout();
        throw new Error('Session expiree. Reconnecte-toi.');
      }

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Erreur serveur');
      }

      const payload = await res.json();
      setReport(payload);
      return payload;
    } catch (e) {
      setError(e.message || 'Erreur');
      setReport(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [zoneId, farmId, month, logout]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const health = report?.health_summary || {};
  const alerts = report?.alerts_summary || {};
  const resources = report?.resources || {};
  const diseaseScanSummary = report?.disease_scan_summary || {};
  const diseases = Array.isArray(report?.diseases_detected)
    ? report.diseases_detected.map((d) => ({
        ...d,
        name: cleanBrokenText(d.name),
        first_seen: cleanBrokenText(d.first_seen),
      }))
    : [];
  const recs = Array.isArray(report?.top_recommendations)
    ? report.top_recommendations.map((r) => ({
        ...r,
        action: cleanBrokenText(r.action),
      }))
    : [];
  const scanCount = Number(diseaseScanSummary?.scans_count ?? 0);
  const scanAvgConfidence = Number(diseaseScanSummary?.avg_confidence ?? 0);
  const scanHighCount = Number(diseaseScanSummary?.high_confidence_count ?? 0);
  const scanMediumCount = Number(diseaseScanSummary?.medium_confidence_count ?? 0);
  const scanLowCount = Number(diseaseScanSummary?.low_confidence_count ?? 0);
  const scanReliableCount = scanHighCount + scanMediumCount;
  const scanTopDiseases = Array.isArray(diseaseScanSummary?.top_diseases)
    ? diseaseScanSummary.top_diseases.map((item) => ({
        name: cleanBrokenText(item?.name),
        scans: Number(item?.scans ?? 0),
        avg_confidence: Number(item?.avg_confidence ?? 0),
      }))
    : [];
  const irrigationNextAction = cleanBrokenText(report?.irrigation_next_action || '');
  const irrigationEfficiencyScore = Number(report?.irrigation_efficiency_score ?? 0);

  const zones =
    Array.isArray(report?.zone_summaries) && report.zone_summaries.length > 0
      ? report.zone_summaries
      : report
        ? [
            {
              zone_id: report.zone_id || zoneId || 0,
              zone_name: report.zone_name || `Zone ${zoneId || '-'}`,
              avg_score: Number(health.avg_score || 0),
              alerts_total: Number(alerts.total || 0),
              critical_alerts: Number(alerts.critical || 0),
            },
          ]
        : [];

  const canExport =
    Boolean(report) &&
    isPastMonth &&
    !loading &&
    !exporting &&
    !waterSaving &&
    waterCanExport &&
    !waterDirty;

  const hasRealData =
    Number(health.avg_score || 0) > 0 ||
    Number(alerts.total || 0) > 0 ||
    Number(health.days_normal || 0) > 0 ||
    Number(health.days_warning || 0) > 0 ||
    Number(health.days_critical || 0) > 0;

  const visibleZones = hasRealData ? zones : [];

  const globalStatus = hasRealData ? (health.global_status || 'NO_DATA') : 'NO_DATA';
  const statusLabel = farmerStatusLabel(globalStatus);
  const metricCards = [
    metricBox('Etat general', hasRealData ? `${health.avg_score ?? 0}/100` : '--', statusLabel, STATUS_COLOR[globalStatus] || '#475569'),
    metricBox('Alertes urgentes', formatCount(alerts.critical ?? 0), `${formatCount(alerts.total ?? 0)} alertes au total`, '#b91c1c'),
    metricBox('Eau consommee', waterUsed !== null ? `${waterUsed} L` : '--', waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L vs mois precedent` : waterMethodLabel, '#0284c7'),
    metricBox('Scans maladies', formatCount(scanCount), `Fiables: ${scanReliableCount} | moyenne: ${scanAvgConfidence || 0}%`, '#2563eb'),
  ];

  const waterReliabilityMeta = {
    HIGH: { label: 'Elevee', color: '#15803d' },
    MEDIUM: { label: 'Moyenne', color: '#b45309' },
    LOW: { label: 'Faible', color: '#b91c1c' },
    NONE: { label: '--', color: '#64748b' },
  };
  const waterReliabilityView = waterReliabilityMeta[waterReliability] || waterReliabilityMeta.NONE;
  const irrigationScoreSummary =
    irrigationEfficiencyScore >= 75
      ? 'bon niveau'
      : irrigationEfficiencyScore >= 50
        ? 'niveau moyen'
        : 'niveau faible';
  const waterStartView = String(waterStart).trim() !== '' ? `${waterStart} L` : '--';
  const waterEndView = String(waterEnd).trim() !== '' ? `${waterEnd} L` : '--';
  const waterAddedView =
    additionsMeta.hasAny && waterAddedTotal !== null
      ? additionsMeta.count > 1
        ? `${Number(waterAddedTotal.toFixed(2))} L (${additionsMeta.count} ajouts)`
        : `${Number(waterAddedTotal.toFixed(2))} L`
      : '--';

  let waterWarningText = 'Renseigne debut et fin pour calculer la consommation.';
  if (waterCalc.issue === 'missing_added_with_refill') {
    waterWarningText = 'Le niveau de fin est superieur: ajoute la quantite d eau ajoutee.';
  } else if (waterCalc.issue === 'missing_start_end') {
    waterWarningText = 'Complete au minimum niveau debut et niveau fin.';
  } else if (waterCalc.issue === 'invalid_added') {
    waterWarningText = 'Valeur "Ajouts eau" invalide (nombre positif attendu).';
  } else if (waterCalc.issue === 'invalid_start_end' || waterCalc.issue === 'negative_result') {
    waterWarningText = 'Valeurs eau incoherentes. Verifie debut, fin et ajouts.';
  }

  const saveWaterInputs = useCallback(async () => {
    if (!farmId && !zoneId) return;

    setWaterSyncError('');
    setWaterInfo('');

    if (reportLocked) {
      setWaterInfo('Rapport deja depose: les compteurs sont verrouilles.');
      return;
    }

    if (isFutureMonth) {
      setWaterSyncError('Impossible de saisir les compteurs pour un mois futur.');
      return;
    }

    if (waterCalc.issue && waterCalc.issue !== 'empty') {
      setWaterSyncError(waterWarningText);
      return;
    }

    if (waterCalc.issue === 'empty') {
      const ok = window.confirm('Les champs sont vides. Supprimer les valeurs eau de ce mois ?');
      if (!ok) return;
    }

    const baseUrl = `${API_URL}/api/reports/monthly-water?month=${encodeURIComponent(month)}&${waterScopeQuery}`;
    setWaterSaving(true);

    try {
      if (waterCalc.issue === 'empty') {
        const delRes = await fetch(baseUrl, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        if (delRes.status === 401) {
          logout();
          throw new Error('Session expiree. Reconnecte-toi.');
        }
        if (!delRes.ok) throw new Error('Suppression eau impossible.');
        setWaterEntryExists(false);
      } else {
        const putRes = await fetch(baseUrl, {
          method: 'PUT',
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            start: String(waterStart).trim() === '' ? null : Number(waterStart),
            end: String(waterEnd).trim() === '' ? null : Number(waterEnd),
            added:
              additionsMeta.hasAny && waterAddedTotal !== null
                ? Number(waterAddedTotal.toFixed(2))
                : null,
          }),
        });
        if (putRes.status === 401) {
          logout();
          throw new Error('Session expiree. Reconnecte-toi.');
        }
        if (!putRes.ok) {
          const payload = await putRes.json().catch(() => ({}));
          throw new Error(payload?.detail || 'Validation compteur impossible.');
        }
        setWaterEntryExists(true);
      }

      setWaterDirty(false);
      setWaterInfo(isPastMonth ? 'Compteur valide. Rapport final pret pour export.' : 'Compteur enregistre pour le mois en cours.');
      await fetchReport();
    } catch (e) {
      setWaterSyncError(e.message || 'Erreur synchronisation eau.');
    } finally {
      setWaterSaving(false);
    }
  }, [
    farmId,
    zoneId,
    month,
    waterScopeQuery,
    reportLocked,
    isFutureMonth,
    isPastMonth,
    waterCalc.issue,
    waterWarningText,
    waterStart,
    waterEnd,
    additionsMeta.hasAny,
    waterAddedTotal,
    logout,
    fetchReport,
  ]);

  // JURY-FUNC: Orchestre la logique metier pour: handle water start change.
  const handleWaterStartChange = (e) => {
    if (!waterFormEditable) return;
    setWaterStart(e.target.value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle water end change.
  const handleWaterEndChange = (e) => {
    if (!waterFormEditable) return;
    setWaterEnd(e.target.value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle water added change.
  const handleWaterAddedChange = (index, value) => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => prev.map((entry, i) => (i === index ? value : entry)));
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle add water addition.
  const handleAddWaterAddition = () => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => [...prev, '']);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle remove water addition.
  const handleRemoveWaterAddition = (index) => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  const exportBlockReason = waterDirty
    ? 'Valide d abord les compteurs du mois avant export.'
    : !isPastMonth
      ? 'Le rapport final ne peut etre exporte qu apres la fin du mois.'
      : !waterCanExport
        ? waterWarningText
        : !report
          ? 'Rapport indisponible pour ce mois.'
          : '';

  const watchPoints = [];
  if ((alerts.critical || 0) > 0) watchPoints.push(`${alerts.critical} alerte(s) urgente(s) a traiter rapidement.`);
  if (diseases.length > 0) watchPoints.push(`${diseases.length} type(s) de maladies detectees ce mois.`);
  if ((resources.ec_alerts || 0) > 0) watchPoints.push(`${resources.ec_alerts} alerte(s) sur l'equilibre du sol a verifier.`);
  if (scanLowCount > 0) watchPoints.push(`${scanLowCount} scan(s) non concluants (<70%): refaire photo plus nette.`);
  if (watchPoints.length === 0) watchPoints.push('Pas de signal critique majeur sur cette periode.');

  const positivePoints = [];
  if ((resources.irrigation_avoided_rain || 0) > 0) positivePoints.push(`${resources.irrigation_avoided_rain} arrosage(s) evites grace au suivi meteo.`);
  if ((resources.estimated_water_saved_liters || 0) > 0) positivePoints.push(`${resources.estimated_water_saved_liters} L d eau economises (approx.).`);
  if (scanHighCount > 0) positivePoints.push(`${scanHighCount} scan(s) avec confiance elevee.`);
  if (zones.some((z) => Number(z.avg_score || 0) >= 70)) positivePoints.push('Au moins une zone est restee dans un etat stable.');
  if (positivePoints.length === 0) positivePoints.push('Continuer la surveillance reguliere de la ferme.');

  // JURY-FUNC: Orchestre la logique metier pour: export pdf report.
  const exportPdfReport = async () => {
    if (!reportContentRef.current) return;

    const target = reportContentRef.current;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const usableWidth = pageWidth - margin * 2;
    const usableHeight = pageHeight - margin * 2;

    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      scrollX: -window.scrollX,
      scrollY: -window.scrollY,
      windowWidth: target.scrollWidth,
      windowHeight: target.scrollHeight,
    });

    const imgData = canvas.toDataURL('image/png');
    const imgHeight = (canvas.height * usableWidth) / canvas.width;

    let heightLeft = imgHeight;
    let y = margin;

    pdf.addImage(imgData, 'PNG', margin, y, usableWidth, imgHeight, undefined, 'FAST');
    heightLeft -= usableHeight;

    while (heightLeft > 0) {
      pdf.addPage();
      y = margin - (imgHeight - heightLeft);
      pdf.addImage(imgData, 'PNG', margin, y, usableWidth, imgHeight, undefined, 'FAST');
      heightLeft -= usableHeight;
    }

    pdf.save(`agromind-report-${month}-${farmId || zoneId || 'scope'}.pdf`);
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle export with auto generate.
  const handleExportWithAutoGenerate = async () => {
    if (!canExport) {
      if (exportBlockReason) setError(exportBlockReason);
      return;
    }

    setExporting(true);
    try {
      await fetchReport();
      await exportPdfReport();
    } finally {
      setExporting(false);
    }
  };

  const waterValidationStatus = reportLocked
    ? 'Rapport depose - verrouille'
    : waterDirty
      ? 'Compteur non valide'
      : waterEntryExists
        ? 'Compteur valide'
        : 'Compteur en attente';
  const waterValidationColor = reportLocked ? '#15803d' : waterDirty ? '#b45309' : waterEntryExists ? '#15803d' : '#64748b';

  return (
    <div style={{ padding: 24, background: 'radial-gradient(circle at top left, #0d2713 0%, #04100b 45%, #020704 100%)', minHeight: '100vh', color: T.text || '#0f172a' }}>
      <div
        className="no-print"
        style={{
          maxWidth: 980,
          margin: '0 auto 20px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4, fontWeight: 700 }}>Mois</div>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 14, background: '#fff' }}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4, fontWeight: 700 }}>Niveau debut (L)</div>
            <input
              type="number"
              placeholder="ex: 1200"
              value={waterStart}
              onChange={handleWaterStartChange}
              disabled={!waterFormEditable}
              style={{
                border: '1px solid #d1d5db',
                borderRadius: 8,
                padding: '8px 10px',
                fontSize: 13,
                width: 140,
                background: waterFormEditable ? '#fff' : '#e2e8f0',
                opacity: waterFormEditable ? 1 : 0.65,
                cursor: waterFormEditable ? 'text' : 'not-allowed',
              }}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: waterInvalid ? '#b45309' : '#6b7280', marginBottom: 4, fontWeight: 700 }}>Niveau fin (L)</div>
            <input
              type="number"
              placeholder="ex: 980"
              value={waterEnd}
              onChange={handleWaterEndChange}
              disabled={!waterFormEditable}
              style={{
                border: `1px solid ${waterInvalid ? '#b45309' : '#d1d5db'}`,
                borderRadius: 8,
                padding: '8px 10px',
                fontSize: 13,
                width: 140,
                background: waterFormEditable ? '#fff' : '#e2e8f0',
                opacity: waterFormEditable ? 1 : 0.65,
                cursor: waterFormEditable ? 'text' : 'not-allowed',
              }}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: waterCalc.issue === 'invalid_added' ? '#b45309' : '#6b7280', marginBottom: 4, fontWeight: 700 }}>
              + Ajouts eau (L)
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {waterAdditions.map((value, index) => (
                <div key={`added-${index}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    placeholder={index === 0 ? 'ex: 250' : 'ex: 120'}
                    value={value}
                    onChange={(e) => handleWaterAddedChange(index, e.target.value)}
                    disabled={!waterFormEditable}
                    style={{
                      border: `1px solid ${waterCalc.issue === 'invalid_added' ? '#b45309' : '#d1d5db'}`,
                      borderRadius: 8,
                      padding: '8px 10px',
                      fontSize: 13,
                      width: 140,
                      background: waterFormEditable ? '#fff' : '#e2e8f0',
                      opacity: waterFormEditable ? 1 : 0.65,
                      cursor: waterFormEditable ? 'text' : 'not-allowed',
                    }}
                  />
                  {waterAdditions.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveWaterAddition(index)}
                      disabled={!waterFormEditable}
                      style={{
                        border: '1px solid #b91c1c',
                        borderRadius: 8,
                        padding: '6px 9px',
                        background: '#fef2f2',
                        color: '#b91c1c',
                        fontWeight: 800,
                        cursor: waterFormEditable ? 'pointer' : 'not-allowed',
                        opacity: waterFormEditable ? 1 : 0.45,
                      }}
                      title="Supprimer cette valeur"
                    >
                      -
                    </button>
                  ) : null}
                </div>
              ))}
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Total ajouts: {waterAddedTotal !== null && additionsMeta.hasAny ? Number(waterAddedTotal.toFixed(2)) : 0} L
              </div>
              <button
                type="button"
                onClick={handleAddWaterAddition}
                disabled={!waterFormEditable}
                style={{
                  border: '1px solid #166534',
                  borderRadius: 8,
                  padding: '8px 10px',
                  background: '#ecfdf3',
                  color: '#166534',
                  fontWeight: 800,
                  cursor: waterFormEditable ? 'pointer' : 'not-allowed',
                  opacity: waterFormEditable ? 1 : 0.45,
                  width: 'fit-content',
                }}
                title="Ajouter une autre valeur"
              >
                + Ajouter un remplissage
              </button>
            </div>
          </div>

          <button
            onClick={saveWaterInputs}
            disabled={waterSaving || !waterFormEditable || (!waterDirty && !waterSyncError)}
            style={{
              border: 'none',
              borderRadius: 8,
              padding: '10px 16px',
              background: '#0f4b2b',
              color: '#fff',
              fontWeight: 700,
              cursor: waterSaving || !waterFormEditable || (!waterDirty && !waterSyncError) ? 'not-allowed' : 'pointer',
              opacity: waterSaving || !waterFormEditable || (!waterDirty && !waterSyncError) ? 0.6 : 1,
              fontSize: 13,
            }}
          >
            {waterSaving ? 'Validation...' : reportLocked ? 'Rapport verrouille' : isFutureMonth ? 'Saisie indisponible' : 'Valider compteur'}
          </button>

        </div>

        <button
          onClick={handleExportWithAutoGenerate}
          disabled={!canExport}
          style={{
            border: '1px solid #385b42',
            borderRadius: 8,
            padding: '10px 20px',
            background: canExport ? '#0f3a21' : '#94a3b8',
            color: '#fff',
            fontWeight: 700,
            cursor: canExport ? 'pointer' : 'not-allowed',
            fontSize: 14,
          }}
        >
          {exporting ? 'Generation...' : isPastMonth ? 'Exporter le rapport' : 'Export final indisponible'}
        </button>
      </div>

      <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: waterValidationColor, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
          {waterValidationStatus}
        </div>
        <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
          Mise a jour apres action
        </div>
      </div>

      {!canExport && report ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '10px 14px', background: '#fefce8', border: '1px solid #fcd34d', borderRadius: 8, fontSize: 13, color: '#78350f' }}>
          {exportBlockReason}
        </div>
      ) : null}

      {reportLocked ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '10px 14px', background: '#ecfdf3', border: '1px solid #86efac', borderRadius: 8, fontSize: 13, color: '#166534' }}>
          Rapport deja depose: les compteurs sont verrouilles. Consultation et export uniquement.
        </div>
      ) : null}

      {error ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '12px 16px', background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, color: '#991b1b', fontSize: 14 }}>
          {error}
        </div>
      ) : null}

      {waterSyncError ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '10px 14px', background: '#fff7ed', border: '1px solid #fdba74', borderRadius: 8, fontSize: 13, color: '#9a3412' }}>
          {waterSyncError}
        </div>
      ) : null}

      {waterInfo ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '10px 14px', background: '#ecfdf3', border: '1px solid #86efac', borderRadius: 8, fontSize: 13, color: '#166534' }}>
          {waterInfo}
        </div>
      ) : null}

      <div ref={reportContentRef} style={{ maxWidth: 980, margin: '0 auto', display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
            {metricCards.map((card) => (
              <div key={card.label} style={{ border: '1px solid rgba(148, 163, 184, 0.25)', borderTop: `3px solid ${card.color}`, borderRadius: 12, padding: '12px 14px', background: 'rgba(7, 24, 16, 0.7)' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700, marginBottom: 6 }}>{card.label}</div>
                <div style={{ fontSize: 30, lineHeight: 1, fontWeight: 800, color: '#f8fafc' }}>{card.value}</div>
                <div style={{ marginTop: 8, fontSize: 12, color: '#cbd5e1' }}>{card.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', background: 'rgba(7, 24, 16, 0.7)', borderRadius: 14, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Etat des zones</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {visibleZones.length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>Donnees de zones non disponibles pour cette periode.</div>
              ) : visibleZones.map((z) => {
                const zStatus = zoneStatus(Number(z.avg_score || 0));
                const badge = statusBadge(zStatus);
                const score = clampPercent(z.avg_score || 0);
                const notes = buildZoneNotes(z);
                return (
                  <div key={`${z.zone_id}-${z.zone_name}`} style={{ border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 10, padding: '10px 12px', background: 'rgba(2, 10, 7, 0.6)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc' }}>{z.zone_name}</div>
                      <span style={{ ...badge, borderRadius: 999, padding: '3px 10px', fontSize: 11, fontWeight: 800 }}>{zStatus}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: '#94a3b8', minWidth: 70 }}>Score</span>
                      <div style={{ flex: 1, height: 7, borderRadius: 999, background: '#1f2937' }}>
                        <div style={{ width: `${score}%`, height: 7, borderRadius: 999, background: scoreColor(score) }} />
                      </div>
                      <span style={{ minWidth: 58, textAlign: 'right', fontSize: 12, fontWeight: 700, color: '#f1f5f9' }}>{score}/100</span>
                    </div>
                    <div style={{ marginTop: 8, display: 'grid', gap: 2 }}>
                      {notes.map((n) => (
                        <div key={n} style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.7 }}>- {n}</div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', background: 'rgba(7, 24, 16, 0.7)', borderRadius: 14, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Scans des feuilles (IA)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginBottom: 10 }}>
              <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 8, padding: '8px 10px', background: 'rgba(2, 10, 7, 0.6)' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Scans effectues</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc' }}>{scanCount}</div>
              </div>
              <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 8, padding: '8px 10px', background: 'rgba(2, 10, 7, 0.6)' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Confiance moyenne</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc' }}>{scanAvgConfidence}%</div>
              </div>
              <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 8, padding: '8px 10px', background: 'rgba(2, 10, 7, 0.6)' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Non concluants (&lt;70%)</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#fbbf24' }}>{scanLowCount}</div>
              </div>
            </div>
            {scanTopDiseases.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>Aucun scan photo enregistre pour ce mois.</div>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>
                {scanTopDiseases.slice(0, 3).map((item) => (
                  <div key={`${item.name}-${item.scans}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 210, fontSize: 12, color: '#e2e8f0' }}>
                      {normalizeLabel(item.name)} ({item.scans} scan{item.scans > 1 ? 's' : ''})
                    </div>
                    <div style={{ flex: 1, height: 8, borderRadius: 999, background: '#1f2937' }}>
                      <div style={{ width: `${Math.max(8, Math.min(100, item.avg_confidence))}%`, height: 8, borderRadius: 999, background: '#2563eb' }} />
                    </div>
                    <div style={{ width: 55, textAlign: 'right', fontSize: 12, fontWeight: 700, color: '#f8fafc' }}>{item.avg_confidence}%</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', background: 'rgba(7, 24, 16, 0.7)', borderRadius: 14, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Recommandations</div>
            {recs.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>Aucune recommandation disponible.</div>
            ) : (
              <div>
                {recs.slice(0, 3).map((r, idx) => (
                  <div key={`${r.priority}-${r.action}`} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: idx === Math.min(recs.length, 3) - 1 ? 'none' : '1px solid rgba(148, 163, 184, 0.2)' }}>
                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: idx === 0 ? '#b91c1c' : idx === 1 ? '#d97706' : '#166534', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                      {r.priority || idx + 1}
                    </div>
                    <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.7 }}>{cleanBrokenText(r.action)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ border: '1px solid rgba(148, 163, 184, 0.25)', background: 'rgba(7, 24, 16, 0.7)', borderRadius: 14, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Eau et irrigation</div>
            <div style={{ fontSize: 13, lineHeight: 1.9, color: '#e2e8f0' }}>
              <div><strong>Consommation du mois:</strong> {waterUsed !== null ? `${waterUsed} L` : '--'} ({waterMethodLabel}).</div>
              <div><strong>Niveaux saisis:</strong> debut {waterStartView}, fin {waterEndView}, ajouts {waterAddedView}.</div>
              <div><strong>Variation vs mois precedent:</strong> {waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L` : 'non disponible'}.</div>
              <div><strong>Eau economisee:</strong> {resources.estimated_water_saved_liters ?? 0} L, soit {resources.irrigation_avoided_rain ?? 0} arrosages evites.</div>
              <div><strong>Alertes:</strong> eau {resources.irrigation_alerts ?? 0}, equilibre du sol {resources.ec_alerts ?? 0}.</div>
              <div><strong>Indice irrigation:</strong> {irrigationEfficiencyScore}/100 ({irrigationScoreSummary}).</div>
              <div>
                <strong>Fiabilite des donnees eau:</strong>{' '}
                <span style={{ color: waterReliabilityView.color, fontWeight: 700 }}>{waterReliabilityView.label}</span>.
              </div>
            </div>
            <div style={{ marginTop: 10, background: 'rgba(14, 116, 144, 0.15)', border: '1px solid rgba(56, 189, 248, 0.35)', borderRadius: 8, padding: '10px 12px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc', marginBottom: 3 }}>Conseil principal</div>
              <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.7 }}>
                {irrigationNextAction || 'Aucun conseil specifique pour cette periode.'}
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}


