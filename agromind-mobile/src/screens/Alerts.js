import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import { cleanBrokenText } from '../utils/textClean';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react-native';

const FilterChip = ({ label, count, selected, onPress }) => (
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
  const type = String(alert?.type || 'info').toLowerCase();
  const config = {
    danger: {
      icon: <AlertCircle size={24} color={COLORS.danger} />,
      bg: 'bg-smartDangerDim',
      border: 'border-smartDangerBorder',
      label: 'CRITIQUE',
      color: COLORS.danger,
    },
    warning: {
      icon: <AlertTriangle size={24} color={COLORS.warn} />,
      bg: 'bg-smartWarnDim',
      border: 'border-smartWarnBorder',
      label: 'ATTENTION',
      color: COLORS.warn,
    },
    info: {
      icon: <Info size={24} color={COLORS.info} />,
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/20',
      label: 'INFO',
      color: COLORS.info,
    },
  }[type] || {
    icon: <Info size={24} color={COLORS.info} />,
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    label: 'INFO',
    color: COLORS.info,
  };

  const zone = cleanBrokenText(alert?.zone || (alert?.zoneId ? `Zone ${alert.zoneId}` : 'Systeme'));
  const time =
    alert?.time ||
    (alert?.createdAt
      ? new Date(alert.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : '--:--');

  return (
    <View className={`p-5 rounded-3xl border mb-4 flex-row items-center ${config.bg} ${config.border}`}>
      <View className="mr-4">{config.icon}</View>
      <View className="flex-1">
        <Text className="text-smartText font-bold text-sm leading-5">{cleanBrokenText(alert?.msg || 'Alerte')}</Text>
        <Text className="text-smartTextSub text-[10px] mt-1 font-bold uppercase opacity-60">
          {zone} | {time}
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

  const counts = useMemo(
    () => ({
      all: alerts.length,
      danger: alerts.filter((a) => a.type === 'danger').length,
      warning: alerts.filter((a) => a.type === 'warning').length,
      info: alerts.filter((a) => a.type === 'info').length,
    }),
    [alerts]
  );

  const filteredAlerts = filter === 'all' ? alerts : alerts.filter((a) => a.type === filter);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Suivi</Text>
          <Text className="text-smartText text-3xl font-black">Alertes</Text>
          <Text className="text-smartTextSub text-xs mt-1">Alertes actives recues depuis le backend</Text>
        </View>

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
            <Text className="text-smartTextSub text-[9px] font-bold uppercase mt-1">Infos</Text>
          </View>
        </View>

        <View className="flex-row flex-wrap mb-6">
          <FilterChip label="Toutes" count={counts.all} selected={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label="Critiques" count={counts.danger} selected={filter === 'danger'} onPress={() => setFilter('danger')} />
          <FilterChip label="Attention" count={counts.warning} selected={filter === 'warning'} onPress={() => setFilter('warning')} />
          <FilterChip label="Infos" count={counts.info} selected={filter === 'info'} onPress={() => setFilter('info')} />
        </View>

        <View className="pb-10">
          {filteredAlerts.length === 0 ? (
            <View className="items-center justify-center py-20 bg-smartCard/30 rounded-[40px] border border-dashed border-smartCardBorder">
              <CheckCircle2 size={48} color={COLORS.green} className="opacity-20 mb-4" />
              <Text className="text-smartText font-black text-lg">Aucune alerte active</Text>
              <Text className="text-smartTextSub text-xs text-center mt-2 px-10">Toutes les zones sont stables pour le moment.</Text>
            </View>
          ) : (
            filteredAlerts.map((alert) => <AlertItem key={String(alert.id || `${alert.zoneId}-${alert.msg}`)} alert={alert} />)
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
