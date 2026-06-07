/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens
odes.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS } from '../utils/constants';
import { Activity, Thermometer, Droplets, Sun, Wind, CheckCircle2, AlertCircle } from 'lucide-react-native';
import Card from '../components/Card';

const SENSOR_STATUS = {
  online: { color: COLORS.green, label: 'En ligne', icon: <CheckCircle2 size={16} color={COLORS.green} /> },
  error: { color: COLORS.danger, label: 'En panne', icon: <AlertCircle size={16} color={COLORS.danger} /> },
  offline: { color: COLORS.textMuted, label: 'Hors ligne', icon: <Activity size={16} color={COLORS.textMuted} /> },
};
const SENSOR_CATALOG = [
  { key: 'DHT22', name: 'DHT22', function: 'Temperature/Humidite air' },
  { key: 'RS485', name: 'RS485', function: 'Humidite sol/Temp/EC' },
  { key: 'BH1750', name: 'BH1750', function: 'Rayonnement' },
  { key: 'MQ135', name: 'MQ135', function: 'Qualite air' },
];
const SENSOR_HEALTH_STATUS = {
  operational: { color: COLORS.green, label: 'Operationnel' },
  warning: { color: COLORS.warn, label: 'A verifier' },
  fault: { color: COLORS.danger, label: 'En panne' },
  offline: { color: COLORS.textMuted, label: 'Hors ligne' },
};

function getSensorHealthDisplay(sensorHealth, sensorKey, isOnline) {
  if (!isOnline) return SENSOR_HEALTH_STATUS.offline;
  const item = sensorHealth?.[sensorKey];
  const status = String(item?.status || '').toLowerCase();
  return SENSOR_HEALTH_STATUS[status] || SENSOR_HEALTH_STATUS.operational;
}

