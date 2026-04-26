import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import { AlertCircle, AlertTriangle, Info, CheckCircle2, ChevronRight, Zap } from 'lucide-react-native';
import Card from '../components/Card';

const FilterChip = ({ label, count, selected, onPress, color }) => (
  <TouchableOpacity 
    onPress={onPress}
    className={`px-4 py-2 rounded-full border mr-2 mb-2 flex-row items-center ${selected ? 'bg-smartGold/20 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
  >
    <Text className={`text-xs font-bold ${selected ? 'text-smartGold' : 'text-smartTextSub'}`}>{label}</Text>
    {count > 0 && (
      <View className="ml-2 bg-smartText/10 px-2 rounded-full">
        <Text className="text-[10px] font-black text-smartGold">{count}</Text>
      </View>
    )}
  </TouchableOpacity>
);

const AlertItem = ({ alert }) => {
  const config = {
    danger:  { icon: <AlertCircle size={24} color={COLORS.danger} />, bg: 'bg-smartDangerDim', border: 'border-smartDangerBorder', label: 'CRITIQUE', color: COLORS.danger },
    warning: { icon: <AlertTriangle size={24} color={COLORS.warn} />, bg: 'bg-smartWarnDim', border: 'border-smartWarnBorder', label: 'ATTENTION', color: COLORS.warn },
    info:    { icon: <Info size={24} color={COLORS.info} />, bg: 'bg-blue-500/10', border: 'border-blue-500/20', label: 'INFO', color: COLORS.info },
  }[alert.type] || { icon: <CheckCircle2 size={24} color={COLORS.green} />, bg: 'bg-smartGreenDim', border: 'border-smartGreenBorder', label: 'OK', color: COLORS.green };

  return (
    <View className={`p-5 rounded-3xl border mb-4 flex-row items-center ${config.bg} ${config.border}`}>
      <View className="mr-4">
        {config.icon}
      </View>
      <View className="flex-1">
        <Text className="text-smartText font-bold text-sm leading-5">{alert.msg || alert.message || 'Alerte'}</Text>
        <Text className="text-smartTextSub text-[10px] mt-1 font-bold uppercase opacity-60">
          {alert.zone || 'SystÃ¨me'} â€¢ {alert.time || 'Ã€ l\'instant'}
        </Text>
      </View>
      <View className="bg-white/5 px-3 py-1 rounded-full border border-white/10">
        <Text style={{ color: config.color, fontSize: 9, fontWeight: '900' }}>{config.label}</Text>
      </View>
    </View>
  );
};

export default function Alerts() {
  const { alerts } = useLiveData();
  const [filter, setFilter] = useState('all');

  const counts = useMemo(() => ({
    all: alerts.length,
    danger: alerts.filter(a => a.type === 'danger').length,
    warning: alerts.filter(a => a.type === 'warning').length,
    info: alerts.filter(a => a.type === 'info').length,
  }), [alerts]);

  const filteredAlerts = filter === 'all' ? alerts : alerts.filter(a => a.type === filter);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Centre de contrÃ´le</Text>
          <Text className="text-smartText text-3xl font-black">Alertes & Conseils</Text>
          <Text className="text-smartTextSub text-xs mt-1">Actions recommandÃ©es pour vos cultures</Text>
        </View>

        {/* Stats Row */}
        <View className="flex-row gap-3 mb-8">
           <View className="flex-1 bg-smartCard p-4 rounded-3xl border border-smartCardBorder">
              <Text className="text-smartDanger text-2xl font-black">{counts.danger}</Text>
              <Text className="text-smartTextSub text-[9px] font-bold uppercase mt-1">Critiques</Text>
           </View>
           <View className="flex-1 bg-smartCard p-4 rounded-3xl border border-smartCardBorder">
              <Text className="text-smartWarn text-2xl font-black">{counts.warning}</Text>
              <Text className="text-smartTextSub text-[9px] font-bold uppercase mt-1">Attentions</Text>
           </View>
           <View className="flex-1 bg-smartCard p-4 rounded-3xl border border-smartCardBorder">
              <Text className="text-smartGreen text-2xl font-black">{counts.all - counts.danger - counts.warning}</Text>
              <Text className="text-smartTextSub text-[9px] font-bold uppercase mt-1">Normales</Text>
           </View>
        </View>

        {/* Filters */}
        <View className="flex-row flex-wrap mb-6">
          <FilterChip label="Toutes" count={counts.all} selected={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label="Critiques" count={counts.danger} selected={filter === 'danger'} onPress={() => setFilter('danger')} />
          <FilterChip label="Attention" count={counts.warning} selected={filter === 'warning'} onPress={() => setFilter('warning')} />
        </View>

        {/* Alerts List */}
        <View className="pb-10">
          {filteredAlerts.length === 0 ? (
            <View className="items-center justify-center py-20 bg-smartCard/30 rounded-[40px] border border-dashed border-smartCardBorder">
              <CheckCircle2 size={48} color={COLORS.green} className="opacity-20 mb-4" />
              <Text className="text-smartText font-black text-lg">Tout va bien !</Text>
              <Text className="text-smartTextSub text-xs text-center mt-2 px-10">Aucune alerte dÃ©tectÃ©e dans vos zones pour le moment.</Text>
            </View>
          ) : (
            filteredAlerts.map((alert, i) => <AlertItem key={i} alert={alert} />)
          )}
        </View>

        {/* AI Recommendations Section (Mocked like web) */}
        <View className="mb-10">
           <View className="flex-row items-center gap-2 mb-4">
              <Zap size={18} color={COLORS.gold} />
              <Text className="text-smartText font-black text-lg">Conseils IA</Text>
           </View>
           <Card className="p-5 bg-smartGold/5 border-smartGold/20">
              <Text className="text-smartGold text-xs font-black uppercase mb-2">Optimisation de l'arrosage</Text>
              <Text className="text-smartText text-sm leading-5">
                La tempÃ©rature au sol est Ã©levÃ©e en Zone A. Une surveillance accrue de l'humiditÃ© des racines est recommandÃ©e pour les prochaines heures.
              </Text>
           </Card>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

