import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import Card from '../components/Card';
import { LineChart } from 'react-native-gifted-charts';
import { FileText, Calendar, TrendingUp, Download, ChevronDown } from 'lucide-react-native';

const { width } = Dimensions.get('window');

const StatRow = ({ label, value, unit, color }) => (
  <View className="flex-row justify-between items-center py-3 border-b border-smartText/5">
    <Text className="text-smartTextSub text-xs font-bold">{label}</Text>
    <View className="flex-row items-baseline">
      <Text className="text-smartText font-black text-base mr-1">{value}</Text>
      <Text className="text-smartTextMuted text-[10px] font-bold">{unit}</Text>
    </View>
  </View>
);

export default function Reports() {
  const { history } = useLiveData();
  const [activeMetric, setActiveMetric] = useState('temperature');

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

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Analytique</Text>
          <Text className="text-smartText text-3xl font-black">Rapports & Historique</Text>
          <Text className="text-smartTextSub text-xs mt-1">Analyse approfondie des données de la ferme</Text>
        </View>

        {/* Date Selector (Mock) */}
        <TouchableOpacity className="bg-smartCard p-4 rounded-2xl border border-smartCardBorder mb-8 flex-row justify-between items-center">
           <View className="flex-row items-center gap-3">
              <Calendar size={18} color={COLORS.gold} />
              <Text className="text-smartText font-bold text-sm">Aujourd'hui, 23 Avril 2026</Text>
           </View>
           <ChevronDown size={18} color={COLORS.textSub} />
        </TouchableOpacity>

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

        {/* Big Detailed Chart */}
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

        {/* Stats Summary Table */}
        <View className="mb-10">
           <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Résumé des mesures</Text>
           <Card className="px-5">
              <StatRow label="Moyenne Température" value="26.4" unit="°C" color={COLORS.warn} />
              <StatRow label="Moyenne Humidité Sol" value="42" unit="%" color={COLORS.green} />
              <StatRow label="Pic Luminosité" value="48.2" unit="klux" color={COLORS.gold} />
              <StatRow label="Stabilité Qualité Air" value="98" unit="%" color="#6EE7B7" />
           </Card>
        </View>

        {/* Export Action */}
        <TouchableOpacity className="bg-smartGold py-5 rounded-[24px] items-center flex-row justify-center mb-20 shadow-lg shadow-smartGold/20">
          <Download size={20} color="#050B07" />
          <Text className="text-smartDark font-black text-base uppercase tracking-widest ml-3">Exporter le Rapport (PDF)</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}
