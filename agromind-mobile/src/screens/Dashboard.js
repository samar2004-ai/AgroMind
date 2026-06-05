/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Dashboard.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, Modal, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../hooks/useLiveData';
import api from '../api/api';
import { computeHealthScore } from '../utils/sensorHelpers';
import { COLORS } from '../utils/constants';
import SchematicMap from '../components/SchematicMap';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { Droplets, Sun, Wind, Activity, LogOut } from 'lucide-react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const { width } = Dimensions.get('window');
const DASHBOARD_SENSOR_KEYS = [
  'temperature',
  'humiditeAir',
  'humiditeSol',
  'soilTemperature',
  'soilEC',
  'luminosite',
  'qualiteAir',
  'ppm',
  'gaz',
  'mq135Raw',
];

const hasSensorValue = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed !== 0;
};

// JURY-FUNC: Orchestre la logique metier pour: leaf.
const Leaf = ({ size, color }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <Path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 9.8a7 7 0 0 1-9 8.2z" />
    <Path d="M11 20v-5a4 4 0 0 1 4-4h5" />
  </Svg>
);

// JURY-FUNC: Orchestre la logique metier pour: pill.
const Pill = ({ color = 'green', children }) => {
  const styles = {
    green: 'bg-smartGreenDim border-smartGreenBorder text-smartGreen',
    warn: 'bg-smartWarnDim border-smartWarnBorder text-smartWarn',
    danger: 'bg-smartDangerDim border-smartDangerBorder text-smartDanger',
    info: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
  }[color] || 'bg-smartText/5 border-smartText/10 text-smartTextSub';

  const parts = styles.split(' ');
  const textClass = parts.pop();
  const containerClass = parts.join(' ');

  return (
    <View className={`px-3 py-1 rounded-full border ${containerClass}`}>
      <Text className={`text-[10px] font-bold ${textClass}`}>{children}</Text>
    </View>
  );
};

// JURY-FUNC: Orchestre la logique metier pour: score ring.
const ScoreRing = ({ value, size = 60, stroke = 6 }) => {
  const radius = (size - stroke) / 2;
  const circum = 2 * Math.PI * radius;
  const progress = circum - (value / 100) * circum;
  const color = value >= 80 ? COLORS.green : value >= 60 ? COLORS.warn : COLORS.danger;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(255,255,255,0.05)" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circum} ${circum}`}
          strokeDashoffset={progress}
          strokeLinecap="round"
        />
      </Svg>
      <View style={{ position: 'absolute' }}>
        <Text style={{ color, fontSize: size / 4, fontWeight: '900' }}>{value}%</Text>
      </View>
    </View>
  );
};

