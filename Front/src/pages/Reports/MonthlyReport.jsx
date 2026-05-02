import { useCallback, useEffect, useMemo, useState } from 'react';

import SmartFarmLogo from '../Smartfarmlogo';
import { API_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../utils/helpers';
import { getAuthHeaders } from '../../utils/authToken';
import { cleanBrokenText } from '../../utils/textClean';

const MONTH_NAMES_FR = {
  '01': 'Janvier',
  '02': 'Fevrier',
  '03': 'Mars',
  '04': 'Avril',
  '05': 'Mai',
  '06': 'Juin',
  '07': 'Juillet',
  '08': 'Aout',
  '09': 'Septembre',
  '10': 'Octobre',
  '11': 'Novembre',
  '12': 'Decembre',
};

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

function toMonthValue(v) {
  if (v && /^\d{4}-\d{2}$/.test(v)) return v;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function prevMonth(mv) {
  if (!/^\d{4}-\d{2}$/.test(mv || '')) return mv;
  const [y, m] = mv.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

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

function formatCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR').format(n);
}

function normalizeLabel(v) {
  return cleanBrokenText(String(v || ''))
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function clampPercent(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function zoneStatus(avgScore) {
  if (avgScore >= 70) return 'NORMAL';
  if (avgScore >= 40) return 'WARNING';
  return 'CRITICAL';
}

function statusBadge(status) {
  const key = String(status || 'NO_DATA').toUpperCase();
  return {
    color: STATUS_COLOR[key] || STATUS_COLOR.NO_DATA,
    background: STATUS_BG[key] || STATUS_BG.NO_DATA,
    border: `1px solid ${STATUS_COLOR[key] || STATUS_COLOR.NO_DATA}33`,
  };
}

function metricBox(label, value, sub, color) {
  return {
    label,
    value,
    sub,
    color,
  };
}

function scoreColor(score) {
  if (score >= 70) return '#15803d';
  if (score >= 40) return '#b45309';
  return '#b91c1c';
}

function buildZoneNotes(z) {
  const notes = [];
  if ((z.critical_alerts || 0) > 0) notes.push(`${z.critical_alerts} alertes critiques sur la periode.`);
  if ((z.alerts_total || 0) === 0) notes.push('Aucune alerte enregistree.');
  if ((z.avg_score || 0) >= 70) notes.push('Etat global stable, continuer la surveillance reguliere.');
  if ((z.avg_score || 0) < 40) notes.push('Priorite elevee: ajuster irrigation et plan de prevention.');
  if (notes.length === 0) notes.push('Zone a suivre via les capteurs et recommandations IA.');
  return notes.slice(0, 2);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function MonthlyReport({ zoneId, farmId, initialMonth }) {
  const { logout } = useAuth();
  const [month, setMonth] = useState(toMonthValue(initialMonth));
  const [report, setReport] = useState(null);
  const [reportRequested, setReportRequested] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [waterStart, setWaterStart] = useState('');
  const [waterEnd, setWaterEnd] = useState('');
  const [waterAdded, setWaterAdded] = useState('');
  const [prevWaterEntry, setPrevWaterEntry] = useState(null);
  const [waterSyncError, setWaterSyncError] = useState('');
  const [waterDirty, setWaterDirty] = useState(false);
  const [waterSaving, setWaterSaving] = useState(false);
  const [waterInfo, setWaterInfo] = useState('');

  const prevMonthValue = prevMonth(month);
  const waterScopeQuery = useMemo(
    () => (farmId ? `farm_id=${farmId}` : `zone_id=${zoneId}`),
    [farmId, zoneId]
  );

  const generationDate = useMemo(
    () =>
      new Date().toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  useEffect(() => {
    if (!farmId && !zoneId) return;
    let cancelled = false;
    setWaterSyncError('');
    setWaterInfo('');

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
        setWaterAdded(currentPayload?.exists ? (currentPayload?.added ?? '') : '');
        setWaterDirty(false);
        setPrevWaterEntry(prevPayload?.exists ? prevPayload : null);
      } catch (e) {
        if (cancelled) return;
        setWaterStart('');
        setWaterEnd('');
        setWaterAdded('');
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

  const waterCalc = useMemo(() => {
    const hasStart = String(waterStart).trim() !== '';
    const hasEnd = String(waterEnd).trim() !== '';
    const hasAdded = String(waterAdded).trim() !== '';

    if (!hasStart && !hasEnd && !hasAdded) {
      return {
        used: null,
        reliability: 'NONE',
        methodLabel: 'Non calcule',
        issue: 'empty',
      };
    }

    const s = parseFloat(waterStart);
    const e = parseFloat(waterEnd);
    const a = hasAdded ? parseFloat(waterAdded) : 0;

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
        methodLabel: 'Valeurs invalides',
        issue: 'invalid_start_end',
      };
    }

    if (hasAdded && (!Number.isFinite(a) || a < 0)) {
      return {
        used: null,
        reliability: 'LOW',
        methodLabel: 'Ajouts invalides',
        issue: 'invalid_added',
      };
    }

    if (hasAdded) {
      const exact = +(s + a - e).toFixed(2);
      if (exact < 0) {
        return {
          used: null,
          reliability: 'LOW',
          methodLabel: 'Donnees contradictoires',
          issue: 'negative_result',
        };
      }
      return {
        used: exact,
        reliability: 'HIGH',
        methodLabel: 'Calcul direct: debut + ajouts - fin',
        issue: null,
      };
    }

    if (e <= s) {
      return {
        used: +(s - e).toFixed(2),
        reliability: 'MEDIUM',
        methodLabel: 'Estimation: ajouts non renseignes',
        issue: null,
      };
    }

    return {
      used: null,
      reliability: 'LOW',
      methodLabel: 'Ajouts manquants',
      issue: 'missing_added_with_refill',
    };
  }, [waterStart, waterEnd, waterAdded]);

  const waterUsed = waterCalc.used;

  const prevWaterUsed = useMemo(() => waterFromEntry(prevWaterEntry), [prevWaterEntry]);
  const waterDelta =
    waterUsed !== null && prevWaterUsed !== null ? +(waterUsed - prevWaterUsed).toFixed(2) : null;
  const waterReliability = waterCalc.reliability;
  const waterMethodLabel = waterCalc.methodLabel;
  const waterCanExport = waterReliability === 'HIGH' || waterReliability === 'MEDIUM';
  const waterInvalid = waterReliability === 'LOW';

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
      return;
    }

    setLoading(true);
    setError('');
    try {
      const endpoint = farmId
        ? `${API_URL}/api/reports/monthly/farm/${farmId}?month=${encodeURIComponent(month)}`
        : `${API_URL}/api/reports/monthly/${zoneId}?month=${encodeURIComponent(month)}`;

      const res = await fetch(endpoint, { headers: getAuthHeaders() });

      if (res.status === 401) {
        logout();
        throw new Error('Session expiree. Reconnecte-toi.');
      }

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.detail || 'Erreur serveur');
      }

      setReport(await res.json());
    } catch (e) {
      setError(e.message || 'Erreur');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [zoneId, farmId, month, logout]);

  useEffect(() => {
    // On change de mois/scope: on masque le rapport precedent.
    // Le nouveau rapport sera charge uniquement apres clic sur "Generer rapport".
    setReport(null);
    setReportRequested(false);
    setError('');
  }, [month, zoneId, farmId]);

  const handleGenerateReport = useCallback(async () => {
    setReportRequested(true);
    await fetchReport();
  }, [fetchReport]);

  const health = report?.health_summary || {};
  const alerts = report?.alerts_summary || {};
  const resources = report?.resources || {};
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
  const paramBreak = alerts.by_parameter || {};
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

  const [year, mNum] = month.split('-');
  const monthLabel = `${MONTH_NAMES_FR[mNum] || mNum} ${year}`;
  const canExport = Boolean(report) && waterCanExport && !waterDirty;

  const hasRealData =
    Number(health.avg_score || 0) > 0 ||
    Number(alerts.total || 0) > 0 ||
    Number(health.days_normal || 0) > 0 ||
    Number(health.days_warning || 0) > 0 ||
    Number(health.days_critical || 0) > 0;

  const visibleZones = hasRealData ? zones : [];

  const globalStatus = hasRealData ? (health.global_status || 'NO_DATA') : 'NO_DATA';
  const statusLabel = globalStatus === 'NO_DATA' ? 'AUCUNE DONNEE' : globalStatus;
  const uniqueIncidents = Number(alerts.unique_incidents || 0);
  const topAlerts = Object.entries(paramBreak)
    .map(([name, count]) => ({ name, count: Number(count || 0) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const maxAlertCount = topAlerts.length > 0 ? topAlerts[0].count : 1;

  const summaryText = hasRealData
    ? `Sur ${monthLabel}, le statut global est ${statusLabel} avec un score moyen de ${health.avg_score ?? 0}/100. ${formatCount(uniqueIncidents)} incidents uniques ont ete identifies, dont ${formatCount(alerts.critical ?? 0)} critiques.`
    : `Aucune donnee capteur exploitable sur ${monthLabel}. Verifie la collecte des mesures avant interpretation du rapport.`;

  const metricCards = [
    metricBox('Score sante moyen', hasRealData ? `${health.avg_score ?? 0}/100` : '--', `Statut: ${statusLabel}`, STATUS_COLOR[globalStatus] || '#475569'),
    metricBox('Incidents uniques', formatCount(uniqueIncidents), `Alertes brutes: ${formatCount(alerts.total ?? 0)}`, '#b45309'),
    metricBox('Jours critiques', hasRealData ? formatCount(health.days_critical ?? 0) : '--', `Normal: ${health.days_normal ?? 0} | Warning: ${health.days_warning ?? 0}`, '#b91c1c'),
    metricBox('Eau consommee', waterUsed !== null ? `${waterUsed} L` : '--', waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L vs mois prec.` : waterMethodLabel, '#0284c7'),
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
  const waterAddedView = String(waterAdded).trim() !== '' ? `${waterAdded} L` : '--';

  let waterWarningText = 'Renseigne debut et fin pour calculer la consommation.';
  if (waterCalc.issue === 'missing_added_with_refill') {
    waterWarningText = 'Niveau fin superieur au debut: ajoute la quantite d eau ajoutee.';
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

    if (waterCalc.issue && waterCalc.issue !== 'empty') {
      setWaterSyncError(waterWarningText);
      return;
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
            added: String(waterAdded).trim() === '' ? null : Number(waterAdded),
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
      }

      setWaterDirty(false);
      setWaterInfo('Compteur valide et enregistre pour ce mois.');
      if (reportRequested) {
        await fetchReport();
      }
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
    waterCalc.issue,
    waterWarningText,
    waterStart,
    waterEnd,
    waterAdded,
    logout,
    fetchReport,
    reportRequested,
  ]);

  const handleWaterStartChange = (e) => {
    setWaterStart(e.target.value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  const handleWaterEndChange = (e) => {
    setWaterEnd(e.target.value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  const handleWaterAddedChange = (e) => {
    setWaterAdded(e.target.value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  };

  const exportBlockReason = waterDirty
    ? 'Valide d abord les compteurs du mois avant export.'
    : waterWarningText;

  const watchPoints = [];
  if ((alerts.critical || 0) > 0) watchPoints.push(`${alerts.critical} alertes critiques a traiter en priorite.`);
  if (diseases.length > 0) watchPoints.push(`${diseases.length} type(s) de maladies detectees pendant la periode.`);
  if ((resources.ec_alerts || 0) > 0) watchPoints.push(`${resources.ec_alerts} alertes EC (fertilisation) a verifier.`);
  if (watchPoints.length === 0) watchPoints.push('Pas de signal critique majeur sur cette periode.');

  const positivePoints = [];
  if ((resources.irrigation_avoided_rain || 0) > 0) positivePoints.push(`${resources.irrigation_avoided_rain} arrosage(s) evites grace au suivi meteo.`);
  if ((resources.estimated_water_saved_liters || 0) > 0) positivePoints.push(`${resources.estimated_water_saved_liters} L d eau economises (approx.).`);
  if (zones.some((z) => Number(z.avg_score || 0) >= 70)) positivePoints.push('Au moins une zone est restee dans un etat stable.');
  if (positivePoints.length === 0) positivePoints.push('Continuer la surveillance reguliere de la ferme.');

  const exportHtmlReport = () => {
    if (!report) return;
    const farmLabel = report?.farm_name || report?.zone_name || (farmId ? `Ferme #${farmId}` : `Zone #${zoneId}`);
    const zonesHtml =
      visibleZones.length === 0
        ? '<div class="empty">Donnees de zones non disponibles pour cette periode.</div>'
        : visibleZones
            .map((z) => {
              const score = clampPercent(z.avg_score || 0);
              const zStatus = zoneStatus(Number(z.avg_score || 0));
              const notes = buildZoneNotes(z).map((n) => `<li>${escapeHtml(n)}</li>`).join('');
              return `<div class="zone">
                <div class="zone-top"><strong>${escapeHtml(z.zone_name)}</strong><span class="badge">${escapeHtml(zStatus)}</span></div>
                <div class="bar"><span style="width:${score}%;"></span></div>
                <div class="muted">Score: ${score}/100</div>
                <ul>${notes}</ul>
              </div>`;
            })
            .join('');
    const alertsHtml =
      topAlerts.length === 0
        ? '<div class="empty">Aucune alerte enregistree.</div>'
        : topAlerts
            .map((a) => {
              const p = maxAlertCount > 0 ? (a.count / maxAlertCount) * 100 : 0;
              return `<div class="row"><div class="name">${escapeHtml(normalizeLabel(a.name))}</div><div class="bar"><span style="width:${p}%;background:#d97706;"></span></div><div class="val">${escapeHtml(formatCount(a.count))}</div></div>`;
            })
            .join('');
    const positiveHtml = positivePoints.map((p) => `<li>${escapeHtml(p)}</li>`).join('');
    const watchHtml = watchPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join('');
    const recsHtml =
      recs.length === 0
        ? '<div class="empty">Aucune recommandation disponible.</div>'
        : recs
            .slice(0, 3)
            .map((r, i) => `<div class="rec"><span class="prio">${escapeHtml(r.priority || i + 1)}</span><div>${escapeHtml(r.action)}</div></div>`)
            .join('');

    const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Rapport AgroMind - ${escapeHtml(monthLabel)}</title>
  <style>
    :root { --bg:#f3f8f4; --card:#f8fcf9; --line:#d7e3dd; --text:#0f172a; --muted:#475569; --brand:#166534; }
    body{margin:0;font-family:Segoe UI,Arial,sans-serif;background:linear-gradient(180deg,#eaf5ed 0%,#f6fbf7 100%);color:var(--text);}
    .wrap{max-width:980px;margin:20px auto;padding:0 12px;}
    .card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:24px;}
    .head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:2px solid var(--brand);padding-bottom:12px;margin-bottom:14px}
    .muted{color:var(--muted);font-size:12px}
    .title{font-size:22px;font-weight:800;color:var(--brand)}
    .h{font-size:12px;text-transform:uppercase;letter-spacing:.08em;font-weight:800;color:var(--brand);border-bottom:1px solid #d5e8dd;padding-bottom:6px;margin:12px 0 8px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
    .kpi{border:1px solid #e2e8f0;border-radius:10px;padding:10px}
    .kpi b{font-size:30px}
    .row{display:flex;align-items:center;gap:8px;margin:7px 0}
    .name{width:180px;font-size:12px;color:#334155}
    .bar{flex:1;height:8px;border-radius:999px;background:#e5e7eb;overflow:hidden}
    .bar span{display:block;height:8px;border-radius:999px;background:#15803d}
    .val{width:48px;text-align:right;font-size:12px;font-weight:700}
    .zone{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:8px 0}
    .zone-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
    .badge{font-size:11px;border:1px solid #cbd5e1;border-radius:999px;padding:2px 8px;background:#f1f5f9}
    .muted{color:var(--muted);font-size:12px}
    .twocol{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    ul{margin:6px 0 0 18px;padding:0}
    li{font-size:12px;line-height:1.6;margin:2px 0}
    .rec{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid #eef2f7}
    .prio{display:inline-grid;place-items:center;min-width:20px;height:20px;border-radius:999px;background:#166534;color:#fff;font-size:11px;font-weight:700}
    .empty{font-size:13px;color:#64748b}
    .water{border:1px solid #dbe6e0;border-radius:8px;padding:10px;background:#fbfdfc;font-size:12px;line-height:1.8}
  </style>
</head>
<body>
  <div class="wrap"><div class="card">
    <div class="head">
      <div><div class="title">AgroMind</div><div class="muted">Rapport mensuel professionnel</div></div>
      <div class="muted">Periode: ${escapeHtml(monthLabel)}<br/>Ferme/Zone: ${escapeHtml(farmLabel)}<br/>Genere le: ${escapeHtml(generationDate)}</div>
    </div>
    <div class="h">Resume</div><div>${escapeHtml(summaryText)}</div>
    <div class="h">Indicateurs</div>
    <div class="grid">${metricCards.map((c) => `<div class="kpi"><div class="muted">${escapeHtml(c.label)}</div><b>${escapeHtml(c.value)}</b><div class="muted">${escapeHtml(c.sub)}</div></div>`).join('')}</div>
    <div class="h">Etat de chaque zone</div>${zonesHtml}
    <div class="h">Alertes principales</div>${alertsHtml}
    <div class="h">Points cles du mois</div>
    <div class="twocol">
      <div><strong style="font-size:12px;color:#166534">Ce qui s'est bien passe</strong><ul>${positiveHtml}</ul></div>
      <div><strong style="font-size:12px;color:#b91c1c">A surveiller</strong><ul>${watchHtml}</ul></div>
    </div>
    <div class="h">Recommandations prioritaires</div>${recsHtml}
    <div class="h">Eau et irrigation</div>
    <div class="water">
      <div><strong>Consommation:</strong> ${escapeHtml(waterUsed !== null ? `${waterUsed} L` : '--')} (${escapeHtml(waterMethodLabel)}).</div>
      <div><strong>Niveaux:</strong> debut ${escapeHtml(waterStartView)}, fin ${escapeHtml(waterEndView)}, ajouts ${escapeHtml(waterAddedView)}.</div>
      <div><strong>Variation:</strong> ${escapeHtml(waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L` : 'non disponible')}.</div>
      <div><strong>Eau economisee:</strong> ${escapeHtml(resources.estimated_water_saved_liters ?? 0)} L.</div>
      <div><strong>Indice irrigation:</strong> ${escapeHtml(irrigationEfficiencyScore)}/100.</div>
      <div><strong>Action conseillee:</strong> ${escapeHtml(irrigationNextAction || 'Aucune recommandation specifique.')}</div>
    </div>
  </div></div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agromind-report-${month}-${farmId || zoneId || 'scope'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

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

          <button
            onClick={handleGenerateReport}
            disabled={loading}
            style={{
              border: 'none',
              borderRadius: 8,
              padding: '10px 18px',
              background: '#166534',
              color: '#fff',
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
              fontSize: 14,
            }}
          >
            {loading ? 'Chargement...' : 'Generer rapport'}
          </button>

          <div>
            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4, fontWeight: 700 }}>Niveau debut (L)</div>
            <input
              type="number"
              placeholder="ex: 1200"
              value={waterStart}
              onChange={handleWaterStartChange}
              style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 10px', fontSize: 13, width: 140, background: '#fff' }}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: waterInvalid ? '#b45309' : '#6b7280', marginBottom: 4, fontWeight: 700 }}>Niveau fin (L)</div>
            <input
              type="number"
              placeholder="ex: 980"
              value={waterEnd}
              onChange={handleWaterEndChange}
              style={{ border: `1px solid ${waterInvalid ? '#b45309' : '#d1d5db'}`, borderRadius: 8, padding: '8px 10px', fontSize: 13, width: 140, background: '#fff' }}
            />
          </div>

          <div>
            <div style={{ fontSize: 11, color: waterCalc.issue === 'invalid_added' ? '#b45309' : '#6b7280', marginBottom: 4, fontWeight: 700 }}>+ Ajouts eau (L)</div>
            <input
              type="number"
              placeholder="ex: 250"
              value={waterAdded}
              onChange={handleWaterAddedChange}
              style={{ border: `1px solid ${waterCalc.issue === 'invalid_added' ? '#b45309' : '#d1d5db'}`, borderRadius: 8, padding: '8px 10px', fontSize: 13, width: 140, background: '#fff' }}
            />
          </div>

          <button
            onClick={saveWaterInputs}
            disabled={waterSaving || (!waterDirty && !waterSyncError)}
            style={{
              border: 'none',
              borderRadius: 8,
              padding: '10px 16px',
              background: '#0f4b2b',
              color: '#fff',
              fontWeight: 700,
              cursor: waterSaving || (!waterDirty && !waterSyncError) ? 'not-allowed' : 'pointer',
              opacity: waterSaving || (!waterDirty && !waterSyncError) ? 0.6 : 1,
              fontSize: 13,
            }}
          >
            {waterSaving ? 'Validation...' : 'Valider compteur'}
          </button>
        </div>

        <button
          onClick={exportHtmlReport}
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
          Exporter 
        </button>
      </div>

      <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 12px', fontSize: 12, color: '#cbd5e1' }}>
        Etapes: 1) Renseigner les compteurs du mois, 2) Valider compteur, 3) Exporte.
      </div>

      {!canExport && report ? (
        <div className="no-print" style={{ maxWidth: 980, margin: '0 auto 16px', padding: '10px 14px', background: '#fefce8', border: '1px solid #fcd34d', borderRadius: 8, fontSize: 13, color: '#78350f' }}>
          {exportBlockReason}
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

      {!report ? (
        <div style={{ maxWidth: 980, margin: '0 auto' }}>
          <div style={{ background: '#f8fcf9', border: '1px solid #d7e3dd', borderRadius: 14, padding: '22px 24px' }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#166534', marginBottom: 8 }}>Rapport non genere</div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              Choisis le mois puis clique sur "Generer rapport" pour afficher les donnees.
            </div>
          </div>
        </div>
      ) : (
        <div id="agromind-print-root" style={{ maxWidth: 980, margin: '0 auto' }}>
          <div
            className="report-page"
            style={{
              background: '#f8fcf9',
              border: '1px solid #d7e3dd',
              borderRadius: 14,
              padding: '26px 28px',
              boxShadow: '0 8px 30px rgba(15,23,42,0.06)',
            }}
          >
            <div style={{ borderBottom: '2px solid #15803d', paddingBottom: 16, marginBottom: 20, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 42, height: 42, borderRadius: '50%', background: '#15803d', display: 'grid', placeItems: 'center' }}>
                  <SmartFarmLogo size={24} color="#86efac" />
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#166534' }}>AgroMind</div>
                  <div style={{ fontSize: 13, color: '#64748b' }}>Plateforme Smart Farming</div>
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 12, lineHeight: 1.8, color: '#475569' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Rapport mensuel - {monthLabel}</div>
                <div>Genere le {generationDate}</div>
                <div>Ref. RPT-{month.replace('-', '')}-{farmId || zoneId || '00'}</div>
              </div>
            </div>

            <div style={{ background: '#f4fbf7', borderLeft: '3px solid #15803d', padding: '10px 12px', marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Ferme / Zone</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{report?.farm_name || report?.zone_name || (farmId ? `Ferme #${farmId}` : `Zone #${zoneId}`)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Periode</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{monthLabel}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Zones surveillees</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{report?.report_scope === 'farm' ? `${report?.zones_count ?? 0} zone(s)` : '1 zone'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#64748b' }}>Statut global</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: STATUS_COLOR[globalStatus] || '#475569' }}>{statusLabel}</div>
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                1. Resume de la periode
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.8, color: '#1f2937' }}>{summaryText}</div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 18 }}>
              {metricCards.map((card) => (
                <div key={card.label} style={{ border: '1px solid #e2e8f0', borderTop: `3px solid ${card.color}`, borderRadius: 10, padding: '12px 14px' }}>
                  <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700, marginBottom: 6 }}>{card.label}</div>
                  <div style={{ fontSize: 34, lineHeight: 1, fontWeight: 800, color: '#0f172a' }}>{card.value}</div>
                  <div style={{ marginTop: 8, fontSize: 12, color: '#475569' }}>{card.sub}</div>
                </div>
              ))}
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                2. Etat de chaque zone
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {visibleZones.length === 0 ? (
                  <div style={{ fontSize: 13, color: '#64748b' }}>
                    Donnees de zones non disponibles pour cette periode.
                  </div>
                ) : visibleZones.map((z) => {
                  const zStatus = zoneStatus(Number(z.avg_score || 0));
                  const badge = statusBadge(zStatus);
                  const score = clampPercent(z.avg_score || 0);
                  const notes = buildZoneNotes(z);
                  return (
                    <div key={`${z.zone_id}-${z.zone_name}`} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{z.zone_name}</div>
                        <span style={{ ...badge, borderRadius: 999, padding: '3px 10px', fontSize: 11, fontWeight: 800 }}>{zStatus}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, color: '#64748b', minWidth: 70 }}>Score sante</span>
                        <div style={{ flex: 1, height: 7, borderRadius: 999, background: '#e5e7eb' }}>
                          <div style={{ width: `${score}%`, height: 7, borderRadius: 999, background: scoreColor(score) }} />
                        </div>
                        <span style={{ minWidth: 58, textAlign: 'right', fontSize: 12, fontWeight: 700, color: '#1f2937' }}>
                          {score}/100
                        </span>
                      </div>
                      <div style={{ marginTop: 8, display: 'grid', gap: 2 }}>
                        {notes.map((n) => (
                          <div key={n} style={{ fontSize: 12, color: '#4b5563', lineHeight: 1.7 }}>- {n}</div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                3. Alertes principales
              </div>
              {topAlerts.length === 0 ? (
                <div style={{ fontSize: 13, color: '#64748b' }}>Aucune alerte enregistree.</div>
              ) : (
                <div style={{ display: 'grid', gap: 6 }}>
                  {topAlerts.map((a) => (
                    <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 150, fontSize: 11, color: '#334155' }}>{normalizeLabel(a.name)}</div>
                      <div style={{ flex: 1, height: 8, borderRadius: 999, background: '#e5e7eb' }}>
                        <div style={{ width: `${(a.count / maxAlertCount) * 100}%`, height: 8, borderRadius: 999, background: '#d97706' }} />
                      </div>
                      <div style={{ width: 44, textAlign: 'right', fontSize: 11, color: '#0f172a', fontWeight: 700 }}>
                        {formatCount(a.count)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                4. Points cles du mois
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#166534', marginBottom: 8 }}>
                    Ce qui s est bien passe
                  </div>
                  {positivePoints.map((p) => (
                    <div key={p} style={{ display: 'flex', gap: 7, marginBottom: 6 }}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', marginTop: 5, background: '#16a34a' }} />
                      <div style={{ fontSize: 12, lineHeight: 1.6, color: '#1f2937' }}>{p}</div>
                    </div>
                  ))}
                </div>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c', marginBottom: 8 }}>
                    A surveiller
                  </div>
                  {watchPoints.map((p) => (
                    <div key={p} style={{ display: 'flex', gap: 7, marginBottom: 6 }}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', marginTop: 5, background: '#e6a817' }} />
                      <div style={{ fontSize: 12, lineHeight: 1.6, color: '#1f2937' }}>{p}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                5. Recommandations prioritaires
              </div>
              {recs.length === 0 ? (
                <div style={{ fontSize: 13, color: '#64748b' }}>Aucune recommandation disponible.</div>
              ) : (
                <div>
                  {recs.slice(0, 3).map((r, idx) => (
                    <div key={`${r.priority}-${r.action}`} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: idx === Math.min(recs.length, 3) - 1 ? 'none' : '1px solid #eef2f7' }}>
                      <div style={{ width: 20, height: 20, borderRadius: '50%', background: idx === 0 ? '#b91c1c' : idx === 1 ? '#d97706' : '#166534', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        {r.priority || idx + 1}
                      </div>
                      <div style={{ fontSize: 12, color: '#1f2937', lineHeight: 1.7 }}>{cleanBrokenText(r.action)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.08em', borderBottom: '1px solid #d5e8dd', paddingBottom: 6, marginBottom: 10 }}>
                6. Eau et irrigation
              </div>
              <div style={{ border: '1px solid #dbe6e0', borderRadius: 8, padding: '12px 14px', background: '#fbfdfc' }}>
                <div style={{ fontSize: 13, lineHeight: 1.8, color: '#1f2937' }}>
                  <div><strong>Consommation du mois:</strong> {waterUsed !== null ? `${waterUsed} L` : '--'} ({waterMethodLabel}).</div>
                  <div><strong>Niveaux saisis:</strong> debut {waterStartView}, fin {waterEndView}, ajouts {waterAddedView}.</div>
                  <div><strong>Variation vs mois precedent:</strong> {waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L` : 'non disponible'}.</div>
                  <div><strong>Eau economisee:</strong> {resources.estimated_water_saved_liters ?? 0} L, soit {resources.irrigation_avoided_rain ?? 0} arrosages evites.</div>
                  <div><strong>Alertes:</strong> irrigation {resources.irrigation_alerts ?? 0}, fertilisation (EC) {resources.ec_alerts ?? 0}.</div>
                  <div><strong>Indice irrigation:</strong> {irrigationEfficiencyScore}/100 ({irrigationScoreSummary}).</div>
                  <div>
                    <strong>Fiabilite des donnees eau:</strong>{' '}
                    <span style={{ color: waterReliabilityView.color, fontWeight: 700 }}>{waterReliabilityView.label}</span>.
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 10, background: '#f8fafc', border: '1px solid #dbeafe', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#1e3a8a', marginBottom: 3 }}>Action conseillee</div>
                <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.7 }}>
                  {irrigationNextAction || 'Aucun conseil specifique pour cette periode.'}
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e5e7eb', marginTop: 22, paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>
                AgroMind - Rapport genere automatiquement a partir des donnees capteurs
              </div>
              <div style={{ fontSize: 10, color: '#15803d', fontWeight: 700 }}>AgroMind</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
