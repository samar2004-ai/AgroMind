import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

const SchematicMap = ({ zones, selectedId, onZoneClick }) => {
  return (
    <View className="flex-row flex-wrap justify-between p-2">
      {zones.map((zone) => (
        <TouchableOpacity
          key={zone.id}
          onPress={() => onZoneClick(zone.id)}
          className={`w-[48%] mb-3 p-4 rounded-2xl border ${
            selectedId === zone.id 
              ? 'bg-smartGold/20 border-smartGold' 
              : 'bg-smartCard border-smartCardBorder'
          }`}
        >
          <View className="flex-row justify-between items-center mb-2">
            <Text className="text-smartText text-lg font-black uppercase">
              {zone.name || 'Zone'}
            </Text>
            <View 
              className="w-3 h-3 rounded-full" 
              style={{ backgroundColor: zone.color || '#4ADE80' }} 
            />
          </View>
          <Text className="text-smartTextSub text-xs">
            {zone.type || 'Zone agricole'}
          </Text>
          <View className="mt-2">
            <Text className={`text-[10px] font-bold uppercase ${
              zone.status === 'danger' ? 'text-smartDanger' : 
              zone.status === 'warning' ? 'text-smartWarn' : 'text-smartGreen'
            }`}>
              {zone.status || 'Stable'}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export default SchematicMap;
