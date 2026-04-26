import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../utils/constants';
import { useLiveData } from '../hooks/useLiveData';
import { computeHealthScore } from '../utils/sensorHelpers';
import { ArrowLeft, CheckCircle2, AlertTriangle, AlertCircle, Thermometer, Droplets, Sun, Activity } from 'lucide-react-native';

const { width } = Dimensions.get('window');

const StatusCard = ({ label, value, unit, icon, color, status }) => (
  <View className={`bg-smartDark border-2 p-6 rounded-[32px] mb-4`} style={{ borderColor: `${color}40` }}>
    <View className="flex-row items-center gap-2 mb-2">
      {icon}
      <Text className="text-smartTextMuted text-sm font-bold uppercase">{label}</Text>
    </View>
    <View className="flex-row items-baseline">
      <Text className="text-5xl font-black" style={{ color }}>{value}</Text>
      <Text className="text-xl font-bold ml-1" style={{ color, opacity: 0.8 }}>{unit}</Text>
    </View>
    <View className="flex-row items-center mt-4">
      {status === 'normal' ? <CheckCircle2 size={16} color={COLORS.green} /> : <AlertTriangle size={16} color={color} />}
      <Text className="text-xs font-black uppercase ml-2" style={{ color: status === 'normal' ? COLORS.green : color }}>
        {status === 'normal' ? 'Normal' : 'Attention'}
      </Text>
    </View>
  </View>
);

const ZonePill = ({ zone }) => {
  const color = zone.status === 'danger' ? COLORS.danger : zone.status === 'warning' ? COLORS.warn : COLORS.green;
  return (
    <View className="bg-smartDark border-2 p-5 rounded-[28px] mb-4 items-center" style={{ borderColor: `${color}50`, width: (width - 60) / 2 }}>
      <Text className="text-3xl mb-2">🌿</Text>
      <Text className="text-smartText font-black text-sm uppercase">{zone.name || 'Zone'}</Text>
      <View className="mt-3 flex-row items-center">
         {zone.status === 'danger' ? <AlertCircle size={18} color={COLORS.danger} /> : zone.status === 'warning' ? <AlertTriangle size={18} color={COLORS.warn} /> : <CheckCircle2 size={18} color={COLORS.green} />}
         <Text className="text-xs font-black uppercase ml-2" style={{ color }}>{zone.status || 'OK'}</Text>
      </View>
    </View>
  );
};

export default function FarmerMode({ onExit }) {
  const { current, zones } = useLiveData();
  const health = computeHealthScore(current, zones);
  const healthColor = health >= 80 ? COLORS.green : health >= 60 ? COLORS.warn : COLORS.danger;

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1, backgroundColor: '#0E1A0B' }}>
      <View className="px-6 py-6 flex-row justify-between items-center border-b border-white/5 bg-[#0E1A0B]">
        <View>
          <Text className="text-smartGreen text-[10px] font-black uppercase tracking-[4px]">Mode Terrain</Text>
          <Text className="text-white text-2xl font-black">Surveillance Live</Text>
        </View>
        <TouchableOpacity onPress={onExit} className="bg-smartGreenDim px-5 py-3 rounded-2xl border border-smartGreenBorder">
           <Text className="text-smartGreen font-black text-xs uppercase">Quitter</Text>
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        {/* Big Health Gauge */}
        <View className="bg-smartDark border-2 rounded-[40px] p-8 items-center mb-8" style={{ borderColor: `${healthColor}40`, shadowColor: healthColor, shadowOpacity: 0.1, shadowRadius: 20 }}>
           <Text className="text-7xl font-black" style={{ color: healthColor }}>{health}</Text>
           <Text className="text-smartGreen text-lg font-bold mt-2">/ 100 - {health >= 80 ? 'Stable' : 'Vigilance'}</Text>
           <View className="w-full h-3 bg-white/5 rounded-full mt-6 overflow-hidden">
              <View className="h-full rounded-full" style={{ width: `${health}%`, backgroundColor: healthColor }} />
           </View>
        </View>

        {/* Zones Grid */}
        <Text className="text-smartGreen text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">État des Zones</Text>
        <View className="flex-row flex-wrap justify-between mb-6">
           {zones.map(z => <ZonePill key={z.id} zone={z} />)}
        </View>

        {/* Metrics Grid */}
        <Text className="text-smartGreen text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Mesures Capteurs</Text>
        <View className="pb-20">
          <StatusCard 
            label="Temp. Air" 
            value={current?.temperature?.toFixed(1) || '24.2'} 
            unit="°C" 
            icon={<Thermometer size={20} color={COLORS.warn} />} 
            color={COLORS.warn} 
            status={current?.temperature > 30 ? 'warn' : 'normal'}
          />
          <StatusCard 
            label="Humidité Sol" 
            value={current?.humiditeSol?.toFixed(0) || '45'} 
            unit="%" 
            icon={<Droplets size={20} color={COLORS.green} />} 
            color={COLORS.green} 
            status="normal"
          />
          <StatusCard 
            label="Luminosité" 
            value={(current?.luminosite / 1000)?.toFixed(1) || '32.1'} 
            unit="klux" 
            icon={<Sun size={20} color={COLORS.gold} />} 
            color={COLORS.gold} 
            status="normal"
          />
          <StatusCard 
            label="Qualité Air" 
            value={current?.ppm?.toFixed(0) || '14'} 
            unit="ppm" 
            icon={<Activity size={20} color="#6EE7B7" />} 
            color="#6EE7B7" 
            status="normal"
          />
        </View>
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 py-4 bg-[#0E1A0B] border-t border-white/5 items-center">
         <Text className="text-smartGreen/40 text-[9px] font-bold uppercase tracking-widest">Mise à jour en temps réel • AgroMind IoT</Text>
      </View>
    </SafeAreaView>
  );
}
