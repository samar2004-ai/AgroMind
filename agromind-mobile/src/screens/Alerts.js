/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Alerts.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveData } from '../hooks/useLiveData';
import { COLORS } from '../utils/constants';
import { cleanBrokenText } from '../utils/textClean';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react-native';
import api from '../api/api';

const ISSUE_LABELS_FR = {
  'too high': 'Trop eleve',
  'too low': 'Trop bas',
  'poor quality': 'Qualite degradee',
  high: 'Trop eleve',
  low: 'Trop bas',
};

// JURY-FUNC: Transforme/formate les donnees pour: issue label.
const issueLabelFr = (value) => {
  const raw = cleanBrokenText(value || '').trim();
  const key = raw.toLowerCase();
  return ISSUE_LABELS_FR[key] || raw || 'A verifier';
};

// JURY-FUNC: Transforme/formate les donnees pour: parameter label.
const parameterLabelFr = (value) => {
  const parameter = cleanBrokenText(value || 'Parametre');
  const p = String(parameter || '').toLowerCase();
  if (p.includes('soiltemperature') || (p.includes('temperature') && (p.includes('soil') || p.includes('sol')))) return 'Temperature du sol';
  if (p.includes('temperature')) return 'Temperature';
  if (p.includes('soilhumidity') || ((p.includes('humidity') || p.includes('humidite')) && (p.includes('soil') || p.includes('sol')))) return 'Humidite du sol';
  if (p.includes('humidity') || p.includes('humidite')) return 'Humidite de l air';
  if (p.includes('soilec') || p.includes('soil ec') || p === 'ec') return 'Salinite (EC)';
  if (p.includes('light')) return 'Lumiere';
  if (p.includes('ppm') || p.includes('airquality')) return 'Qualite de l air';
  return parameter || 'Parametre';
};

// JURY-FUNC: Orchestre la logique metier pour: filter chip.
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