// JURY-FUNC: Orchestre la logique metier pour: dashboard.
export default function Dashboard() {
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [farmWeather, setFarmWeather] = useState({ temperature: null, humidity: null, condition: '--' });
  const [nodesModalVisible, setNodesModalVisible] = useState(false);
  const [nodesLoading, setNodesLoading] = useState(false);
  const [nodesSummary, setNodesSummary] = useState(null);
  const [nodesError, setNodesError] = useState('');
  const { logout, user } = useAuth();
  const { history, current, zones, connected, error } = useLiveData();

  const hasLiveHealthData = connected && Boolean(current);
  const activeZone = zones.find((z) => String(z.id) === String(selectedZoneId)) || zones[0];
  useEffect(() => {
    if (!selectedZoneId && zones.length > 0) {
      setSelectedZoneId(zones[0].id);
    }
  }, [selectedZoneId, zones]);

  const zoneData = activeZone?.capteurs ?? {};
  const metricSource = activeZone ? zoneData : (current || {});
  const hasSelectedLiveData = connected && DASHBOARD_SENSOR_KEYS.some((key) => hasSensorValue(metricSource?.[key]));
  const readSelectedMetric = (...values) => {
    if (!hasSelectedLiveData) return null;
    for (const value of values) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return value;
    }
    return null;
  };
  const onlineZones = (zones || []).filter((z) => String(z?.status || '').toLowerCase() !== 'offline');
  const aiScores = onlineZones
    .map((z) => Number(z?.healthScore))
    .filter((v) => Number.isFinite(v));
  const globalAiScore = aiScores.length > 0 ? Math.round(aiScores.reduce((a, b) => a + b, 0) / aiScores.length) : null;
  const globalZoneStatuses = onlineZones.map((z) => String(z?.aiStatus || z?.status || '').toUpperCase());
  const hasAnyOnlineZone = onlineZones.length > 0;
  const globalFarmStatus = !connected || !hasAnyOnlineZone
    ? 'HORS LIGNE'
    : (globalZoneStatuses.includes('CRITICAL') || globalZoneStatuses.includes('DANGER')
      ? 'CRITICAL'
      : (globalZoneStatuses.includes('WARNING')
        ? 'WARNING'
        : 'NORMAL'));
  const fallbackHealth = useMemo(
    () => (hasLiveHealthData ? computeHealthScore(current, zones) : 0),
    [hasLiveHealthData, current, zones]
  );
  const health = hasLiveHealthData ? (globalAiScore ?? fallbackHealth) : 0;
  const globalStatusLabel = !hasLiveHealthData ? 'Hors ligne' : globalFarmStatus;
  // JURY-FUNC: Orchestre la logique metier pour: to user status label.
  const toUserStatusLabel = (status) => {
    const s = String(status || '').toUpperCase();
    if (s === 'NORMAL') return 'Stable';
    if (s === 'WARNING') return 'Attention';
    if (s === 'CRITICAL' || s === 'DANGER') return 'Danger';
    if (s === 'HORS LIGNE' || s === 'OFFLINE') return 'Pas de signal';
    return 'Stable';
  };

  const metrics = {
    temperature: readSelectedMetric(metricSource.temperature),
    humiditeAir: readSelectedMetric(metricSource.humiditeAir),
    humiditeSol: readSelectedMetric(metricSource.humiditeSol),
    soilTemperature: readSelectedMetric(metricSource.soilTemperature),
    soilEC: readSelectedMetric(metricSource.soilEC),
    luminosite: readSelectedMetric(metricSource.luminosite),
    ppm: readSelectedMetric(metricSource.ppm),
    gaz: readSelectedMetric(metricSource.gaz),
    mq135Raw: readSelectedMetric(metricSource.mq135Raw),
    airQuality: readSelectedMetric(metricSource.qualiteAir, metricSource.ppm, metricSource.airQuality),
  };

  // JURY-FUNC: Orchestre la logique metier pour: weather code to text.
  const weatherCodeToText = (code) => {
    if (code === 0) return 'Ciel degage';
    if ([1, 2, 3].includes(code)) return 'Partiellement nuageux';
    if ([45, 48].includes(code)) return 'Brouillard';
    if ([51, 53, 55, 56, 57].includes(code)) return 'Bruine';
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Pluie';
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Neige';
    if ([95, 96, 99].includes(code)) return 'Orage';
    return 'Variable';
  };

  useEffect(() => {
    let cancelled = false;

    // JURY-FUNC: Recupere les donnees pour: fetch farm weather.
    const fetchFarmWeather = async () => {
      try {
        let lat = Number(user?.farm?.gps_lat);
        let lng = Number(user?.farm?.gps_lng);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          const res = await api.get(`/api/farms/user/${user?.id}`);
          const farm = Array.isArray(res.data) ? res.data[0] : null;
          lat = Number(farm?.gps_lat);
          lng = Number(farm?.gps_lng);
        }

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          if (!cancelled) setFarmWeather({ temperature: null, humidity: null, condition: 'Position ferme non definie' });
          return;
        }

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,weather_code&timezone=auto`;
        const response = await fetch(url);
        const data = await response.json();
        const currentWeather = data?.current || {};

        if (!cancelled) {
          setFarmWeather({
            temperature: Number.isFinite(Number(currentWeather.temperature_2m)) ? Number(currentWeather.temperature_2m) : null,
            humidity: Number.isFinite(Number(currentWeather.relative_humidity_2m)) ? Number(currentWeather.relative_humidity_2m) : null,
            condition: weatherCodeToText(Number(currentWeather.weather_code)),
          });
        }
      } catch (e) {
        if (!cancelled) setFarmWeather({ temperature: null, humidity: null, condition: 'Meteo indisponible' });
      }
    };

    fetchFarmWeather();
    const id = setInterval(fetchFarmWeather, 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [user?.id, user?.farm?.gps_lat, user?.farm?.gps_lng]);

  // JURY-FUNC: Orchestre la logique metier pour: fmt num.
  const fmtNum = (v, decimals = 0, suffix = '') => {
    if (v === null || v === undefined) return '--';
    const n = Number(v);
    if (Number.isNaN(n)) return '--';
    return `${n.toFixed(decimals)}${suffix}`;
  };

  // JURY-FUNC: Orchestre la logique metier pour: fmt lum.
  const fmtLum = (v) => {
    if (v === null || v === undefined) return '--';
    const n = Number(v);
    if (Number.isNaN(n)) return '--';
    if (Math.abs(n) < 1000) return `${n.toFixed(0)} lux`;
    return `${(n / 1000).toFixed(1)}k`;
  };

  const activeHistory = hasSelectedLiveData
    ? history.filter((h) => (activeZone ? String(h.zoneId) === String(activeZone.id) : false))
    : [];
  const hasAirQualityData =
    [metrics.airQuality, metrics.ppm, metrics.gaz, metrics.mq135Raw].some((value) => Number.isFinite(Number(value)) && Number(value) > 0) ||
    activeHistory.some((h) => (
      [h?.qualiteAir, h?.ppm, h?.gaz, h?.mq135Raw].some((value) => Number.isFinite(Number(value)) && Number(value) > 0)
    ));

  const buildChartData = (values, fallbackValue = null) => {
    const cleaned = values
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
    const fallback = Number(fallbackValue);
    const source = cleaned.length > 0
      ? cleaned
      : (Number.isFinite(fallback) ? [fallback] : []);
    const limited = source.slice(-24);
    if (limited.length === 1) {
      return [{ value: 50 }, { value: 50 }];
    }
    if (limited.length === 0) return [];

    const min = Math.min(...limited);
    const max = Math.max(...limited);
    const spread = max - min;
    if (spread <= 0) {
      return limited.map(() => ({ value: 50 }));
    }

    return limited.map((value) => ({
      value: 18 + ((value - min) / spread) * 64,
    }));
  };

  const chartSpread = (values) => {
    const cleaned = values
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
    if (cleaned.length < 2) return 0;
    return Math.max(...cleaned) - Math.min(...cleaned);
  };

  const chooseMovingSeries = (primaryValues, primaryFallback, secondaryValues, secondaryFallback) => {
    const primarySpread = chartSpread(primaryValues);
    const secondarySpread = chartSpread(secondaryValues);
    if (primarySpread < 0.2 && secondarySpread > primarySpread) {
      return buildChartData(secondaryValues, secondaryFallback);
    }
    return buildChartData(primaryValues, primaryFallback);
  };

  const co2Value = metrics.ppm ?? metrics.airQuality;
  const gasValue = metrics.gaz ?? metrics.airQuality ?? metrics.ppm;
  // JURY-FUNC: Orchestre la logique metier pour: open global nodes modal.
  const openGlobalNodesModal = async () => {
    setNodesModalVisible(true);
    setNodesLoading(true);
    setNodesError('');
    try {
      const res = await api.get('/api/nodes/health-summary', { params: { _ts: Date.now() } });
      setNodesSummary(res.data || null);
    } catch (e) {
      setNodesError(e?.response?.data?.detail || e?.message || 'Impossible de charger l etat des noeuds.');
    } finally {
      setNodesLoading(false);
    }
  };

  const summaryCards = [
    {
      title: 'Climat',
      icon: <Wind size={20} color={COLORS.info} />,
      color: COLORS.info,
      metrics: [
        { label: 'Air', value: fmtNum(metrics.temperature, 1, 'C'), color: COLORS.warn },
        { label: 'Hum.', value: fmtNum(metrics.humiditeAir, 0, '%'), color: COLORS.info },
      ],
      chartData: chooseMovingSeries(
        activeHistory.map((h) => h?.temperature),
        metrics.temperature,
        activeHistory.map((h) => h?.humiditeAir),
        metrics.humiditeAir
      ),
    },
    {
      title: 'Sol',
      icon: <Droplets size={20} color={COLORS.green} />,
      color: COLORS.green,
      metrics: [
        { label: 'Temp.', value: fmtNum(metrics.soilTemperature, 1, 'C'), color: COLORS.warn },
        { label: 'Hum.', value: fmtNum(metrics.humiditeSol, 1, '%'), color: COLORS.green },
        { label: 'EC', value: fmtNum(metrics.soilEC, 2, ''), color: COLORS.gold },
      ],
      chartData: buildChartData(activeHistory.map((h) => h?.humiditeSol), metrics.humiditeSol),
    },
    {
      title: 'Lumiere',
      icon: <Sun size={20} color={COLORS.gold} />,
      color: COLORS.gold,
      metrics: [{ label: 'Int.', value: fmtLum(metrics.luminosite), color: COLORS.gold }],
      chartData: buildChartData(activeHistory.map((h) => h?.luminosite), metrics.luminosite),
    },
    hasAirQualityData
      ? {
          title: 'Qualite',
          icon: <Activity size={20} color="#6EE7B7" />,
          color: '#6EE7B7',
          metrics: [
            { label: 'CO2', value: fmtNum(co2Value, 0, ' ppm'), color: '#6EE7B7' },
            { label: 'Gaz', value: fmtNum(gasValue, 0, ' ppm'), color: COLORS.gold },
          ],
          chartData: buildChartData(
            activeHistory.map((h) => h?.gaz ?? h?.ppm ?? h?.qualiteAir),
            gasValue
          ),
        }
      : null,
  ].filter(Boolean);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-6 pt-6 pb-4">
          <View className="flex-row justify-between items-center mb-6">
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 bg-smartGold/10 rounded-xl items-center justify-center border border-smartGold/20">
                <Leaf size={22} color={COLORS.gold} />
              </View>
              <View>
                <Text className="text-smartText text-lg font-black uppercase tracking-tight">AgroMind</Text>
                <Text className="text-smartTextSub text-[10px] font-bold uppercase tracking-widest opacity-60">Tableau de bord</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-3">
              <Pill color={connected ? 'green' : 'danger'}>{connected ? 'En ligne' : 'Hors ligne'}</Pill>
              <TouchableOpacity onPress={logout} className="w-10 h-10 bg-smartText/5 rounded-full items-center justify-center border border-smartText/10">
                <LogOut size={18} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
          </View>

          <View className="flex-row gap-4 mb-6">
            <Card className="flex-1 p-5 relative overflow-hidden">
              <View className="pr-16">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[1px] mb-1">Meteo</Text>
                <Text className="text-smartText text-lg font-black">{fmtNum(farmWeather.temperature, 1, 'C')}</Text>
                <Text className="text-smartTextSub text-[10px] mt-1">{farmWeather.condition || '--'}</Text>
                <Text className="text-smartTextMuted text-[9px] mt-1">{`Humidite: ${fmtNum(farmWeather.humidity, 0, '%')}`}</Text>
              </View>
              <Wind size={32} color={COLORS.info} />
            </Card>
            <TouchableOpacity activeOpacity={0.9} onPress={openGlobalNodesModal} className="flex-1">
              <Card className="p-5 flex-row items-center justify-between">
                <View>
                  <Text className="text-smartTextSub text-[7px] font-black uppercase tracking-[1px] mb-1">Sante</Text>
                  <Text
                    className={`${!hasLiveHealthData ? 'text-base' : 'text-lg'} font-black ${!hasLiveHealthData ? 'text-smartTextMuted' : (health >= 80 ? 'text-smartGreen' : health >= 60 ? 'text-smartWarn' : 'text-smartDanger')}`}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {toUserStatusLabel(globalStatusLabel)}
                  </Text>
                  <Text className="text-smartTextSub text-[10px] mt-1">
                    {`${onlineZones.length}/${zones.length} noeuds actifs`}
                  </Text>
                </View>
                <View className="absolute right-3 top-1/2 -translate-y-6">
                  <ScoreRing value={hasLiveHealthData ? health : 0} size={38} stroke={4} />
                </View>
              </Card>
            </TouchableOpacity>
          </View>
          {!!error && (
            <View className="mb-4 px-3 py-2 rounded-xl border border-smartWarnBorder bg-smartWarnDim">
              <Text className="text-smartWarn text-[10px] font-semibold">{error}</Text>
            </View>
          )}
        </View>

        <View className="px-6 mb-8">
          <View className="mb-4 px-1">
            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px]">Carte de la ferme</Text>
          </View>
          <SchematicMap
            zones={zones}
            selectedId={selectedZoneId}
            onZoneClick={setSelectedZoneId}
          />
        </View>

        <View className="px-6 mb-10">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">
            {`Capteurs et analyses${activeZone?.name ? ` - ${String(activeZone.name).toUpperCase()}` : ''}`}
          </Text>
          {activeZone && !hasSelectedLiveData && (
            <View className="mb-4 px-3 py-2 rounded-xl border border-smartText/10 bg-smartText/5">
              <Text className="text-smartTextMuted text-[10px] font-semibold">
                Aucune donnee live pour cette zone.
              </Text>
            </View>
          )}
          <View className="flex-row flex-wrap justify-between">
            {summaryCards.map((card, i) => (
              <Card key={i} className="w-[48%] mb-4 p-0">
                <View className="p-4 border-b border-smartText/5">
                  <View className="flex-row justify-between items-center mb-4">
                    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-tight">{card.title}</Text>
                    {card.icon}
                  </View>
                  <View className="flex-row flex-wrap gap-x-4 gap-y-2">
                    {card.metrics.map((m, j) => (
                      <View key={j}>
                        <Text className="text-smartTextMuted text-[9px] uppercase font-bold">{m.label}</Text>
                        <Text className="text-lg font-black" style={{ color: m.color }}>{m.value}</Text>
                      </View>
                    ))}
                  </View>
                </View>
                <View className="h-24 pt-2">
                  {card.chartData.length > 0 ? (
                    <LineChart
                      data={card.chartData}
                      width={width * 0.4}
                      height={80}
                      color={card.color}
                      thickness={2}
                      hideDataPoints
                      hideAxesAndRules
                      hideYAxisText
                      xAxisThickness={0}
                      yAxisThickness={0}
                      areaChart
                      startFillColor={card.color}
                      startOpacity={0.15}
                      endFillColor={card.color}
                      endOpacity={0.01}
                      curved
                    />
                  ) : (
                    <View className="h-20 items-center justify-center">
                      <Text className="text-smartTextMuted text-[10px] font-semibold">Aucune donnee</Text>
                    </View>
                  )}
                </View>
              </Card>
            ))}
          </View>
        </View>

      </ScrollView>

      <Modal
        visible={nodesModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNodesModalVisible(false)}
      >
        <View className="flex-1 bg-black/60 px-5 justify-center">
          <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 max-h-[75%]">
            <View className="flex-row justify-between items-center mb-3">
              <Text className="text-smartText text-base font-black uppercase">Etat des noeuds</Text>
              <TouchableOpacity onPress={() => setNodesModalVisible(false)} className="px-3 py-1 rounded-full border border-smartText/20">
                <Text className="text-smartTextSub text-xs font-bold">Fermer</Text>
              </TouchableOpacity>
            </View>

            {nodesLoading ? (
              <View className="py-8 items-center">
                <ActivityIndicator size="small" color={COLORS.gold} />
                <Text className="text-smartTextSub text-xs mt-2">Chargement...</Text>
              </View>
            ) : nodesError ? (
              <Text className="text-smartDanger text-xs">{nodesError}</Text>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View className="mb-3 p-3 rounded-xl bg-smartDark border border-smartText/10">
                  <Text className="text-smartTextSub text-[11px]">
                    {`Total: ${nodesSummary?.total_nodes ?? 0} | En ligne: ${nodesSummary?.online_nodes ?? 0} | Hors ligne: ${nodesSummary?.offline_nodes ?? 0}`}
                  </Text>
                  <Text className="text-smartTextSub text-[11px] mt-1">
                    {`Problemes techniques: ${nodesSummary?.technical_issues ?? 0}`}
                  </Text>
                </View>

                {(nodesSummary?.items || []).map((node) => {
                  const statusRaw = String(node?.status || '').toLowerCase();
                  const isOffline = !node?.is_online;
                  const isError = statusRaw === 'error' || statusRaw === 'inactive';
                  const needMaintenance = isOffline || isError;
                  const stateLabel = isOffline ? 'HORS LIGNE' : (isError ? 'ERREUR' : 'OK');
                  const stateColor = isOffline ? 'text-smartTextMuted' : (isError ? 'text-smartDanger' : 'text-smartGreen');

                  return (
                    <View key={node.node_id} className="mb-2 p-3 rounded-xl border border-smartText/10 bg-smartDark">
                      <View className="flex-row justify-between items-center">
                        <Text className="text-smartText font-bold text-sm">{node.name || node.node_id}</Text>
                        <Text className={`text-[11px] font-black ${stateColor}`}>{stateLabel}</Text>
                      </View>
                      <Text className="text-smartTextSub text-[11px] mt-1">{`Zone: ${node.zone_name || node.zone_id}`}</Text>
                      <Text className="text-smartTextSub text-[11px]">{`Derniere vue: ${node.last_seen ? new Date(node.last_seen).toLocaleString('fr-FR') : 'Jamais'}`}</Text>
                      <Text className={`text-[11px] font-bold mt-1 ${needMaintenance ? 'text-smartWarn' : 'text-smartGreen'}`}>
                        {needMaintenance ? 'Maintenance recommandee' : 'Aucune maintenance requise'}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}


