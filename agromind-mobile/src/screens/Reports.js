/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Reports.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { Calendar, TrendingUp, ChevronLeft, ChevronRight, AlertCircle, Download } from 'lucide-react-native';
import api from '../api/api';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const { width } = Dimensions.get('window');

const MONTH_NAMES_FR = [
  'Janvier', 'Fevrier', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Aout', 'Septembre', 'Octobre', 'Novembre', 'Decembre',
];

const STATUS_COLOR = {
  NORMAL: COLORS.green,
  WARNING: COLORS.warn,
  CRITICAL: COLORS.danger,
  NO_DATA: COLORS.textMuted,
};

const STATUS_LABEL_FR = {
  NORMAL: 'Stable',
  WARNING: 'Attention',
  CRITICAL: 'Critique',
  NO_DATA: 'Aucune donnee',
};

// JURY-FUNC: Orchestre la logique metier pour: to month value.
function toMonthValue(date) {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// JURY-FUNC: Transforme/formate les donnees pour: parse month value.
function parseMonthValue(mv) {
  const [y, m] = mv.split('-').map(Number);
  return { year: y, month: m };
}

// JURY-FUNC: Orchestre la logique metier pour: month index value.
function monthIndexValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return year * 12 + month;
}

// JURY-FUNC: Orchestre la logique metier pour: prev month value.
function prevMonthValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

// JURY-FUNC: Orchestre la logique metier pour: next month value.
function nextMonthValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

// JURY-FUNC: Orchestre la logique metier pour: water from entry.
function waterFromEntry(entry) {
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
}

// JURY-FUNC: Transforme/formate les donnees pour: format count.
function formatCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR').format(n);
}