// JURY-FUNC: Orchestre la logique metier pour: alert item.
const AlertItem = ({ alert, analysisByZone }) => {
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
  const zoneId = alert?.zoneId ?? alert?.zone_id ?? null;
  const analysis = zoneId != null ? analysisByZone[String(zoneId)] : null;
  const parameter = parameterLabelFr(alert?.parameter || '');
  const issue = issueLabelFr(alert?.issue || '');
  const recommendation = cleanBrokenText(alert?.recommendedAction || alert?.action || 'Verifier la zone');

  // JURY-FUNC: Orchestre la logique metier pour: data key.
  const dataKey = (() => {
    const p = String(parameter || '').toLowerCase();
    if (p.includes('soiltemperature') || (p.includes('temperature') && p.includes('sol'))) return 'soilTemperature';
    if (p.includes('temperature')) return 'temperature';
    if (p.includes('soilhumidity') || (p.includes('humidity') && p.includes('sol'))) return 'soilHumidity';
    if (p.includes('humidity')) return 'humidity';
    if (p.includes('soilec') || p.includes('soil ec') || p === 'ec') return 'soilEC';
    if (p.includes('light')) return 'light';
    if (p.includes('ppm') || p.includes('airquality')) return 'ppm';
    return null;
  })();
  const unit = dataKey === 'temperature' || dataKey === 'soilTemperature'
    ? 'Â°C'
    : dataKey === 'humidity' || dataKey === 'soilHumidity'
    ? '%'
    : dataKey === 'soilEC'
    ? 'mS/cm'
    : dataKey === 'light'
    ? 'lux'
    : dataKey === 'ppm'
    ? 'ppm'
    : '';

  const liveValue = dataKey && analysis?.data && Number.isFinite(Number(analysis.data[dataKey]))
    ? `${Number(analysis.data[dataKey]).toFixed(1)}${unit ? ` ${unit}` : ''}`
    : null;
  const t = dataKey && analysis?.thresholds ? analysis.thresholds[dataKey] : null;
  const liveThreshold = t ? `${t.min != null ? Number(t.min).toFixed(1) : '--'} - ${t.max != null ? Number(t.max).toFixed(1) : '--'}${unit ? ` ${unit}` : ''}` : null;
  const confidence = null;
  const urgency = type === 'danger' ? 'A faire maintenant' : type === 'warning' ? "A faire aujourd'hui" : 'Surveiller';
  // JURY-FUNC: Orchestre la logique metier pour: alert sentence.
  const alertSentence = (() => {
    const i = String(issue || '').toLowerCase();
    const p = parameter || 'Parametre';
    if (i.includes('trop eleve')) return `${p} au-dessus du seuil recommande.`;
    if (i.includes('trop bas')) return `${p} en dessous du seuil recommande.`;
    if (i.includes('qualite degradee')) return `${p} hors plage acceptable.`;
    return cleanBrokenText(alert?.msg || issue || 'Alerte detectee');
  })();
  const time =
    alert?.time ||
    (alert?.createdAt
      ? new Date(alert.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : '--:--');

  return (
    <View className={`p-4 rounded-3xl border mb-4 ${config.bg} ${config.border}`}>
      <View className="flex-row items-center mb-3">
        <View className="mr-3">{config.icon}</View>
        <Text className="text-smartTextSub text-[10px] font-bold uppercase opacity-70">{zone}</Text>
        <Text className="text-smartTextMuted text-[10px] ml-auto">{time}</Text>
      </View>
      <View className="flex-row">
        <View className="flex-1 mr-1.5 p-3 rounded-xl border border-smartDangerBorder bg-smartDangerDim">
          <Text className="text-smartTextMuted text-[10px] font-bold uppercase mb-1">Alerte</Text>
          <Text className="text-smartText text-sm font-black">{alertSentence}</Text>
        </View>
        <View className="flex-1 ml-1.5 p-3 rounded-xl border border-smartGreenBorder bg-smartGreenDim">
          <Text className="text-smartTextMuted text-[10px] font-bold uppercase mb-1">Recommandation</Text>
          <Text style={{ color: config.color }} className="text-sm font-black">{recommendation}</Text>
        </View>
      </View>
      <View className="mt-3 flex-row flex-wrap">
        {(liveValue || liveThreshold) ? (
          <Text className="text-smartTextSub text-[11px] mr-3">{`Valeur: ${liveValue || '--'}${liveThreshold ? ` | Seuil: ${liveThreshold}` : ''}`}</Text>
        ) : null}
        <Text className="text-smartTextSub text-[11px] mr-3">{`Urgence: ${urgency}`}</Text>
        {confidence ? <Text className="text-smartTextSub text-[11px]">{`Confiance IA: ${confidence}`}</Text> : null}
      </View>
    </View>
  );
};

// JURY-FUNC: Orchestre la logique metier pour: alerts.
export default function Alerts() {
  const { alerts } = useLiveData();
  const [filter, setFilter] = useState('all');
  const [analysisByZone, setAnalysisByZone] = useState({});

  const nonInfoAlerts = useMemo(() => alerts.filter(a => String(a?.type || '').toLowerCase() !== 'info'), [alerts]);

  const counts = useMemo(
    () => ({
      all: nonInfoAlerts.length,
      danger: nonInfoAlerts.filter((a) => String(a.type).toLowerCase() === 'danger').length,
      warning: nonInfoAlerts.filter((a) => String(a.type).toLowerCase() === 'warning').length,
    }),
    [nonInfoAlerts]
  );

  const filteredAlerts = filter === 'all' ? nonInfoAlerts : nonInfoAlerts.filter((a) => String(a.type).toLowerCase() === filter);

  useEffect(() => {
    let mounted = true;
    // JURY-FUNC: Recupere les donnees pour: fetch analysis.
    const fetchAnalysis = async () => {
      const zoneIds = [...new Set(nonInfoAlerts.map((a) => a.zoneId ?? a.zone_id).filter((z) => z != null))];
      if (zoneIds.length === 0) {
        if (mounted) setAnalysisByZone({});
        return;
      }
      const entries = await Promise.all(
        zoneIds.map(async (z) => {
          try {
            const res = await api.get(`/api/measurements/analysis/${z}`, { params: { _ts: Date.now() } });
            return [String(z), res.data];
          } catch {
            return [String(z), null];
          }
        })
      );
      if (mounted) setAnalysisByZone(Object.fromEntries(entries));
    };
    fetchAnalysis();
    return () => {
      mounted = false;
    };
  }, [nonInfoAlerts]);

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-8">
          <Text className="text-smartGold text-[14px] font-black uppercase tracking-[4px] mb-1">Suivi</Text>
          <Text className="text-smartText text-3xl font-black">Alertes</Text>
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
        </View>

        <View className="flex-row flex-wrap mb-6">
          <FilterChip label="Toutes" count={counts.all} selected={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label="Critiques" count={counts.danger} selected={filter === 'danger'} onPress={() => setFilter('danger')} />
          <FilterChip label="Attention" count={counts.warning} selected={filter === 'warning'} onPress={() => setFilter('warning')} />
        </View>

        <View className="pb-10">
          {filteredAlerts.length === 0 ? (
            <View className="items-center justify-center py-20 bg-smartCard/30 rounded-[40px] border border-dashed border-smartCardBorder">
              <CheckCircle2 size={48} color={COLORS.green} className="opacity-20 mb-4" />
              <Text className="text-smartText font-black text-lg">Aucune alerte active</Text>
              <Text className="text-smartTextSub text-xs text-center mt-2 px-10">Toutes les zones sont stables pour le moment.</Text>
            </View>
          ) : (
            filteredAlerts.map((alert) => (
              <AlertItem
                key={String(alert.id || `${alert.zoneId}-${alert.msg}`)}
                alert={alert}
                analysisByZone={analysisByZone}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}


