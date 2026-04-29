import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { FileText, Calendar, TrendingUp, Download, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react-native';
import api from '../api/api';

const { width } = Dimensions.get('window');

const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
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
  return month === 1
    ? `${year - 1}-12`
    : `${year}-${String(month - 1).padStart(2, '0')}`;
}

function nextMonthValue(mv) {
  const { year, month } = parseMonthValue(mv);
  return month === 12
    ? `${year + 1}-01`
    : `${year}-${String(month + 1).padStart(2, '0')}`;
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

  // Load farm ID
  useEffect(() => {
    if (!user?.id) return;
    let mounted = true;
    const loadFarm = async () => {
      try {
        if (user?.farmId) {
          setFarmId(user.farmId);
          setFarmName(user.farmName || '');
          return;
        }
        const res = await api.get(`/api/farms/user/${user.id}`);
        if (!mounted) return;
        const firstFarm = (Array.isArray(res.data) ? res.data : [])[0];
        if (firstFarm) {
          setFarmId(firstFarm.id);
          setFarmName(firstFarm.farm_name || firstFarm.farmName || '');
        }
      } catch (err) {
        console.warn('Farm loading:', err.message);
      }
    };
    loadFarm();
    return () => { mounted = false; };
  }, [user?.id, user?.farmId, user?.farmName]);

  const { year, month: monthNum } = parseMonthValue(month);
  const monthLabel = `${MONTH_NAMES_FR[monthNum - 1]} ${year}`;
  const todayStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const fetchReport = useCallback(async () => {
    if (!farmId) {
      setError('Aucune ferme trouvée.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/reports/monthly/farm/${farmId}`, { params: { month } });
      setReport(res.data);
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || 'Erreur serveur';
      setError(detail);
      setReport(null);
    } finally {
      setLoading(false);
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

  // Compute real stats from history for the chart section
  const metrics = [
    { id: 'temperature', label: 'Température', color: COLORS.warn, unit: '°C' },
    { id: 'humiditeSol', label: 'Humidité Sol', color: COLORS.green, unit: '%' },
    { id: 'luminosite', label: 'Luminosité', color: COLORS.gold, unit: 'lux' },
    { id: 'ppm', label: 'Qualité Air', color: '#6EE7B7', unit: 'ppm' },
  ];

  const currentMetric = metrics.find(m => m.id === activeMetric);
  const chartData = history.map((h, i) => ({
    value: h[activeMetric] || 0,
    label: i % 5 === 0 ? h.time : '',
  }));

  // Real stats computed from history
  const computedStats = useMemo(() => {
    if (history.length === 0) return null;
    const avg = (key) => {
      const vals = history.map(h => h[key]).filter(v => v != null && !Number.isNaN(Number(v)));
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const max = (key) => {
      const vals = history.map(h => h[key]).filter(v => v != null && !Number.isNaN(Number(v)));
      return vals.length > 0 ? Math.max(...vals) : null;
    };
    return {
      avgTemp: avg('temperature'),
      avgHumSol: avg('humiditeSol'),
      maxLum: max('luminosite'),
      avgPpm: avg('ppm'),
    };
  }, [history]);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Analytique</Text>
          <Text className="text-smartText text-3xl font-black">Rapports & Historique</Text>
          <Text className="text-smartTextSub text-xs mt-1">Analyse approfondie des données de la ferme</Text>
          {farmName ? <Text className="text-smartGreen text-[10px] font-bold mt-2 uppercase tracking-wider">{farmName}</Text> : null}
        </View>

        {/* Date Display */}
        <View className="bg-smartCard p-4 rounded-2xl border border-smartCardBorder mb-6 flex-row justify-between items-center">
           <View className="flex-row items-center gap-3">
              <Calendar size={18} color={COLORS.gold} />
              <Text className="text-smartText font-bold text-sm">{todayStr}</Text>
           </View>
        </View>

        {/* Month Selector + Generate */}
        <View className="flex-row items-center justify-between mb-6">
          <TouchableOpacity
            onPress={() => setMonth(prevMonthValue(month))}
            className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder"
          >
            <ChevronLeft size={20} color={COLORS.textSub} />
          </TouchableOpacity>

          <View className="flex-1 mx-4 items-center">
            <Text className="text-smartGold text-[10px] font-black uppercase tracking-widest">Rapport mensuel</Text>
            <Text className="text-smartText text-lg font-black mt-1">{monthLabel}</Text>
          </View>

          <TouchableOpacity
            onPress={() => setMonth(nextMonthValue(month))}
            className="bg-smartCard p-3 rounded-2xl border border-smartCardBorder"
          >
            <ChevronRight size={20} color={COLORS.textSub} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={fetchReport}
          disabled={loading || !farmId}
          className="bg-smartGold py-4 rounded-[20px] items-center mb-8"
          style={{ opacity: loading || !farmId ? 0.5 : 1 }}
        >
          {loading ? (
            <ActivityIndicator color="#050B07" />
          ) : (
            <Text className="text-smartDark font-black text-sm uppercase tracking-widest">
              {farmId ? 'Générer le rapport' : 'Chargement ferme...'}
            </Text>
          )}
        </TouchableOpacity>

        {error ? (
          <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-6 flex-row items-center gap-3">
            <AlertCircle size={18} color={COLORS.danger} />
            <Text className="text-smartDanger text-xs font-bold flex-1">{error}</Text>
          </View>
        ) : null}

        {/* Report Results */}
        {report ? (
          <View className="mb-6">
            {/* Health KPIs */}
            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Santé de la ferme</Text>
            <View className="flex-row gap-3 mb-6">
              <StatCard label="Score moyen" value={health.avg_score ?? 0} sub={globalStatus} color={statusColor} />
              <StatCard label="Alertes" value={alerts.total ?? 0} sub={`${alerts.critical ?? 0} critiques`} color={COLORS.warn} />
            </View>
            <View className="flex-row gap-3 mb-6">
              <StatCard label="Jours critiques" value={health.days_critical ?? 0} color={COLORS.danger} />
              <StatCard label="Jours normaux" value={health.days_normal ?? 0} color={COLORS.green} />
            </View>

            {/* Zone Summaries */}
            {zones.length > 0 ? (
              <View className="mb-6">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Synthèse par zone</Text>
                <Card className="px-4">
                  {zones.map((z) => {
                    const scoreColor = z.avg_score >= 70 ? COLORS.green : z.avg_score >= 40 ? COLORS.warn : COLORS.danger;
                    return (
                      <View key={z.zone_id} className="flex-row justify-between items-center py-3 border-b border-smartText/5">
                        <View className="flex-1">
                          <Text className="text-smartText text-sm font-bold">{z.zone_name}</Text>
                          <Text className="text-smartTextMuted text-[10px] mt-1">{z.alerts_total} alertes • {z.critical_alerts} critiques</Text>
                        </View>
                        <View className="items-end">
                          <Text className="text-lg font-black" style={{ color: scoreColor }}>{z.avg_score}</Text>
                          <Text className="text-smartTextMuted text-[9px] font-bold uppercase">score</Text>
                        </View>
                      </View>
                    );
                  })}
                </Card>
              </View>
            ) : null}

            {/* Diseases */}
            {diseases.length > 0 ? (
              <View className="mb-6">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Maladies détectées</Text>
                {diseases.map((d) => {
                  const lvl = d.occurrences >= 6 ? 'high' : d.occurrences >= 3 ? 'medium' : 'low';
                  const lvlConfig = {
                    high: { bg: 'bg-smartDangerDim', border: 'border-smartDangerBorder', text: 'text-smartDanger' },
                    medium: { bg: 'bg-smartWarnDim', border: 'border-smartWarnBorder', text: 'text-smartWarn' },
                    low: { bg: 'bg-smartGreenDim', border: 'border-smartGreenBorder', text: 'text-smartGreen' },
                  }[lvl];
                  return (
                    <View key={d.name} className={`p-4 rounded-2xl border mb-3 ${lvlConfig.bg} ${lvlConfig.border}`}>
                      <View className="flex-row justify-between items-center">
                        <Text className="text-smartText font-bold text-sm">{d.name}</Text>
                        <Text className={`text-[10px] font-black uppercase ${lvlConfig.text}`}>{lvl}</Text>
                      </View>
                      <Text className="text-smartTextSub text-[10px] mt-1">
                        {d.occurrences} occurrence{d.occurrences > 1 ? 's' : ''} • Premier signalement: {d.first_seen || '-'}
                      </Text>
                      {d.zones ? <Text className="text-smartTextMuted text-[10px] mt-1">Zones: {d.zones.join(', ')}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Resources */}
            <View className="mb-6">
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Eau & Fertilisation</Text>
              <View className="flex-row gap-3 mb-3">
                <StatCard label="Eau économisée" value={`${resources.estimated_water_saved_liters ?? 0} L`} sub={`${resources.irrigation_avoided_rain ?? 0} arrosages évités`} color={COLORS.green} />
                <StatCard label="Alertes arrosage" value={resources.irrigation_alerts ?? 0} color={COLORS.warn} />
              </View>
              <View className="flex-row gap-3">
                <StatCard label="Alertes engrais (EC)" value={resources.ec_alerts ?? 0} color="#7c3aed" />
                <View className="flex-1" />
              </View>
            </View>

            {/* Recommendations */}
            {recs.length > 0 ? (
              <View className="mb-8">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Recommandations</Text>
                <Card className="p-4 bg-smartGreenDim border-smartGreenBorder">
                  {recs.map((r) => (
                    <View key={`${r.priority}-${r.action}`} className="flex-row gap-3 mb-3">
                      <View className="bg-smartGreen/20 w-6 h-6 rounded-full items-center justify-center">
                        <Text className="text-smartGreen text-[10px] font-black">{r.priority}</Text>
                      </View>
                      <Text className="text-smartText text-sm flex-1 leading-5">{r.action}</Text>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Live Metrics Chart (always visible) */}
        <View className="mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Données capteurs en direct</Text>
        </View>

        {/* Metric Selector Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-6">
          {metrics.map(m => (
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

        {/* Chart */}
        <Card className="p-6 mb-8">
           <View className="flex-row justify-between items-center mb-6">
              <View>
                 <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px]">Évolution {currentMetric.label}</Text>
                 <Text className="text-smartText text-lg font-black mt-1">Données 24h</Text>
              </View>
              <View className="bg-smartGold/10 p-2 rounded-lg">
                 <TrendingUp size={18} color={COLORS.gold} />
              </View>
           </View>

           <LineChart
              data={chartData.length > 0 ? chartData : [{value: 0}]}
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

        {/* Stats Summary — computed from real data */}
        <View className="mb-10">
           <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Résumé des mesures</Text>
           <Card className="px-5">
              <StatRow
                label="Moyenne Température"
                value={computedStats?.avgTemp != null ? computedStats.avgTemp.toFixed(1) : '—'}
                unit="°C"
                color={COLORS.warn}
              />
              <StatRow
                label="Moyenne Humidité Sol"
                value={computedStats?.avgHumSol != null ? computedStats.avgHumSol.toFixed(0) : '—'}
                unit="%"
                color={COLORS.green}
              />
              <StatRow
                label="Pic Luminosité"
                value={computedStats?.maxLum != null ? (computedStats.maxLum / 1000).toFixed(1) : '—'}
                unit="klux"
                color={COLORS.gold}
              />
              <StatRow
                label="Moyenne Qualité Air"
                value={computedStats?.avgPpm != null ? computedStats.avgPpm.toFixed(0) : '—'}
                unit="ppm"
                color="#6EE7B7"
              />
           </Card>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}
