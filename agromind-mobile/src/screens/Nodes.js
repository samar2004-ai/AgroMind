import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import { COLORS } from '../utils/constants';
import { Activity, Thermometer, Droplets, Sun, Wind, CheckCircle2, AlertCircle } from 'lucide-react-native';
import Card from '../components/Card';

const SENSOR_STATUS = {
  ok: { color: COLORS.green, bg: 'bg-smartGreenDim', border: 'border-smartGreenBorder', label: 'Opérationnel', icon: <CheckCircle2 size={16} color={COLORS.green} /> },
  fault: { color: COLORS.danger, bg: 'bg-smartDangerDim', border: 'border-smartDangerBorder', label: 'En panne', icon: <AlertCircle size={16} color={COLORS.danger} /> },
  unknown: { color: COLORS.textMuted, bg: 'bg-smartCard', border: 'border-smartCardBorder', label: 'Hors ligne', icon: <Activity size={16} color={COLORS.textMuted} /> },
};

export default function Nodes() {
  const { user } = useAuth();
  const [nodes, setNodes] = useState([]);
  const [zonesMap, setZonesMap] = useState({});
  const [nodeMetrics, setNodeMetrics] = useState({});
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;

    const fetchAllData = async () => {
      try {
        setLoading(true);
        
        // 1. Fetch user's zones directly
        const zonesRes = await api.get(`/api/zones/user/${user.id}`);
        const zoneMapping = {};
        if (Array.isArray(zonesRes.data)) {
          zonesRes.data.forEach(z => { zoneMapping[z.id] = z.name || `Zone ${z.id}`; });
        }
        setZonesMap(zoneMapping);

        // 2. Fetch all nodes
        const nodesRes = await api.get('/api/nodes');
        const nodesData = nodesRes.data;

        // 3. Fetch latest metrics for all nodes
        const metricsRes = await api.get('/api/measurements/latest_all_nodes');
        const metricsData = metricsRes.data;

        const metricsMap = {};
        if (Array.isArray(metricsData)) {
          metricsData.forEach(m => { metricsMap[m.node_id] = m; });
        }
        setNodeMetrics(metricsMap);

        // Filter nodes that belong to the user's zones (or show all if zoneMapping is empty for debugging)
        const allNodes = Array.isArray(nodesData) ? nodesData : [];
        const myNodes = Object.keys(zoneMapping).length > 0 
          ? allNodes.filter(n => zoneMapping[n.zone_id] !== undefined)
          : allNodes;
          
        setNodes(myNodes);
        
        if (myNodes.length > 0 && !selected) {
          setSelected(myNodes[0].node_id);
        }
      } catch (err) {
        console.error('Error fetching nodes/metrics:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllData();
    const interval = setInterval(fetchAllData, 10000);
    return () => clearInterval(interval);
  }, [user?.id, selected]);

  const selectedNode = nodes.find(n => n.node_id === selected);
  const selectedMetrics = selectedNode ? nodeMetrics[selectedNode.node_id] : null;

  const getStatus = (metrics) => {
    if (!metrics) return SENSOR_STATUS.unknown;
    const isOld = (Date.now() - new Date(metrics.timestamp).getTime()) > 60000 * 5; // 5 mins
    return isOld ? SENSOR_STATUS.unknown : SENSOR_STATUS.ok;
  };

  const getZoneName = (zoneId) => {
    return zonesMap[zoneId] || `Zone ${zoneId}`;
  };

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
        {/* Header */}
        <View className="mb-6">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Matériel</Text>
          <Text className="text-smartText text-3xl font-black">Noeuds ESP32</Text>
        </View>

        {nodes.length === 0 ? (
          <Card className="p-6 items-center">
            <Activity size={32} color={COLORS.textSub} className="mb-4 opacity-50" />
            <Text className="text-smartText font-bold">Aucun noeud détecté</Text>
            <Text className="text-smartTextSub text-xs text-center mt-2">Veuillez configurer vos zones et noeuds dans les paramètres.</Text>
          </Card>
        ) : (
          <View>
            {/* List of nodes (horizontal scroll) */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-8 -mx-6 px-6">
              {nodes.map(node => {
                const isActive = selected === node.node_id;
                const status = getStatus(nodeMetrics[node.node_id]);
                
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
                      {node.name || node.node_id}
                    </Text>
                    <View className="bg-smartGreenDim self-start px-2 py-1 rounded-full border border-smartGreenBorder">
                      <Text className="text-smartGreen text-[9px] font-bold uppercase">{getZoneName(node.zone_id)}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selected Node Details */}
            {selectedNode && (
              <View className="mb-10">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">
                  Métriques en direct - {selectedNode.name || selectedNode.node_id}
                </Text>
                
                {selectedMetrics ? (
                  <View className="flex-row flex-wrap justify-between">
                    <Card className="w-[48%] mb-4 p-4 items-center">
                      <Thermometer size={24} color={COLORS.warn} className="mb-2" />
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Temp. Air</Text>
                      <Text className="text-xl font-black text-smartText">{selectedMetrics.temperature?.toFixed(1) || '--'}°C</Text>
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
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-1">Luminosité</Text>
                      <Text className="text-xl font-black text-smartText">{selectedMetrics.light ? (selectedMetrics.light/1000).toFixed(1) + 'k' : '--'}</Text>
                    </Card>
                    <Card className="w-full mb-4 p-4 items-center">
                      <Text className="text-smartTextMuted text-[10px] uppercase font-bold mb-2">Dernière mise à jour</Text>
                      <Text className="text-sm font-bold text-smartTextSub">{new Date(selectedMetrics.timestamp).toLocaleString('fr-FR')}</Text>
                    </Card>
                  </View>
                ) : (
                  <Card className="p-6 items-center">
                    <Text className="text-smartText font-bold">Aucune donnée</Text>
                    <Text className="text-smartTextSub text-xs text-center mt-2">Ce noeud n'a envoyé aucune donnée récemment.</Text>
                  </Card>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