// JURY-FUNC: Transforme/formate les donnees pour: finite number.
function finiteNumberOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// JURY-FUNC: Transforme/formate les donnees pour: normalize label.
function normalizeLabel(v) {
  return String(v || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// JURY-FUNC: Orchestre la logique metier pour: stat row.
const StatRow = ({ label, value, unit, color }) => (
  <View className="flex-row justify-between items-center py-3 border-b border-smartText/5">
    <Text className="text-smartTextSub text-xs font-bold">{label}</Text>
    <View className="flex-row items-baseline">
      <Text className="text-smartText font-black text-base mr-1" style={color ? { color } : undefined}>{value}</Text>
      {unit ? <Text className="text-smartTextMuted text-[10px] font-bold">{unit}</Text> : null}
    </View>
  </View>
);

// JURY-FUNC: Orchestre la logique metier pour: stat card.
const StatCard = ({ label, value, sub, color }) => (
  <Card className="flex-1 p-4">
    <Text className="text-smartTextMuted text-[9px] font-black uppercase tracking-wider mb-2">{label}</Text>
    <Text className="text-smartText text-xl font-black" style={color ? { color } : undefined}>{value}</Text>
    {sub ? <Text className="text-smartTextSub text-[10px] mt-1">{sub}</Text> : null}
  </Card>
);

// JURY-FUNC: Orchestre la logique metier pour: water input.
const WaterInput = ({ label, value, onChangeText, warn, editable = true }) => (
  <View className="flex-1">
    <Text className={`text-[10px] font-black uppercase tracking-wider mb-2 ${warn ? 'text-smartWarn' : 'text-smartTextSub'}`}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      keyboardType="numeric"
      placeholder="0"
      placeholderTextColor="#5A8070"
      className="bg-smartCard border rounded-2xl px-3 py-3 text-smartText text-sm"
      style={{ borderColor: warn ? COLORS.warn : COLORS.cardBorder, opacity: editable ? 1 : 0.6 }}
    />
  </View>
);

// JURY-FUNC: Orchestre la logique metier pour: reports.
export default function Reports() {
  const { user } = useAuth();
  const { history } = useLiveData();

  const [month, setMonth] = useState(toMonthValue(new Date()));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [farmId, setFarmId] = useState(null);
  const [farmName, setFarmName] = useState('');
  const [activeMetric, setActiveMetric] = useState('temperature');

  const [waterStart, setWaterStart] = useState('');
  const [waterEnd, setWaterEnd] = useState('');
  const [waterAdditions, setWaterAdditions] = useState(['']);
  const [prevWaterEntry, setPrevWaterEntry] = useState(null);
  const [waterEntryExists, setWaterEntryExists] = useState(false);
  const [waterSyncError, setWaterSyncError] = useState('');
  const [waterDirty, setWaterDirty] = useState(false);
  const [waterSaving, setWaterSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [waterInfo, setWaterInfo] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let mounted = true;
    // JURY-FUNC: Recupere les donnees pour: load farm.
    const loadFarm = async () => {
      try {
        if (user?.farmId) {
          if (mountedRef.current) {
            setFarmId(user.farmId);
            setFarmName(user.farmName || '');
          }
          return;
        }
        const res = await api.get(`/api/farms/user/${user.id}`);
        if (!mounted) return;
        const firstFarm = (Array.isArray(res.data) ? res.data : [])[0];
        if (firstFarm) {
          if (mountedRef.current) {
            setFarmId(firstFarm.id);
            setFarmName(firstFarm.farm_name || firstFarm.farmName || '');
          }
        }
      } catch (err) {
        console.warn('Farm loading:', err.message);
      }
    };
    loadFarm();
    return () => { mounted = false; };
  }, [user?.id, user?.farmId, user?.farmName]);

  const prevMonth = useMemo(() => prevMonthValue(month), [month]);

  useEffect(() => {
    if (!farmId) return;
    let cancelled = false;
    if (mountedRef.current) {
      setWaterSyncError('');
      setWaterInfo('');
    }

    // JURY-FUNC: Recupere les donnees pour: load water entries.
    const loadWaterEntries = async () => {
      try {
        const [curRes, prevRes] = await Promise.all([
          api.get('/api/reports/monthly-water', { params: { month, farm_id: farmId } }),
          api.get('/api/reports/monthly-water', { params: { month: prevMonth, farm_id: farmId } }),
        ]);
        if (cancelled) return;

        const cur = curRes.data || {};
        const prev = prevRes.data || {};
        if (mountedRef.current) {
          setWaterStart(cur?.exists ? String(cur?.start ?? '') : '');
          setWaterEnd(cur?.exists ? String(cur?.end ?? '') : '');
          setWaterAdditions(cur?.exists && String(cur?.added ?? '').trim() !== '' ? [String(cur?.added ?? '')] : ['']);
          setWaterEntryExists(Boolean(cur?.exists));
          setPrevWaterEntry(prev?.exists ? prev : null);
          setWaterDirty(false);
        }
      } catch (e) {
        if (cancelled) return;
        if (mountedRef.current) {
          setWaterStart('');
          setWaterEnd('');
          setWaterAdditions(['']);
          setWaterEntryExists(false);
          setPrevWaterEntry(null);
          setWaterDirty(false);
          setWaterSyncError(e?.response?.data?.detail || e.message || 'Erreur sync eau.');
        }
      }
    };

    loadWaterEntries();
    return () => {
      cancelled = true;
    };
  }, [farmId, month, prevMonth]);

  const { year, month: monthNum } = parseMonthValue(month);
  const monthLabel = `${MONTH_NAMES_FR[monthNum - 1]} ${year}`;
  const todayStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const fetchReport = useCallback(async () => {
    if (!farmId) {
      if (mountedRef.current) setError('Aucune ferme trouvee.');
      return;
    }
    if (mountedRef.current) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await api.get(`/api/reports/monthly/farm/${farmId}`, { params: { month, include_text: true } });
      if (mountedRef.current) setReport(res.data);
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || 'Erreur serveur';
      if (mountedRef.current) {
        setError(detail);
        setReport(null);
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [farmId, month]);

  const confirmDeleteMonthlyWater = useCallback(() => (
    new Promise((resolve) => {
      Alert.alert(
        'Supprimer les compteurs',
        'Les champs sont vides. Supprimer les valeurs eau de ce mois ?',
        [
          { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Supprimer', style: 'destructive', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) }
      );
    })
  ), []);

  useEffect(() => {
    if (!farmId) return;
    fetchReport();
  }, [farmId, month, fetchReport]);

  const health = report?.health_summary || {};
  const alerts = report?.alerts_summary || {};
  const resources = report?.resources || {};
  const diseaseScanSummary = report?.disease_scan_summary || {};
  const diseases = Array.isArray(report?.diseases_detected) ? report.diseases_detected : [];
  const recs = Array.isArray(report?.top_recommendations) ? report.top_recommendations : [];
  const zones = Array.isArray(report?.zone_summaries) ? report.zone_summaries : [];
  const sensorSummary = report?.sensor_summary || {};
  const prevComparison = report?.comparison_previous_month || {};
  const globalStatus = health.global_status || 'NO_DATA';
  const globalStatusLabel = STATUS_LABEL_FR[globalStatus] || 'Aucune donnee';
  const statusColor = STATUS_COLOR[globalStatus] || COLORS.textMuted;
  const paramBreak = alerts.by_parameter || {};

  const hasRealData =
    Number(health.avg_score || 0) > 0 ||
    Number(alerts.total || 0) > 0 ||
    Number(health.days_normal || 0) > 0 ||
    Number(health.days_warning || 0) > 0 ||
    Number(health.days_critical || 0) > 0;

  const currentMonth = toMonthValue(new Date());
  const selectedMonthIndex = monthIndexValue(month);
  const currentMonthIndex = monthIndexValue(currentMonth);
  const isPastMonth = selectedMonthIndex < currentMonthIndex;
  const isCurrentMonth = selectedMonthIndex === currentMonthIndex;
  const isFutureMonth = selectedMonthIndex > currentMonthIndex;
  const canGoNextMonth = selectedMonthIndex < currentMonthIndex;
  const reportLocked = isPastMonth && waterEntryExists;
  const waterFormEditable = !reportLocked && !isFutureMonth;

  const additionsMeta = useMemo(() => {
    const raw = Array.isArray(waterAdditions) ? waterAdditions : [];
    const cleaned = raw.map((v) => String(v ?? '').trim());
    const filled = cleaned.filter((v) => v !== '');
    const parsed = filled.map((v) => Number(v));
    const invalid = parsed.some((n) => !Number.isFinite(n) || n < 0);
    const total = invalid ? null : parsed.reduce((sum, n) => sum + n, 0);
    return { hasAny: filled.length > 0, count: filled.length, invalid, total };
  }, [waterAdditions]);
  const waterAddedTotal = additionsMeta.total;

  const waterCalc = useMemo(() => {
    const hasStart = String(waterStart).trim() !== '';
    const hasEnd = String(waterEnd).trim() !== '';
    const hasAdded = additionsMeta.hasAny;

    if (!hasStart && !hasEnd && !hasAdded) {
      return { used: null, reliability: 'NONE', methodLabel: 'Non calcule', issue: 'empty' };
    }

    const s = parseFloat(waterStart);
    const e = parseFloat(waterEnd);
    const a = hasAdded ? waterAddedTotal : 0;

    if (!hasStart || !hasEnd) {
      return { used: null, reliability: 'LOW', methodLabel: 'Donnees incompletes', issue: 'missing_start_end' };
    }
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e < 0) {
      return { used: null, reliability: 'LOW', methodLabel: 'Valeurs invalides', issue: 'invalid_start_end' };
    }
    if (hasAdded && (additionsMeta.invalid || !Number.isFinite(a) || a < 0)) {
      return { used: null, reliability: 'LOW', methodLabel: 'Ajouts invalides', issue: 'invalid_added' };
    }

    if (hasAdded) {
      const exact = +(s + a - e).toFixed(2);
      if (exact < 0) {
        return { used: null, reliability: 'LOW', methodLabel: 'Donnees contradictoires', issue: 'negative_result' };
      }
      return { used: exact, reliability: 'HIGH', methodLabel: "Calcul precis d'apres releves", issue: null };
    }

    if (e <= s) {
      return { used: +(s - e).toFixed(2), reliability: 'MEDIUM', methodLabel: 'Estimation calculee', issue: null };
    }

    return { used: null, reliability: 'LOW', methodLabel: 'Ajustement requis', issue: 'missing_added_with_refill' };
  }, [waterStart, waterEnd, additionsMeta, waterAddedTotal]);

  const waterUsed = waterCalc.used;
  const prevWaterUsed = useMemo(() => waterFromEntry(prevWaterEntry), [prevWaterEntry]);
  const waterDelta = waterUsed !== null && prevWaterUsed !== null ? +(waterUsed - prevWaterUsed).toFixed(2) : null;
  const waterInvalid = waterCalc.reliability === 'LOW';
  const waterReliabilityMeta = {
    HIGH: { label: 'Elevee', color: COLORS.green },
    MEDIUM: { label: 'Moyenne', color: COLORS.warn },
    LOW: { label: 'Faible', color: COLORS.danger },
    NONE: { label: '--', color: COLORS.textMuted },
  };
  const waterReliabilityView = waterReliabilityMeta[waterCalc.reliability] || waterReliabilityMeta.NONE;
  const waterCanExport = waterCalc.reliability === 'HIGH' || waterCalc.reliability === 'MEDIUM';

  const canExportFinal =
    Boolean(report) &&
    isPastMonth &&
    waterCanExport &&
    !waterDirty &&
    !loading &&
    !waterSaving &&
    !exporting;

  const reportPeriodMessage = reportLocked
    ? 'Rapport deja depose: les compteurs sont verrouilles. Consultation et export uniquement.'
    : isCurrentMonth
      ? 'Mois en cours: tu peux saisir les compteurs, mais le rapport final sera exportable apres la fin du mois.'
      : isFutureMonth
        ? 'Mois futur: la saisie et l export ne sont pas disponibles.'
        : 'Mois termine: complete les compteurs, valide, puis exporte le rapport final.';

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

  const exportBlockReason = waterDirty
    ? 'Valide d abord les compteurs du mois avant export.'
    : !isPastMonth
      ? 'Le rapport final ne peut etre exporte qu apres la fin du mois.'
      : !waterCanExport
        ? waterWarningText
        : !report
          ? 'Rapport indisponible pour ce mois.'
          : '';

  const saveWaterInputs = useCallback(async () => {
    if (!farmId) return;
    if (mountedRef.current) {
      setWaterSyncError('');
      setWaterInfo('');
    }

    if (reportLocked) {
      if (mountedRef.current) setWaterInfo('Rapport deja depose: les compteurs sont verrouilles.');
      return;
    }

    if (isFutureMonth) {
      if (mountedRef.current) setWaterSyncError('Impossible de saisir les compteurs pour un mois futur.');
      return;
    }

    if (waterCalc.issue && waterCalc.issue !== 'empty') {
      if (mountedRef.current) setWaterSyncError(waterWarningText);
      return;
    }

    if (waterCalc.issue === 'empty') {
      const confirmed = await confirmDeleteMonthlyWater();
      if (!confirmed) return;
    }

    if (mountedRef.current) setWaterSaving(true);
    try {
      if (waterCalc.issue === 'empty') {
        await api.delete('/api/reports/monthly-water', { params: { month, farm_id: farmId } });
        if (mountedRef.current) setWaterEntryExists(false);
      } else {
        await api.put(
          '/api/reports/monthly-water',
          {
            start: String(waterStart).trim() === '' ? null : Number(waterStart),
            end: String(waterEnd).trim() === '' ? null : Number(waterEnd),
            added: additionsMeta.hasAny && waterAddedTotal !== null ? Number(waterAddedTotal.toFixed(2)) : null,
          },
          { params: { month, farm_id: farmId } }
        );
        if (mountedRef.current) setWaterEntryExists(true);
      }

      if (mountedRef.current) {
        setWaterDirty(false);
        setWaterInfo(isPastMonth ? 'Compteur valide. Rapport final pret pour export.' : 'Compteur enregistre pour le mois en cours.');
      }
      await fetchReport();
    } catch (e) {
      if (mountedRef.current) {
        setWaterSyncError(e?.response?.data?.detail || e.message || 'Erreur sync eau.');
      }
    } finally {
      if (mountedRef.current) setWaterSaving(false);
    }
  }, [farmId, month, reportLocked, isFutureMonth, isPastMonth, waterCalc.issue, waterWarningText, waterStart, waterEnd, additionsMeta, waterAddedTotal, fetchReport, confirmDeleteMonthlyWater]);

  const handleWaterStartChange = useCallback((value) => {
    if (!waterFormEditable) return;
    setWaterStart(value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, [waterFormEditable]);

  const handleWaterEndChange = useCallback((value) => {
    if (!waterFormEditable) return;
    setWaterEnd(value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, [waterFormEditable]);

  const handleWaterAddedChange = useCallback((index, value) => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => prev.map((entry, i) => (i === index ? value : entry)));
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, [waterFormEditable]);

  const handleAddWaterAddition = useCallback(() => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => [...prev, '']);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, [waterFormEditable]);

  const handleRemoveWaterAddition = useCallback((index) => {
    if (!waterFormEditable) return;
    setWaterAdditions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, [waterFormEditable]);

  const summaryText = hasRealData
    ? `Sur ${monthLabel}, statut ${globalStatusLabel}. Score moyen ${health.avg_score ?? 0}/100. ${formatCount(alerts.unique_incidents ?? 0)} incidents uniques, dont ${formatCount(alerts.critical ?? 0)} critiques.`
    : `Aucune donnee capteur exploitable sur ${monthLabel}.`;

  const topAlerts = useMemo(() => {
    return Object.entries(paramBreak)
      .map(([name, count]) => ({ name, count: Number(count || 0) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [paramBreak]);
  const maxAlertCount = topAlerts.length > 0 ? topAlerts[0].count : 1;

  const watchPoints = useMemo(() => {
    const list = [];
    if ((alerts.critical || 0) > 0) list.push(`${alerts.critical} alertes critiques a traiter.`);
    if (diseases.length > 0) list.push(`${diseases.length} type(s) de maladies detectees.`);
    if ((resources.ec_alerts || 0) > 0) list.push(`${resources.ec_alerts} alertes EC a verifier.`);
    return list;
  }, [alerts.critical, diseases.length, resources.ec_alerts]);

  const positivePoints = useMemo(() => {
    const list = [];
    if ((resources.irrigation_avoided_rain || 0) > 0) list.push(`${resources.irrigation_avoided_rain} arrosage(s) evites via meteo.`);
    if ((resources.estimated_water_saved_liters || 0) > 0) list.push(`${resources.estimated_water_saved_liters} L d eau economises.`);
    if (zones.some((z) => Number(z.avg_score || 0) >= 70)) list.push('Au moins une zone est restee stable.');
    return list;
  }, [resources.irrigation_avoided_rain, resources.estimated_water_saved_liters, zones]);

  const metrics = [
    { id: 'temperature', label: 'Temperature', color: COLORS.warn, unit: 'C' },
    { id: 'humiditeSol', label: 'Humidite Sol', color: COLORS.green, unit: '%' },
    { id: 'luminosite', label: 'Luminosite', color: COLORS.gold, unit: 'lux' },
    { id: 'ppm', label: 'Qualite Air', color: '#6EE7B7', unit: 'ppm' },
  ];
  const currentMetric = metrics.find((m) => m.id === activeMetric) || metrics[0];
  const metricHistory = useMemo(
    () =>
      history.filter((h) => {
        const value = Number(h?.[activeMetric]);
        return Number.isFinite(value);
      }),
    [history, activeMetric]
  );
  const chartLabelStep = Math.max(1, Math.ceil(metricHistory.length / 6));
  const chartData = metricHistory.map((h, i) => ({
    value: Number(h[activeMetric]),
    label: i % chartLabelStep === 0 ? h.time : '',
  }));
  const hasLiveChartData = chartData.length > 0;

  const computedStats = useMemo(() => {
    if (history.length === 0) return null;
    // JURY-FUNC: Orchestre la logique metier pour: avg.
    const avg = (key) => {
      const vals = history.map((h) => h[key]).filter((v) => v != null && !Number.isNaN(Number(v)));
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    // JURY-FUNC: Orchestre la logique metier pour: max.
    const max = (key) => {
      const vals = history.map((h) => h[key]).filter((v) => v != null && !Number.isNaN(Number(v)));
      return vals.length > 0 ? Math.max(...vals) : null;
    };
    return {
      avgTemp: avg('temperature'),
      avgHumSol: avg('humiditeSol'),
      maxLum: max('luminosite'),
      avgPpm: avg('ppm'),
    };
  }, [history]);

  const irrigationEfficiencyScore = finiteNumberOrNull(report?.irrigation_efficiency_score);
  const irrigationNextActionRaw = String(report?.irrigation_next_action || '').trim();
  const irrigationNextAction = irrigationNextActionRaw || null;
  const waterSavedLiters = finiteNumberOrNull(resources?.estimated_water_saved_liters);
  const irrigationAvoidedRain = finiteNumberOrNull(resources?.irrigation_avoided_rain);
  const irrigationAlertsCount = finiteNumberOrNull(resources?.irrigation_alerts);
  const ecAlertsCount = finiteNumberOrNull(resources?.ec_alerts);
  const hasResourceSectionData =
    waterSavedLiters !== null ||
    irrigationAvoidedRain !== null ||
    irrigationAlertsCount !== null ||
    ecAlertsCount !== null ||
    irrigationEfficiencyScore !== null ||
    Boolean(irrigationNextAction);
  const hasMonthlyKeyPoints = positivePoints.length > 0 || watchPoints.length > 0;
  const waterValidationStatus = reportLocked
    ? 'Rapport depose - verrouille'
    : waterDirty
      ? 'Compteur non valide'
      : waterEntryExists
        ? 'Compteur valide'
        : 'Compteur en attente';
  const waterValidationColor = reportLocked ? COLORS.green : waterDirty ? COLORS.warn : waterEntryExists ? COLORS.green : COLORS.textMuted;

  // JURY-FUNC: Orchestre la logique metier pour: escape html.
  const escapeHtml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  
  // JURY-FUNC: Orchestre la logique metier pour: handle export with auto generate.
  const handleExportWithAutoGenerate = async () => {
    if (!canExportFinal) {
      if (exportBlockReason) setError(exportBlockReason);
      return;
    }

    setExporting(true);

    try {
      const farmLabel = farmName || (farmId ? `Ferme #${farmId}` : `Ferme`);
      const exportConsistency = report?.export_consistency || {};
      const exportSummary = exportConsistency?.summary || {};
      const exportKpis = exportConsistency?.kpis || {};
      const exportResources = exportConsistency?.resources || {};
      const exportKeyPoints = exportConsistency?.key_points || {};
      const exportSummaryText = exportSummary?.text || summaryText;
      const exportHasRealData = typeof exportSummary?.has_real_data === 'boolean' ? exportSummary.has_real_data : hasRealData;
      const exportZones = Array.isArray(exportConsistency?.zones) ? exportConsistency.zones : zones;
      const exportTopAlerts = Array.isArray(exportConsistency?.top_alerts) ? exportConsistency.top_alerts : topAlerts;
      const exportDiseases = Array.isArray(exportConsistency?.diseases) ? exportConsistency.diseases : diseases;
      const exportRecs = Array.isArray(exportConsistency?.recommendations) ? exportConsistency.recommendations : recs;
      const exportPositivePoints = Array.isArray(exportKeyPoints?.positive) ? exportKeyPoints.positive : positivePoints;
      const exportWatchPoints = Array.isArray(exportKeyPoints?.watch) ? exportKeyPoints.watch : watchPoints;
      const exportHasMonthlyKeyPoints = typeof exportKeyPoints?.enabled === 'boolean'
        ? exportKeyPoints.enabled
        : hasMonthlyKeyPoints;
      const exportHasResourceSectionData = typeof exportResources?.enabled === 'boolean'
        ? exportResources.enabled
        : hasResourceSectionData;
      const exportWaterSavedLiters = finiteNumberOrNull(exportResources?.water_saved_liters ?? waterSavedLiters);
      const exportIrrigationAvoidedRain = finiteNumberOrNull(exportResources?.irrigation_avoided_rain ?? irrigationAvoidedRain);
      const exportIrrigationAlertsCount = finiteNumberOrNull(exportResources?.irrigation_alerts ?? irrigationAlertsCount);
      const exportEcAlertsCount = finiteNumberOrNull(exportResources?.ec_alerts ?? ecAlertsCount);
      const exportIrrigationEfficiencyScore = finiteNumberOrNull(exportResources?.irrigation_efficiency_score ?? irrigationEfficiencyScore);
      const exportIrrigationNextActionRaw = String(exportResources?.irrigation_next_action ?? irrigationNextAction ?? '').trim();
      const exportIrrigationNextAction = exportIrrigationNextActionRaw || null;
      const generationDate = new Date().toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
      const zonesHtml = exportZones.map((z) => {
        const score = Math.max(0, Math.min(100, Number(z.avg_score || 0)));
        const zoneScoreColor = score >= 70 ? '#15803d' : score >= 40 ? '#d97706' : '#dc2626';
        return `<div class="zone">
          <div class="zone-top">
            <strong>${escapeHtml(z.zone_name)}</strong>
            <span class="score" style="color:${zoneScoreColor}">${escapeHtml(String(z.avg_score ?? 0))}</span>
          </div>
          <div class="muted">${escapeHtml(String(z.alerts_total ?? 0))} alertes | ${escapeHtml(String(z.critical_alerts ?? 0))} critiques</div>
        </div>`;
      }).join('');
      const exportMaxAlertCount = exportTopAlerts.length > 0 ? exportTopAlerts[0].count : 1;
      const alertsHtml = exportTopAlerts.length === 0
        ? '<div class="empty">Aucune alerte enregistree.</div>'
        : exportTopAlerts.map((a) => {
            const p = exportMaxAlertCount > 0 ? (a.count / exportMaxAlertCount) * 100 : 0;
            return `<div class="row"><div class="name">${escapeHtml(normalizeLabel(a.name))}</div><div class="bar"><span style="width:${p}%;background:#d97706;"></span></div><div class="val">${escapeHtml(formatCount(a.count))}</div></div>`;
          }).join('');
      const diseasesHtml = exportDiseases.map((d) => (
        `<div class="disease">
          <div><strong>${escapeHtml(d.name)}</strong></div>
          <div class="muted">${escapeHtml(String(d.occurrences ?? 0))} occurrence(s) | Premier: ${escapeHtml(d.first_seen || '-')}</div>
        </div>`
      )).join('');
      const recommendationsHtml = exportRecs.map((r, idx) => (
        `<div class="rec"><span class="prio">${escapeHtml(String(r.priority ?? idx + 1))}</span><div>${escapeHtml(r.action)}</div></div>`
      )).join('');
      const positiveHtml = exportPositivePoints.length > 0
        ? exportPositivePoints.map((p) => `<li>${escapeHtml(p)}</li>`).join('')
        : '<li>Aucun point positif detecte sur la periode.</li>';
      const watchHtml = exportWatchPoints.length > 0
        ? exportWatchPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join('')
        : '<li>Aucun point critique detecte sur la periode.</li>';
      const additionsLabel = additionsMeta.hasAny && waterAddedTotal !== null ? String(Number(waterAddedTotal.toFixed(2))) : '-';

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
    .score{font-size:18px;font-weight:800}
    .twocol{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    ul{margin:6px 0 0 18px;padding:0}
    li{font-size:12px;line-height:1.6;margin:2px 0}
    .rec{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid #eef2f7}
    .prio{display:inline-grid;place-items:center;min-width:20px;height:20px;border-radius:999px;background:#166534;color:#fff;font-size:11px;font-weight:700}
    .empty{font-size:13px;color:#64748b}
    .water{border:1px solid #dbe6e0;border-radius:8px;padding:10px;background:#fbfdfc;font-size:12px;line-height:1.8}
    .disease{border:1px solid #fecaca;background:#fef2f2;border-radius:10px;padding:10px;margin:8px 0}
  </style>
</head>
<body>
  <div class="wrap"><div class="card">
    <div class="head">
      <div><div class="title">AgroMind</div><div class="muted">Rapport Mensuel Professionnel</div></div>
      <div class="muted">Periode: ${escapeHtml(monthLabel)}<br/>Ferme: ${escapeHtml(farmLabel)}<br/>Genere le: ${escapeHtml(generationDate)}</div>
    </div>
    <div class="h">Synthese mensuelle</div><div>${escapeHtml(exportSummaryText)}</div>
    <div class="h">Indicateurs cles</div>
    <div class="grid">
      <div class="kpi"><div class="muted">Etat general</div><b>${exportHasRealData ? `${exportKpis?.avg_score ?? health.avg_score ?? 0}/100` : '--'}</b></div>
      <div class="kpi"><div class="muted">Incidents uniques</div><b>${formatCount(exportKpis?.unique_incidents ?? alerts.unique_incidents ?? 0)}</b><div class="muted">${formatCount(exportKpis?.alerts_total ?? alerts.total ?? 0)} alertes</div></div>
      <div class="kpi"><div class="muted">Jours critiques</div><b>${exportHasRealData ? `${exportKpis?.days_critical ?? health.days_critical ?? 0}` : '--'}</b></div>
      <div class="kpi"><div class="muted">Eau consommee</div><b>${waterUsed !== null ? `${waterUsed} L` : '--'}</b><div class="muted">${waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L vs mois prec.` : (waterCalc ? waterCalc.methodLabel : 'Non defini')}</div></div>
    </div>
    ${exportZones.length > 0 ? `<div class="h">Synthese par zone</div>${zonesHtml}` : ''}
    <div class="h">Alertes Critiques</div>${alertsHtml}
    ${exportHasResourceSectionData ? `
    <div class="h">Eau & fertilisation</div>
    <div class="water">
      <div><strong>Eau economisee:</strong> ${escapeHtml(exportWaterSavedLiters !== null ? `${exportWaterSavedLiters} L` : '--')}</div>
      <div><strong>Arrosages evites:</strong> ${escapeHtml(exportIrrigationAvoidedRain !== null ? String(exportIrrigationAvoidedRain) : '--')}</div>
      <div><strong>Alertes arrosage:</strong> ${escapeHtml(exportIrrigationAlertsCount !== null ? String(exportIrrigationAlertsCount) : '--')}</div>
      <div><strong>Alertes engrais (EC):</strong> ${escapeHtml(exportEcAlertsCount !== null ? String(exportEcAlertsCount) : '--')}</div>
      <div><strong>Indice irrigation:</strong> ${escapeHtml(exportIrrigationEfficiencyScore !== null ? `${exportIrrigationEfficiencyScore}/100` : '--')}</div>
      ${exportIrrigationNextAction ? `<div><strong>Action conseillee:</strong> ${escapeHtml(exportIrrigationNextAction)}</div>` : ''}
    </div>` : ''}
    ${exportDiseases.length > 0 ? `<div class="h">Maladies detectees</div>${diseasesHtml}` : ''}
    ${exportHasMonthlyKeyPoints ? `
    <div class="h">Points cles du mois</div>
    <div class="twocol">
      <div><strong style="font-size:12px;color:#166534">Points positifs</strong><ul>${positiveHtml}</ul></div>
      <div><strong style="font-size:12px;color:#b91c1c">A surveiller</strong><ul>${watchHtml}</ul></div>
    </div>` : ''}
    ${exportRecs.length > 0 ? `<div class="h">Recommandations</div>${recommendationsHtml}` : ''}
    <div class="h">Compteur eau mensuel</div>
    <div class="water">
      <div><strong>Statut validation:</strong> ${escapeHtml(waterValidationStatus)}</div>
      <div><strong>Fiabilite:</strong> ${escapeHtml(waterReliabilityView.label)}</div>
      <div><strong>Niveau debut:</strong> ${escapeHtml(String(waterStart || '-'))} L</div>
      <div><strong>Niveau fin:</strong> ${escapeHtml(String(waterEnd || '-'))} L</div>
      <div><strong>Ajouts eau:</strong> ${escapeHtml(additionsLabel)} L</div>
      <div><strong>Consommation:</strong> ${escapeHtml(waterUsed !== null ? `${waterUsed} L` : '--')}</div>
    </div>
  </div></div>
</body>
</html>`;

      const { uri } = await Print.printToFileAsync({ html, base64: false });
      let fileUri = uri;
      try {
        const targetUri = FileSystem.documentDirectory + `agromind-report-${month}-${farmId}.pdf`;
        await FileSystem.copyAsync({ from: uri, to: targetUri });
        fileUri = targetUri;
      } catch (copyError) {
        console.warn('Copie PDF rapport:', copyError?.message || copyError);
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf' });
      } else {
        setError("Le partage n'est pas disponible sur cet appareil.");
      }
    } catch (e) {
      console.warn("Erreur export rapport:", e);
      setError("Erreur lors de l'exportation: " + e.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Analytique</Text>
          <Text className="text-smartText text-3xl font-black">Rapports & Historique</Text>
          {farmName ? <Text className="text-smartGreen text-[10px] font-bold mt-2 uppercase tracking-wider">{farmName}</Text> : null}
        </View>


        <View className="flex-row items-center justify-between mb-6">
          <TouchableOpacity onPress={() => setMonth(prevMonthValue(month))} className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder">
            <ChevronLeft size={20} color={COLORS.textSub} />
          </TouchableOpacity>
          <View className="flex-1 mx-4 items-center">
            <Text className="text-smartGold text-[10px] font-black uppercase tracking-widest">Rapport mensuel</Text>
            <Text className="text-smartText text-lg font-black mt-1">{monthLabel}</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              if (canGoNextMonth) setMonth(nextMonthValue(month));
            }}
            disabled={!canGoNextMonth}
            className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder"
            style={{ opacity: canGoNextMonth ? 1 : 0.45 }}
          >
            <ChevronRight size={20} color={COLORS.textSub} />
          </TouchableOpacity>
        </View>

        <View className="bg-smartCard border border-smartCardBorder p-4 rounded-2xl mb-5">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-wider mb-1">Regle rapport mensuel</Text>
          <Text className="text-smartText text-xs leading-5">{reportPeriodMessage}</Text>
        </View>

        <TouchableOpacity
          onPress={handleExportWithAutoGenerate}
          disabled={!canExportFinal}
          className="bg-smartGold py-4 rounded-[20px] items-center mb-8 flex-row justify-center"
          style={{ opacity: canExportFinal ? 1 : 0.5 }}
        >
          {exporting ? (
            <ActivityIndicator color="#050B07" />
          ) : (
            <>
              <Download size={18} color="#050B07" className="mr-2" />
              <Text className="text-smartDark font-black text-sm uppercase tracking-widest">
                {isPastMonth ? 'Exporter le rapport' : 'Export final indisponible'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {!canExportFinal && exportBlockReason ? (
          <View className="bg-smartWarnDim border border-smartWarnBorder p-4 rounded-2xl mb-6">
            <Text className="text-smartWarn text-xs font-bold">{exportBlockReason}</Text>
          </View>
        ) : null}

        <View className="flex-row items-center justify-between mb-6">
          <Text className="text-[11px] font-black uppercase tracking-wider" style={{ color: waterValidationColor }}>
            {waterValidationStatus}
          </Text>
        </View>

        {error ? (
          <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-6 flex-row items-center gap-3">
            <AlertCircle size={18} color={COLORS.danger} />
            <Text className="text-smartDanger text-xs font-bold flex-1">{error}</Text>
          </View>
        ) : null}

        {waterSyncError ? (
          <View className="bg-smartWarnDim border border-smartWarnBorder p-4 rounded-2xl mb-6">
            <Text className="text-smartWarn text-xs font-bold">{waterSyncError}</Text>
          </View>
        ) : null}

        <View className="mb-6">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Eau mensuelle </Text>
          <Text className="text-smartTextMuted text-[10px] mb-4 ml-1">Etapes: 1) Saisir les compteurs, 2) Valider compteur, 3) Exporter seulement si le mois est termine.</Text>
          <Card className="p-4">
            <View className="flex-row gap-3 mb-3">
              <WaterInput label="Debut (L)" value={waterStart} onChangeText={handleWaterStartChange} warn={waterInvalid && !String(waterStart).trim()} editable={waterFormEditable} />
              <WaterInput label="Fin (L)" value={waterEnd} onChangeText={handleWaterEndChange} warn={waterInvalid && !String(waterEnd).trim()} editable={waterFormEditable} />
            </View>
            <View className="mb-3">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-wider mb-2">Ajouts d'eau (L)</Text>
              {waterAdditions.map((added, index) => (
                <View key={index} className="flex-row items-center gap-2 mb-2">
                  <View className="flex-1">
                    <WaterInput value={added} onChangeText={(val) => handleWaterAddedChange(index, val)} warn={waterCalc.issue === 'invalid_added'} editable={waterFormEditable} />
                  </View>
                  {waterAdditions.length > 1 && (
                    <TouchableOpacity
                      onPress={() => handleRemoveWaterAddition(index)}
                      disabled={!waterFormEditable}
                      className="p-2"
                      style={{ opacity: waterFormEditable ? 1 : 0.35 }}
                    >
                      <Text className="text-smartDanger font-bold text-lg">-</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              <TouchableOpacity
                onPress={handleAddWaterAddition}
                disabled={!waterFormEditable}
                className="bg-smartGold/10 py-2 rounded-xl items-center mt-1 border border-smartGold/20"
                style={{ opacity: waterFormEditable ? 1 : 0.45 }}
              >
                <Text className="text-smartGold font-bold text-xs uppercase">+ Ajouter un remplissage</Text>
              </TouchableOpacity>
            </View>
            <Text className="text-smartTextSub text-[11px] mt-1">
              Fiabilite: <Text style={{ color: waterReliabilityView.color, fontWeight: '700' }}>{waterReliabilityView.label}</Text>
            </Text>
            <TouchableOpacity
              onPress={saveWaterInputs}
              disabled={waterSaving || !waterFormEditable || (!waterDirty && !waterSyncError)}
              className="bg-smartGold py-3 rounded-2xl items-center mt-4"
              style={{ opacity: waterSaving || !waterFormEditable || (!waterDirty && !waterSyncError) ? 0.6 : 1 }}
            >
              <Text className="text-smartDark font-black text-xs uppercase tracking-widest">
                {waterSaving ? 'Validation...' : reportLocked ? 'Rapport verrouille' : isFutureMonth ? 'Saisie indisponible' : 'Valider compteur'}
              </Text>
            </TouchableOpacity>
            {reportLocked ? (
              <Text className="text-smartGreen text-[10px] mt-3">Les donnees de ce rapport sont verrouillees.</Text>
            ) : null}
            {!waterCanExport ? (
              <Text className="text-smartWarn text-[10px] mt-3">{waterWarningText}</Text>
            ) : null}
            {waterDirty ? (
              <Text className="text-smartWarn text-[10px] mt-1">Modifications non validees. Appuie sur "Valider compteur".</Text>
            ) : null}
          </Card>
        </View>

        {waterInfo ? (
          <View className="bg-smartGreenDim border border-smartGreenBorder p-4 rounded-2xl mb-6">
            <Text className="text-smartGreen text-xs font-bold">{waterInfo}</Text>
          </View>
        ) : null}

        {report ? (
          <View className="mb-6">
            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3 ml-1">Resume periode</Text>
            <Card className="p-4 mb-5">
              <Text className="text-smartText text-xs leading-5">{summaryText}</Text>
            </Card>

            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Sante de la ferme</Text>
            <View className="flex-row gap-3 mb-3">
              <StatCard label="Score moyen" value={hasRealData ? `${health.avg_score ?? 0}/100` : '--'} sub={globalStatusLabel} color={statusColor} />
              <StatCard label="Incidents uniques" value={formatCount(alerts.unique_incidents ?? 0)} sub={`${formatCount(alerts.total ?? 0)} alertes`} color={COLORS.warn} />
            </View>
            <View className="flex-row gap-3 mb-6">
              <StatCard label="Jours critiques" value={hasRealData ? (health.days_critical ?? 0) : '--'} color={COLORS.danger} />
              <StatCard label="Eau consommee" value={waterUsed !== null ? `${waterUsed} L` : '--'} sub={waterDelta !== null ? `${waterDelta > 0 ? '+' : ''}${waterDelta} L vs mois prec.` : 'Variation indisponible'} color={COLORS.info} />
            </View>

            {zones.length > 0 ? (
              <View className="mb-6">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Synthese par zone</Text>
                <Card className="px-4">
                  {zones.map((z) => {
                    const zoneScoreColor = z.avg_score >= 70 ? COLORS.green : z.avg_score >= 40 ? COLORS.warn : COLORS.danger;
                    return (
                      <View key={z.zone_id} className="py-3 border-b border-smartText/5">
                        <View className="flex-row justify-between items-center">
                          <Text className="text-smartText text-sm font-bold">{z.zone_name}</Text>
                          <Text className="text-lg font-black" style={{ color: zoneScoreColor }}>{z.avg_score}</Text>
                        </View>
                        <Text className="text-smartTextMuted text-[10px] mt-1">{z.alerts_total} alertes | {z.critical_alerts} critiques</Text>
                      </View>
                    );
                  })}
                </Card>
              </View>
            ) : null}

            <View className="mb-6">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Alertes principales</Text>
              <Card className="p-4">
                {topAlerts.length === 0 ? (
                  <Text className="text-smartTextSub text-xs">Aucune alerte enregistree.</Text>
                ) : (
                  topAlerts.map((a) => (
                    <View key={a.name} className="mb-3">
                      <View className="flex-row justify-between mb-1">
                        <Text className="text-smartText text-xs">{normalizeLabel(a.name)}</Text>
                        <Text className="text-smartTextSub text-xs font-bold">{formatCount(a.count)}</Text>
                      </View>
                      <View className="h-2 rounded-full bg-smartText/10">
                        <View
                          className="h-2 rounded-full"
                          style={{ width: `${(a.count / maxAlertCount) * 100}%`, backgroundColor: COLORS.warn }}
                        />
                      </View>
                    </View>
                  ))
                )}
              </Card>
            </View>

            {hasResourceSectionData ? (
              <View className="mb-6">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Eau & fertilisation</Text>
                <View className="flex-row gap-3 mb-3">
                  <StatCard
                    label="Eau economisee"
                    value={waterSavedLiters !== null ? `${waterSavedLiters} L` : '--'}
                    sub={irrigationAvoidedRain !== null ? `${irrigationAvoidedRain} arrosages evites` : 'Donnee non disponible'}
                    color={COLORS.green}
                  />
                  <StatCard label="Alertes arrosage" value={irrigationAlertsCount !== null ? irrigationAlertsCount : '--'} color={COLORS.warn} />
                </View>
                <View className="flex-row gap-3 mb-3">
                  <StatCard label="Alertes engrais (EC)" value={ecAlertsCount !== null ? ecAlertsCount : '--'} color="#7c3aed" />
                  <StatCard label="Indice irrigation" value={irrigationEfficiencyScore !== null ? `${irrigationEfficiencyScore}/100` : '--'} color={COLORS.info} />
                </View>
                {irrigationNextAction ? (
                  <Card className="p-4">
                    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-wider mb-2">Action conseillee</Text>
                    <Text className="text-smartText text-xs leading-5">{irrigationNextAction}</Text>
                  </Card>
                ) : null}
              </View>
            ) : null}

            {diseases.length > 0 ? (
              <View className="mb-6">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Maladies detectees</Text>
                {diseases.map((d) => (
                  <View key={d.name} className="p-4 rounded-2xl border mb-3 bg-smartDangerDim border-smartDangerBorder">
                    <Text className="text-smartText font-bold text-sm">{d.name}</Text>
                    <Text className="text-smartTextSub text-[10px] mt-1">{d.occurrences} occurrence(s) | Premier: {d.first_seen || '-'}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {hasMonthlyKeyPoints ? (
              <View className="mb-8">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Points cles du mois</Text>
                <View className="flex-row gap-3">
                  <Card className="flex-1 p-4">
                    <Text className="text-smartGreen font-bold text-xs mb-2">Points positifs</Text>
                    {positivePoints.length > 0 ? positivePoints.map((p) => (
                      <Text key={p} className="text-smartText text-xs mb-2">- {p}</Text>
                    )) : (
                      <Text className="text-smartTextSub text-xs">Aucun point positif detecte sur la periode.</Text>
                    )}
                  </Card>
                  <Card className="flex-1 p-4">
                    <Text className="text-smartWarn font-bold text-xs mb-2">A surveiller</Text>
                    {watchPoints.length > 0 ? watchPoints.map((p) => (
                      <Text key={p} className="text-smartText text-xs mb-2">- {p}</Text>
                    )) : (
                      <Text className="text-smartTextSub text-xs">Aucun point critique detecte sur la periode.</Text>
                    )}
                  </Card>
                </View>
              </View>
            ) : null}

            {recs.length > 0 ? (
              <View className="mb-8">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Recommandations</Text>
                <Card className="p-4 bg-smartGreenDim border-smartGreenBorder">
                  {recs.map((r) => (
                    <View key={`${r.priority}-${r.action}`} className="flex-row mb-3">
                      <Text className="text-smartGreen text-xs font-black mr-2">{r.priority}.</Text>
                      <Text className="text-smartText text-sm flex-1 leading-5">{r.action}</Text>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}
          </View>
        ) : null}

        <View className="mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Donnees capteurs en direct</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-6">
          {metrics.map((m) => (
            <TouchableOpacity
              key={m.id}
              onPress={() => setActiveMetric(m.id)}
              className={`px-6 py-3 rounded-2xl border mr-3 ${activeMetric === m.id ? 'bg-smartGold/10 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
            >
              <Text className={`text-xs font-black uppercase tracking-wider ${activeMetric === m.id ? 'text-smartGold' : 'text-smartTextSub'}`}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Card className="p-6 mb-8">
          <View className="flex-row justify-between items-center mb-6">
            <View>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px]">Evolution {currentMetric.label}</Text>
              <Text className="text-smartText text-lg font-black mt-1">Donnees 24h</Text>
            </View>
            <View className="bg-smartGold/10 p-2 rounded-lg">
              <TrendingUp size={18} color={COLORS.gold} />
            </View>
          </View>

          {hasLiveChartData ? (
            <LineChart
              data={chartData}
              width={width - 100}
              height={200}
              color={currentMetric.color}
              thickness={3}
              hideDataPoints={false}
              dataPointsColor={currentMetric.color}
              dataPointsRadius={3}
              xAxisThickness={0}
              yAxisThickness={0}
              yAxisTextStyle={{ color: COLORS.textMuted, fontSize: 10 }}
              xAxisLabelTextStyle={{ color: COLORS.textMuted, fontSize: 9 }}
              noOfSections={4}
              gridColor="rgba(255,255,255,0.05)"
              areaChart
              startFillColor={currentMetric.color}
              startOpacity={0.15}
              endFillColor={currentMetric.color}
              endOpacity={0.01}
              curved
            />
          ) : (
            <View className="py-10 px-4 rounded-2xl border border-dashed border-smartCardBorder bg-smartCard/30">
              <Text className="text-smartTextSub text-xs text-center">
                Aucune mesure reelle disponible pour ce capteur.
              </Text>
            </View>
          )}
        </Card>

        <View className="mb-10">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Resume des mesures</Text>
          <Card className="px-5">
            <StatRow label="Moyenne Temperature" value={computedStats?.avgTemp != null ? computedStats.avgTemp.toFixed(1) : '--'} unit="C" color={COLORS.warn} />
            <StatRow label="Moyenne Humidite Sol" value={computedStats?.avgHumSol != null ? computedStats.avgHumSol.toFixed(0) : '--'} unit="%" color={COLORS.green} />
            <StatRow label="Pic Luminosite" value={computedStats?.maxLum != null ? (computedStats.maxLum / 1000).toFixed(1) : '--'} unit="klux" color={COLORS.gold} />
            <StatRow label="Moyenne Qualite Air" value={computedStats?.avgPpm != null ? computedStats.avgPpm.toFixed(0) : '--'} unit="ppm" color="#6EE7B7" />
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}


