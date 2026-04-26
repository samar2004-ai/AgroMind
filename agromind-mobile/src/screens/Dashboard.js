import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLiveData } from '../hooks/useLiveData';
import { useAIAnalysis, ML_STATUS_STYLE, CRITICALITY_COLORS } from '../hooks/useAIAnalysis';
import { computeHealthScore } from '../utils/sensorHelpers';
import { COLORS } from '../utils/constants';
import SchematicMap from '../components/SchematicMap';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { BlurView } from 'expo-blur';
import { Bell, Droplets, Thermometer, Sun, Wind, Activity, LogOut, Cloud, Zap } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Path } from 'react-native-svg';

const { width } = Dimensions.get('window');

const Leaf = ({ size, color }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <Path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 9.8a7 7 0 0 1-9 8.2z" />
    <Path d="M11 20v-5a4 4 0 0 1 4-4h5" />
  </Svg>
);


const Pill = ({ color = "green", children }) => {
  const styles = {
    green:  'bg-smartGreenDim border-smartGreenBorder text-smartGreen',
    warn:   'bg-smartWarnDim border-smartWarnBorder text-smartWarn',
    danger: 'bg-smartDangerDim border-smartDangerBorder text-smartDanger',
    info:   'bg-blue-500/10 border-blue-500/20 text-blue-400',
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

const ScoreRing = ({ value, size = 60, stroke = 6 }) => {
  const radius = (size - stroke) / 2;
  const circum = 2 * Math.PI * radius;
  const progress = circum - (value / 100) * circum;
  const color = value >= 80 ? COLORS.green : value >= 60 ? COLORS.warn : COLORS.danger;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size/2} cy={size/2} r={radius} stroke="rgba(255,255,255,0.05)" strokeWidth={stroke} fill="none" />
        <Circle 
          cx={size/2} cy={size/2} r={radius} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${circum} ${circum}`}
          strokeDashoffset={progress}
          strokeLinecap="round"
        />
      </Svg>
      <View style={{ position: 'absolute' }}>
        <Text style={{ color, fontSize: size/4, fontWeight: '900' }}>{value}%</Text>
      </View>
    </View>
  );
};

export default function Dashboard({ onEnterFarmerMode }) {
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const { user, logout } = useAuth();
  const { history, current, zones, alerts, connected } = useLiveData();
  const [useDemoData, setUseDemoData] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const v = await AsyncStorage.getItem('@useDemoData');
        if (v !== null) setUseDemoData(v === 'true');
      } catch (e) {
        // ignore
      }
    })();
  }, []);
  
  const health = useMemo(() => computeHealthScore(current, zones), [current, zones]);
  const activeZone = zones.find((z) => String(z.id) === String(selectedZoneId)) || zones[0];
  const { analysis: aiAnalysis, loading: aiLoading } = useAIAnalysis(activeZone?.id);
  const zoneData = activeZone?.capteurs ?? {};

  const metrics = {
    temperature: zoneData.temperature ?? current?.temperature ?? (useDemoData ? 28.4 : null),
    humiditeAir: zoneData.humiditeAir ?? current?.humiditeAir ?? (useDemoData ? 62 : null),
    humiditeSol: zoneData.humiditeSol ?? current?.humiditeSol ?? (useDemoData ? 41 : null),
    soilTemperature: zoneData.soilTemperature ?? current?.soilTemperature ?? (useDemoData ? 22 : null),
    soilEC: zoneData.soilEC ?? current?.soilEC ?? (useDemoData ? 1.15 : null),
    luminosite: zoneData.luminosite ?? current?.luminosite ?? (useDemoData ? 34500 : null),
    ppm: zoneData.ppm ?? current?.ppm ?? (useDemoData ? 16 : null),
    airQuality: zoneData.qualiteAir ?? current?.airQuality ?? (useDemoData ? 405 : null),
  };

  const fmtNum = (v, decimals = 0, suffix = '') => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    if (Number.isNaN(n)) return '—';
    return `${n.toFixed(decimals)}${suffix}`;
  };

  const fmtLum = (v) => {
    if (v === null || v === undefined) return '—';
    const n = Number(v);
    if (Number.isNaN(n)) return '—';
    return `${(n/1000).toFixed(1)}k`;
  };

  const activeHistory = history.filter(h => (selectedZoneId ? String(h.zoneId) === String(selectedZoneId) : true));

  const summaryCards = [
    { 
      title: 'Climat', 
      icon: <Wind size={20} color={COLORS.info} />, 
      color: COLORS.info,
      metrics: [
        { label: 'Air', value: fmtNum(metrics.temperature, 1, '°C'), color: COLORS.warn },
        { label: 'Hum.', value: fmtNum(metrics.humiditeAir, 0, '%'), color: COLORS.info }
      ],
      chartData: activeHistory.map(h => ({ value: h.temperature }))
    },
    { 
      title: 'Sol', 
      icon: <Droplets size={20} color={COLORS.green} />, 
      color: COLORS.green,
      metrics: [
        { label: 'Hum.', value: fmtNum(metrics.humiditeSol, 1, '%'), color: COLORS.green },
        { label: 'EC', value: fmtNum(metrics.soilEC, 2, ''), color: COLORS.gold }
      ],
      chartData: activeHistory.map(h => ({ value: h.humiditeSol }))
    },
    { 
      title: 'Lumière', 
      icon: <Sun size={20} color={COLORS.gold} />, 
      color: COLORS.gold,
      metrics: [
        { label: 'Int.', value: fmtLum(metrics.luminosite), color: COLORS.gold }
      ],
      chartData: activeHistory.map(h => ({ value: h.luminosite / 1000 }))
    },
    { 
      title: 'Qualité', 
      icon: <Activity size={20} color="#6EE7B7" />, 
      color: "#6EE7B7",
      metrics: [
        { label: 'CO2', value: fmtNum(metrics.airQuality, 0, ''), color: "#6EE7B7" },
        { label: 'Gaz', value: fmtNum(metrics.ppm, 0, ''), color: COLORS.green }
      ],
      chartData: activeHistory.map(h => ({ value: h.ppm }))
    },
  ];

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        
        {/* Header Section with Blur Background */}
        <View className="px-6 pt-6 pb-4">
          <View className="flex-row justify-between items-center mb-6">
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 bg-smartGold/10 rounded-xl items-center justify-center border border-smartGold/20">
                <Leaf size={22} color={COLORS.gold} />
              </View>
              <View>
                <Text className="text-smartText text-lg font-black uppercase tracking-tight">AgroMind</Text>
                <Text className="text-smartTextSub text-[10px] font-bold uppercase tracking-widest opacity-60">Dashboard</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-3">
              <TouchableOpacity 
                onPress={onEnterFarmerMode}
                className="bg-smartGreenDim px-3 py-1.5 rounded-full border border-smartGreenBorder mr-1"
              >
                <Text className="text-smartGreen font-bold text-[9px] uppercase">Terrain</Text>
              </TouchableOpacity>
              <Pill color={connected ? 'green' : 'danger'}>{connected ? 'LIVE' : 'OFF'}</Pill>
              <TouchableOpacity onPress={logout} className="w-10 h-10 bg-smartText/5 rounded-full items-center justify-center border border-smartText/10">
                <LogOut size={18} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Top Row Cards */}
          <View className="flex-row gap-4 mb-6">
             <Card className="flex-1 p-5 flex-row items-center justify-between">
                <View>
                  <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[1px] mb-1">Météo</Text>
                  <Text className="text-smartText text-2xl font-black">{fmtNum(metrics.temperature, 1, '°C')}</Text>
                  <Text className="text-smartTextSub text-[10px] mt-1">Ensoleillé</Text>
                </View>
                <Sun size={32} color={COLORS.gold} />
             </Card>
             <Card className="flex-1 p-5 flex-row items-center justify-between">
                <View>
                  <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[1px] mb-1">Santé</Text>
                  <Text className={`text-2xl font-black ${health >= 80 ? 'text-smartGreen' : health >= 60 ? 'text-smartWarn' : 'text-smartDanger'}`}>
                    {health >= 80 ? 'Stable' : 'Alerte'}
                  </Text>
                </View>
                <ScoreRing value={health} size={48} stroke={4} />
             </Card>
          </View>
        </View>

        {/* Map Section */}
        <View className="px-6 mb-8">
          <View className="flex-row justify-between items-center mb-4 px-1">
             <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px]">Carte de la ferme</Text>
             <View className="flex-row gap-2">
                {zones.map(z => (
                  <TouchableOpacity 
                    key={z.id}
                    onPress={() => setSelectedZoneId(z.id)}
                    className={`px-3 py-1 rounded-full border ${selectedZoneId === z.id ? 'bg-smartGold/10 border-smartGold' : 'bg-smartText/5 border-transparent'}`}
                  >
                    <Text className={`text-[10px] font-bold ${selectedZoneId === z.id ? 'text-smartGold' : 'text-smartTextMuted'}`}>
                      {z.name || `Z${z.id}`}
                    </Text>
                  </TouchableOpacity>
                ))}
             </View>
          </View>
          <SchematicMap 
            zones={zones} 
            selectedId={selectedZoneId} 
            onZoneClick={setSelectedZoneId} 
          />
        </View>

        {/* Summary Grid with Mini Charts */}
        <View className="px-6 mb-10">
           <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Capteurs et Analyses</Text>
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
                     <LineChart
                        data={card.chartData.length > 0 ? card.chartData : [{value: 0}]}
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
                  </View>
               </Card>
             ))}
           </View>
        </View>
        {/* AI Farmer Recommendations Panel */}
        <View className="mx-6 mb-10">
          <View className="flex-row items-center gap-3 mb-4">
            <Zap size={18} color={COLORS.gold} />
            <Text className="text-smartText font-black text-lg">AI Farmer</Text>
            {aiAnalysis?.ml_analysis && (() => {
              const st = ML_STATUS_STYLE[aiAnalysis.ml_analysis.status] || ML_STATUS_STYLE.NORMAL;
              return (
                <View className={`ml-auto px-3 py-1 rounded-full border ${st.badge}`}>
                  <Text className={`text-[10px] font-black ${st.text}`}>{st.label}</Text>
                </View>
              );
            })()}
          </View>

          {aiLoading && !aiAnalysis && (
            <View className="bg-smartCard p-4 rounded-3xl border border-smartCardBorder items-center">
              <Text className="text-smartTextSub text-xs font-bold">⏳ Analyse IA en cours...</Text>
            </View>
          )}

          {aiAnalysis?.ml_analysis?.anomaly_detected && (
            <View className="bg-smartDangerDim border border-smartDangerBorder p-3 rounded-2xl mb-3">
              <Text className="text-smartDanger text-xs font-bold">⚠️ Anomalie capteur détectée — vérifiez votre matériel</Text>
            </View>
          )}

          {aiAnalysis?.rules_recommendations?.length > 0 ? (
            aiAnalysis.rules_recommendations.map((rec, i) => {
              const c = CRITICALITY_COLORS[rec.criticality] || CRITICALITY_COLORS.low;
              return (
                <View key={i} className={`p-4 rounded-3xl border mb-3 ${c.bg} ${c.border}`}>
                  <Text style={{ fontSize: 20 }}>{c.icon}</Text>
                  <Text className={`font-black text-sm mt-1 ${c.text}`}>{rec.action}</Text>
                  <Text className="text-smartTextSub text-[10px] mt-1 uppercase font-bold opacity-70">{rec.parameter} — {rec.issue}</Text>
                </View>
              );
            })
          ) : aiAnalysis?.status === 'success' ? (
            <View className="bg-smartGreenDim border border-smartGreenBorder p-4 rounded-3xl items-center">
              <Text className="text-smartGreen font-black text-sm">✅ Toutes les valeurs sont normales</Text>
              <Text className="text-smartTextSub text-xs mt-1">Aucune action requise pour cette zone.</Text>
            </View>
          ) : aiAnalysis?.status === 'no_data' ? (
            <View className="bg-smartCard border border-dashed border-smartCardBorder p-4 rounded-3xl items-center">
              <Text className="text-smartTextSub text-xs font-bold">📡 Aucune donnée capteur pour cette zone</Text>
            </View>
          ) : null}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