// JURY-FUNC: Orchestre la logique metier pour: nodes.
export default function Nodes() {
  const { user } = useAuth();
  const [nodes, setNodes] = useState([]);
  const [zonesMap, setZonesMap] = useState({});
  const [nodeMetrics, setNodeMetrics] = useState({});
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let mounted = true;

    // JURY-FUNC: Recupere les donnees pour: fetch all data.
    const fetchAllData = async () => {
      try {
        if (mounted) setLoading((prev) => (nodes.length === 0 ? true : prev));

        const zonesRes = await api.get(`/api/zones/user/${user.id}`);
        const zoneMapping = {};
        if (Array.isArray(zonesRes.data)) {
          zonesRes.data.forEach((z) => {
            zoneMapping[String(z.id)] = z.name || `Zone ${z.id}`;
          });
        }
        if (mounted) setZonesMap(zoneMapping);

        const [healthRes, metricsRes] = await Promise.all([
          api.get('/api/nodes/health-summary'),
          api.get('/api/measurements/latest_all_nodes'),
        ]);

        const healthNodes = Array.isArray(healthRes?.data?.items) ? healthRes.data.items : [];
        const metricsData = Array.isArray(metricsRes?.data) ? metricsRes.data : [];
        const metricsMap = {};
        metricsData.forEach((m) => {
          metricsMap[m.node_id] = m;
        });
        if (mounted) setNodeMetrics(metricsMap);

        const myNodes =
          Object.keys(zoneMapping).length > 0
            ? healthNodes.filter((n) => zoneMapping[String(n.zone_id)] !== undefined)
            : healthNodes;

        if (mounted) {
          setNodes(myNodes);
          if (myNodes.length > 0 && !selected) {
            setSelected(myNodes[0].node_id);
          }
        }
      } catch (err) {
        console.error('Error fetching nodes/health:', err?.response?.data || err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchAllData();
    const interval = setInterval(fetchAllData, 5000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [user?.id, selected, nodes.length]);

  const selectedNode = nodes.find((n) => n.node_id === selected);
  const selectedMetrics = selectedNode ? nodeMetrics[selectedNode.node_id] : null;

  // JURY-FUNC: Recupere les donnees pour: get status.
  const getStatus = (node) => {
    if (!node) return SENSOR_STATUS.offline;
    if (String(node.status || '').toLowerCase() === 'error') return SENSOR_STATUS.error;
    if (node.is_online) return SENSOR_STATUS.online;
    return SENSOR_STATUS.offline;
  };

  // JURY-FUNC: Recupere les donnees pour: get zone name.
  const getZoneName = (zoneId) => zonesMap[String(zoneId)] || `Zone ${zoneId}`;

  if (loading && nodes.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-smartDark justify-center items-center">
        <ActivityIndicator size="large" color={COLORS.gold} />
        <Text className="text-smartGold mt-4 font-bold uppercase tracking-widest text-xs">Chargement des noeuds...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-6">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Materiel</Text>
          <Text className="text-smartText text-3xl font-black">Noeuds ESP32</Text>
        </View>

        {nodes.length === 0 ? (
          <Card className="p-6 items-center">
            <Activity size={32} color={COLORS.textSub} className="mb-4 opacity-50" />
            <Text className="text-smartText font-bold">Aucun noeud detecte</Text>
            <Text className="text-smartTextSub text-xs text-center mt-2">Verifiez la configuration des zones/noeuds.</Text>
          </Card>
        ) : (
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-8 -mx-6 px-6">
              {nodes.map((node) => {
                const isActive = selected === node.node_id;
                const status = getStatus(node);
                return (
                  <TouchableOpacity
                    key={node.node_id}
                    onPress={() => setSelected(node.node_id)}
                    className={`mr-3 p-4 rounded-3xl border w-40 ${isActive ? 'bg-smartGold/10 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
                  >
                    <View className="flex-row justify-between items-center mb-3">
                      <Activity size={18} color={isActive ? COLORS.gold : COLORS.textMuted} />
                      <View className="bg-smartDark px-2 py-1 rounded-full border border-smartText/10">
                        <Text style={{ color: status.color, fontSize: 9, fontWeight: '900' }}>{status.label}</Text>
                      </View>
                    </View>
                    <Text className={`font-black text-sm mb-1 ${isActive ? 'text-smartGold' : 'text-smartText'}`} numberOfLines={1}>
                      {node.node_name || node.name || node.node_id}
                    </Text>
                    <View className="bg-smartGreenDim self-start px-2 py-1 rounded-full border border-smartGreenBorder">
                      <Text className="text-smartGreen text-[9px] font-bold uppercase">{getZoneName(node.zone_id)}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {selectedNode && (
              <View className="mb-10">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">
                  Metriques en direct - {selectedNode.node_name || selectedNode.node_id}
                </Text>

                {selectedMetrics ? (
                  <View className="flex-row flex-wrap justify-between">
                    <Card className="w-[48%] mb-4 p-4 items-center">
                      <Thermometer size={24} color={COLORS.warn} className="mb-2" />
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Temp. Air</Text>
                      <Text className="text-xl font-black text-smartText">{selectedMetrics.temperature?.toFixed(1) || '--'}C</Text>
                    </Card>
                    <Card className="w-[48%] mb-4 p-4 items-center">
                      <Wind size={24} color={COLORS.info} className="mb-2" />
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Hum. Air</Text>
                      <Text className="text-xl font-black text-smartText">{selectedMetrics.humidity?.toFixed(1) || '--'}%</Text>
                    </Card>
                    <Card className="w-[48%] mb-4 p-4 items-center">
                      <Droplets size={24} color={COLORS.green} className="mb-2" />
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Hum. Sol</Text>
                      <Text className="text-xl font-black text-smartText">{selectedMetrics.soilHumidity?.toFixed(1) || '--'}%</Text>
                    </Card>
                    <Card className="w-[48%] mb-4 p-4 items-center">
                      <Sun size={24} color={COLORS.gold} className="mb-2" />
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Luminosite</Text>
                      <Text className="text-xl font-black text-smartText">
                        {selectedMetrics.light ? `${(selectedMetrics.light / 1000).toFixed(1)}k` : '--'}
                      </Text>
                    </Card>
                    <Card className="w-full mb-4 p-4 items-center">
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-2">Derniere mise a jour</Text>
                      <Text className="text-sm font-bold text-smartTextSub">{new Date(selectedMetrics.timestamp).toLocaleString('fr-FR')}</Text>
                    </Card>
                  </View>
                ) : (
                  <Card className="p-6 items-center">
                    <Text className="text-smartText font-bold">Aucune donnee</Text>
                    <Text className="text-smartTextSub text-xs text-center mt-2">Ce noeud est hors ligne ou n'a pas encore envoye de mesures.</Text>
                  </Card>
                )}

                <Card className="p-4">
                  <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3">Etat capteurs</Text>
                  {SENSOR_CATALOG.map((sensor) => {
                    const display = getSensorHealthDisplay(selectedNode.sensor_health, sensor.key, Boolean(selectedNode.is_online));
                    const reason = selectedNode.sensor_health?.[sensor.key]?.reason;
                    return (
                      <View
                        key={sensor.key}
                        className="flex-row items-center justify-between py-3 border-b border-smartCardBorder"
                      >
                        <View className="flex-1 pr-3">
                          <Text className="text-smartText font-black text-sm">{sensor.name}</Text>
                          <Text className="text-smartTextMuted text-[10px] mt-1">{reason || sensor.function}</Text>
                        </View>
                        <Text style={{ color: display.color, fontSize: 11, fontWeight: '900' }}>{display.label}</Text>
                      </View>
                    );
                  })}
                </Card>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}


