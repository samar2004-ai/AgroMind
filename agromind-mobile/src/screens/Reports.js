import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { Calendar, TrendingUp, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react-native';
import api from '../api/api';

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

function toMonthValue(date) {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseMonthValue(mv) {
  const [y, m] = mv.split('-').map(Number);
  return { year: y, month: m };
}

function prevMonthValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

function nextMonthValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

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

function formatCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR').format(n);
}

function normalizeLabel(v) {
  return String(v || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const StatRow = ({ label, value, unit, color }) => (
  <View className="flex-row justify-between items-center py-3 border-b border-smartText/5">
    <Text className="text-smartTextSub text-xs font-bold">{label}</Text>
    <View className="flex-row items-baseline">
      <Text className="text-smartText font-black text-base mr-1" style={color ? { color } : undefined}>{value}</Text>
      {unit ? <Text className="text-smartTextMuted text-[10px] font-bold">{unit}</Text> : null}
    </View>
  </View>
);

const StatCard = ({ label, value, sub, color }) => (
  <Card className="flex-1 p-4">
    <Text className="text-smartTextMuted text-[9px] font-black uppercase tracking-wider mb-2">{label}</Text>
    <Text className="text-smartText text-xl font-black" style={color ? { color } : undefined}>{value}</Text>
    {sub ? <Text className="text-smartTextSub text-[10px] mt-1">{sub}</Text> : null}
  </Card>
);

const WaterInput = ({ label, value, onChangeText, warn }) => (
  <View className="flex-1">
    <Text className={`text-[10px] font-black uppercase tracking-wider mb-2 ${warn ? 'text-smartWarn' : 'text-smartTextSub'}`}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      keyboardType="numeric"
      placeholder="0"
      placeholderTextColor="#5A8070"
      className="bg-smartCard border rounded-2xl px-3 py-3 text-smartText text-sm"
      style={{ borderColor: warn ? COLORS.warn : COLORS.cardBorder }}
    />
  </View>
);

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
  const [waterAdded, setWaterAdded] = useState('');
  const [prevWaterEntry, setPrevWaterEntry] = useState(null);
  const [waterSyncError, setWaterSyncError] = useState('');
  const [waterDirty, setWaterDirty] = useState(false);
  const [waterSaving, setWaterSaving] = useState(false);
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
          setWaterAdded(cur?.exists ? String(cur?.added ?? '') : '');
          setPrevWaterEntry(prev?.exists ? prev : null);
          setWaterDirty(false);
        }
      } catch (e) {
        if (cancelled) return;
        if (mountedRef.current) {
          setWaterStart('');
          setWaterEnd('');
          setWaterAdded('');
          setPrevWaterEntry(null);
          setWaterDirty(false);
          setWaterSyncError(e?.response?.data?.detail || e.message || 'Erreur sync eau.');
        }
      }
    };

    loadWaterEntries();
    return () => { cancelled = true; };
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
      const res = await api.get(`/api/reports/monthly/farm/${farmId}`, { params: { month } });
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

  const health = report?.health_summary || {};
  const alerts = report?.alerts_summary || {};
  const resources = report?.resources || {};
  const diseases = Array.isArray(report?.diseases_detected) ? report.diseases_detected : [];
  const recs = Array.isArray(report?.top_recommendations) ? report.top_recommendations : [];
  const zones = Array.isArray(report?.zone_summaries) ? report.zone_summaries : [];
  const globalStatus = health.global_status || 'NO_DATA';
  const statusColor = STATUS_COLOR[globalStatus] || COLORS.textMuted;
  const paramBreak = alerts.by_parameter || {};

  const hasRealData =
    Number(health.avg_score || 0) > 0 ||
    Number(alerts.total || 0) > 0 ||
    Number(health.days_normal || 0) > 0 ||
    Number(health.days_warning || 0) > 0 ||
    Number(health.days_critical || 0) > 0;

  const waterCalc = useMemo(() => {
    const hasStart = String(waterStart).trim() !== '';
    const hasEnd = String(waterEnd).trim() !== '';
    const hasAdded = String(waterAdded).trim() !== '';

    if (!hasStart && !hasEnd && !hasAdded) {
      return { used: null, reliability: 'NONE', methodLabel: 'Non calcule', issue: 'empty' };
    }

    const s = parseFloat(waterStart);
    const e = parseFloat(waterEnd);
    const a = hasAdded ? parseFloat(waterAdded) : 0;

    if (!hasStart || !hasEnd) {
      return { used: null, reliability: 'LOW', methodLabel: 'Donnees incompletes', issue: 'missing_start_end' };
    }
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e < 0) {
      return { used: null, reliability: 'LOW', methodLabel: 'Valeurs invalides', issue: 'invalid_start_end' };
    }
    if (hasAdded && (!Number.isFinite(a) || a < 0)) {
      return { used: null, reliability: 'LOW', methodLabel: 'Ajouts invalides', issue: 'invalid_added' };
    }

    if (hasAdded) {
      const exact = +(s + a - e).toFixed(2);
      if (exact < 0) {
        return { used: null, reliability: 'LOW', methodLabel: 'Donnees contradictoires', issue: 'negative_result' };
      }
      return { used: exact, reliability: 'HIGH', methodLabel: 'Calcul direct: debut + ajouts - fin', issue: null };
    }

    if (e <= s) {
      return { used: +(s - e).toFixed(2), reliability: 'MEDIUM', methodLabel: 'Estimation sans ajouts', issue: null };
    }

    return { used: null, reliability: 'LOW', methodLabel: 'Ajouts manquants', issue: 'missing_added_with_refill' };
  }, [waterStart, waterEnd, waterAdded]);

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
    if (!farmId) return;
    if (mountedRef.current) {
      setWaterSyncError('');
      setWaterInfo('');
    }

    if (waterCalc.issue && waterCalc.issue !== 'empty') {
      if (mountedRef.current) setWaterSyncError(waterWarningText);
      return;
    }

    if (mountedRef.current) setWaterSaving(true);
    try {
      if (waterCalc.issue === 'empty') {
        await api.delete('/api/reports/monthly-water', { params: { month, farm_id: farmId } });
      } else {
        await api.put(
          '/api/reports/monthly-water',
          {
            start: String(waterStart).trim() === '' ? null : Number(waterStart),
            end: String(waterEnd).trim() === '' ? null : Number(waterEnd),
            added: String(waterAdded).trim() === '' ? null : Number(waterAdded),
          },
          { params: { month, farm_id: farmId } }
        );
      }

      if (mountedRef.current) {
        setWaterDirty(false);
        setWaterInfo('Compteur valide et enregistre pour ce mois.');
      }
      await fetchReport();
    } catch (e) {
      if (mountedRef.current) {
        setWaterSyncError(e?.response?.data?.detail || e.message || 'Erreur sync eau.');
      }
    } finally {
      if (mountedRef.current) setWaterSaving(false);
    }
  }, [farmId, month, waterCalc.issue, waterWarningText, waterStart, waterEnd, waterAdded, fetchReport]);

  const handleWaterStartChange = useCallback((value) => {
    setWaterStart(value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, []);

  const handleWaterEndChange = useCallback((value) => {
    setWaterEnd(value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, []);

  const handleWaterAddedChange = useCallback((value) => {
    setWaterAdded(value);
    setWaterDirty(true);
    setWaterInfo('');
    setWaterSyncError('');
  }, []);

  const summaryText = hasRealData
    ? `Sur ${monthLabel}, statut ${globalStatus}. Score moyen ${health.avg_score ?? 0}/100. ${formatCount(alerts.unique_incidents ?? 0)} incidents uniques, dont ${formatCount(alerts.critical ?? 0)} critiques.`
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
    if (list.length === 0) list.push('Pas de signal critique majeur sur cette periode.');
    return list;
  }, [alerts.critical, diseases.length, resources.ec_alerts]);

  const positivePoints = useMemo(() => {
    const list = [];
    if ((resources.irrigation_avoided_rain || 0) > 0) list.push(`${resources.irrigation_avoided_rain} arrosage(s) evites via meteo.`);
    if ((resources.estimated_water_saved_liters || 0) > 0) list.push(`${resources.estimated_water_saved_liters} L d eau economises.`);
    if (zones.some((z) => Number(z.avg_score || 0) >= 70)) list.push('Au moins une zone est restee stable.');
    if (list.length === 0) list.push('Continuer la surveillance reguliere.');
    return list;
  }, [resources.irrigation_avoided_rain, resources.estimated_water_saved_liters, zones]);

  const metrics = [
    { id: 'temperature', label: 'Temperature', color: COLORS.warn, unit: 'C' },
    { id: 'humiditeSol', label: 'Humidite Sol', color: COLORS.green, unit: '%' },
    { id: 'luminosite', label: 'Luminosite', color: COLORS.gold, unit: 'lux' },
    { id: 'ppm', label: 'Qualite Air', color: '#6EE7B7', unit: 'ppm' },
  ];
  const currentMetric = metrics.find((m) => m.id === activeMetric) || metrics[0];
  const chartData = history.map((h, i) => ({
    value: h[activeMetric] || 0,
    label: i % 5 === 0 ? h.time : '',
  }));

  const computedStats = useMemo(() => {
    if (history.length === 0) return null;
    const avg = (key) => {
      const vals = history.map((h) => h[key]).filter((v) => v != null && !Number.isNaN(Number(v)));
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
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

  const irrigationEfficiencyScore = Number(report?.irrigation_efficiency_score ?? 0);
  const irrigationNextAction = report?.irrigation_next_action || 'Aucun conseil specifique pour cette periode.';

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Analytique</Text>
          <Text className="text-smartText text-3xl font-black">Rapports & Historique</Text>
          <Text className="text-smartTextSub text-xs mt-1">Version mobile alignee avec le web</Text>
          {farmName ? <Text className="text-smartGreen text-[10px] font-bold mt-2 uppercase tracking-wider">{farmName}</Text> : null}
        </View>

        <View className="bg-smartCard p-4 rounded-2xl border border-smartCardBorder mb-6 flex-row justify-between items-center">
          <View className="flex-row items-center gap-3">
            <Calendar size={18} color={COLORS.gold} />
            <Text className="text-smartText font-bold text-sm">{todayStr}</Text>
          </View>
        </View>

        <View className="flex-row items-center justify-between mb-6">
          <TouchableOpacity onPress={() => setMonth(prevMonthValue(month))} className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder">
            <ChevronLeft size={20} color={COLORS.textSub} />
          </TouchableOpacity>
          <View className="flex-1 mx-4 items-center">
            <Text className="text-smartGold text-[10px] font-black uppercase tracking-widest">Rapport mensuel</Text>
            <Text className="text-smartText text-lg font-black mt-1">{monthLabel}</Text>
          </View>
          <TouchableOpacity onPress={() => setMonth(nextMonthValue(month))} className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder">
            <ChevronRight size={20} color={COLORS.textSub} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={fetchReport}
          disabled={loading || !farmId}
          className="bg-smartGold py-4 rounded-[20px] items-center mb-8"
          style={{ opacity: loading || !farmId ? 0.5 : 1 }}
        >
          {loading ? <ActivityIndicator color="#050B07" /> : <Text className="text-smartDark font-black text-sm uppercase tracking-widest">{farmId ? 'Generer le rapport' : 'Chargement ferme...'}</Text>}
        </TouchableOpacity>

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
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Eau mensuelle (sync web/mobile)</Text>
          <Text className="text-smartTextMuted text-[10px] mb-4 ml-1">Etapes: 1) Saisir les compteurs, 2) Valider compteur, 3) Generer/Exporter le rapport.</Text>
          <Card className="p-4">
            <View className="flex-row gap-3 mb-3">
              <WaterInput label="Debut (L)" value={waterStart} onChangeText={handleWaterStartChange} warn={waterInvalid && !String(waterStart).trim()} />
              <WaterInput label="Fin (L)" value={waterEnd} onChangeText={handleWaterEndChange} warn={waterInvalid && !String(waterEnd).trim()} />
              <WaterInput label="Ajouts (L)" value={waterAdded} onChangeText={handleWaterAddedChange} warn={waterCalc.issue === 'invalid_added'} />
            </View>
            <Text className="text-smartTextSub text-[11px]">Methode: {waterCalc.methodLabel}</Text>
            <Text className="text-smartTextSub text-[11px] mt-1">
              Fiabilite: <Text style={{ color: waterReliabilityView.color, fontWeight: '700' }}>{waterReliabilityView.label}</Text>
            </Text>
            <TouchableOpacity
              onPress={saveWaterInputs}
              disabled={waterSaving || (!waterDirty && !waterSyncError)}
              className="bg-smartGold py-3 rounded-2xl items-center mt-4"
              style={{ opacity: waterSaving || (!waterDirty && !waterSyncError) ? 0.6 : 1 }}
            >
              <Text className="text-smartDark font-black text-xs uppercase tracking-widest">
                {waterSaving ? 'Validation...' : 'Valider compteur'}
              </Text>
            </TouchableOpacity>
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
              <StatCard label="Score moyen" value={hasRealData ? `${health.avg_score ?? 0}/100` : '--'} sub={globalStatus} color={statusColor} />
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

            <View className="mb-6">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Eau & fertilisation</Text>
              <View className="flex-row gap-3 mb-3">
                <StatCard
                  label="Eau economisee"
                  value={`${resources.estimated_water_saved_liters ?? 0} L`}
                  sub={`${resources.irrigation_avoided_rain ?? 0} arrosages evites`}
                  color={COLORS.green}
                />
                <StatCard label="Alertes arrosage" value={resources.irrigation_alerts ?? 0} color={COLORS.warn} />
              </View>
              <View className="flex-row gap-3 mb-3">
                <StatCard label="Alertes engrais (EC)" value={resources.ec_alerts ?? 0} color="#7c3aed" />
                <StatCard label="Indice irrigation" value={`${irrigationEfficiencyScore}/100`} color={COLORS.info} />
              </View>
              <Card className="p-4">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-wider mb-2">Action conseillee</Text>
                <Text className="text-smartText text-xs leading-5">{irrigationNextAction}</Text>
              </Card>
            </View>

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

            <View className="mb-8">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Points cles du mois</Text>
              <View className="flex-row gap-3">
                <Card className="flex-1 p-4">
                  <Text className="text-smartGreen font-bold text-xs mb-2">Points positifs</Text>
                  {positivePoints.map((p) => (
                    <Text key={p} className="text-smartText text-xs mb-2">- {p}</Text>
                  ))}
                </Card>
                <Card className="flex-1 p-4">
                  <Text className="text-smartWarn font-bold text-xs mb-2">A surveiller</Text>
                  {watchPoints.map((p) => (
                    <Text key={p} className="text-smartText text-xs mb-2">- {p}</Text>
                  ))}
                </Card>
              </View>
            </View>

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

          <LineChart
            data={chartData.length > 0 ? chartData : [{ value: 0 }]}
            width={width - 100}
            height={200}
            color={currentMetric.color}
            thickness={3}
            hideDataPoints={false}
            dataPointsColor={currentMetric.color}
            dataPointsRadius={3}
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
