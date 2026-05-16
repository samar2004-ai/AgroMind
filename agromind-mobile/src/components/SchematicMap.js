/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\components\SchematicMap.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

// JURY-FUNC: Orchestre la logique metier pour: schematic map.
const SchematicMap = ({ zones, selectedId, onZoneClick }) => {
  // JURY-FUNC: Recupere les donnees pour: get status code.
  const getStatusCode = (zone) => {
    if (zone?.status === 'offline') return 'OFFLINE';
    const ai = String(zone?.aiStatus || '').toUpperCase();
    if (ai) return ai;
    const local = String(zone?.status || '').toUpperCase();
    if (local === 'DANGER') return 'CRITICAL';
    if (local === 'WARNING') return 'WARNING';
    if (local === 'NORMAL') return 'NORMAL';
    return 'NORMAL';
  };
  // JURY-FUNC: Orchestre la logique metier pour: to user status label.
  const toUserStatusLabel = (statusCode) => {
    const code = String(statusCode || '').toUpperCase();
    if (code === 'NORMAL') return 'Stable';
    if (code === 'WARNING') return 'Attention';
    if (code === 'CRITICAL' || code === 'DANGER') return 'Danger';
    if (code === 'OFFLINE' || code === 'HORS LIGNE') return 'Pas de signal';
    return 'Stable';
  };

  const statusColorClass = (statusCode) => {
    const code = String(statusCode || '').toUpperCase();
    if (code === 'OFFLINE' || code === 'HORS LIGNE') return 'text-smartTextMuted';
    if (code === 'CRITICAL' || code === 'DANGER') return 'text-smartDanger';
    if (code === 'WARNING') return 'text-smartWarn';
    return 'text-smartGreen';
  };

  return (
    <View className="flex-row flex-wrap justify-between p-2">
      {zones.map((zone) => (
        <TouchableOpacity
          key={zone.id}
          onPress={() => onZoneClick(zone.id)}
          className={`w-[48%] mb-2 p-3 rounded-xl border ${
            selectedId === zone.id 
              ? 'bg-smartGold/20 border-smartGold' 
              : 'bg-smartCard border-smartCardBorder'
          }`}
        >
          <View className="flex-row justify-between items-center mb-2">
            <Text className="text-smartText text-base font-black uppercase">
              {zone.name || 'Zone'}
            </Text>
            <View 
              className="w-2.5 h-2.5 rounded-full" 
              style={{ backgroundColor: zone.color || '#4ADE80' }} 
            />
          </View>
          <View className="mt-1 flex-row items-center gap-2">
            <Text className="text-smartTextSub text-[10px] uppercase font-bold opacity-70">Etat</Text>
            <Text className={`text-[10px] font-black uppercase ${statusColorClass(getStatusCode(zone))}`}>
              {toUserStatusLabel(getStatusCode(zone))}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export default SchematicMap;


