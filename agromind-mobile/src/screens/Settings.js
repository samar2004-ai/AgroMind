import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Switch, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { COLORS } from '../utils/constants';
import api from '../api/api';
import {
  User, Bell, Map, Shield, ChevronRight, LogOut, Settings as SettingsIcon, Cloud,
  X, Save, Activity, Plus, Trash2, Sliders
} from 'lucide-react-native';
import Card from '../components/Card';

const SettingItem = ({ icon, label, sub, onPress, showSwitch, value, onValueChange }) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={showSwitch}
    className="flex-row items-center justify-between py-4 border-b border-smartText/5"
  >
    <View className="flex-row items-center flex-1">
      <View className="w-10 h-10 bg-smartText/5 rounded-xl items-center justify-center mr-4">
        {icon}
      </View>
      <View className="flex-1">
        <Text className="text-smartText font-bold text-base">{label}</Text>
        {sub ? <Text className="text-smartTextSub text-[10px] mt-0.5">{sub}</Text> : null}
      </View>
    </View>
    {showSwitch ? (
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#1A2E1F', true: COLORS.green }}
        thumbColor={value ? '#fff' : '#444'}
      />
    ) : (
      <ChevronRight size={20} color="#3D5C4B" />
    )}
  </TouchableOpacity>
);

const EditModal = ({ visible, onClose, title, children, onSave, loading }) => (
  <Modal visible={visible} animationType="slide" transparent>
    <View className="flex-1 justify-end bg-black/60">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end">
        <View className="bg-smartDark border-t border-smartCardBorder rounded-t-[40px] p-6 pb-12 max-h-[90%]">
          <View className="flex-row justify-between items-center mb-8">
            <Text className="text-smartText text-xl font-black">{title}</Text>
            <TouchableOpacity onPress={onClose} className="bg-smartText/5 p-2 rounded-full">
              <X size={20} color={COLORS.textSub} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>

          <TouchableOpacity
            onPress={onSave}
            disabled={loading}
            className="bg-smartGold py-5 rounded-2xl items-center flex-row justify-center mt-6 shadow-lg shadow-smartGold/20"
          >
            <Save size={20} color="#050B07" />
            <Text className="text-smartDark font-black text-base uppercase tracking-widest ml-3">
              {loading ? 'Enregistrement...' : 'Enregistrer'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>
);

const Input = ({ label, value, onChange, secureTextEntry, keyboardType, placeholder }) => (
  <View className="mb-4">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor="#5A8070"
      secureTextEntry={secureTextEntry}
      keyboardType={keyboardType}
      className="bg-smartCard/50 border border-smartCardBorder text-smartText px-4 py-3.5 rounded-2xl text-base font-medium"
    />
  </View>
);

const ToggleRow = ({ label, desc, value, onChange }) => (
  <View className="flex-row justify-between items-center py-3 border-b border-smartText/5">
    <View className="flex-1 mr-4">
      <Text className="text-smartText font-bold text-sm">{label}</Text>
      <Text className="text-smartTextSub text-[10px] mt-0.5">{desc}</Text>
    </View>
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: '#1A2E1F', true: COLORS.green }}
      thumbColor={value ? '#fff' : '#444'}
    />
  </View>
);

const txt = (v) => String(v ?? '').trim();
const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export default function Settings() {
  const { user, logout, updateUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [useDemoData, setUseDemoData] = useState(true);
  const [activeModal, setActiveModal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(false);

  const [farmData, setFarmData] = useState({
    id: null,
    name: user?.farmName || '',
    location: '',
    soilType: '',
    surface: '',
  });

  const [notifs, setNotifs] = useState({
    push: true,
    email: true,
    sms: false,
    emailAddr: user?.email || '',
    phone: '',
  });

  const [thresholds, setThresholds] = useState([
    { key: 'temp', label: 'Temp. Air', min: '18', max: '32', unit: 'C' },
    { key: 'hum_air', label: 'Hum. Air', min: '40', max: '80', unit: '%' },
    { key: 'hum_sol', label: 'Hum. Sol', min: '20', max: '60', unit: '%' },
  ]);

  const [zones, setZones] = useState([]);
  const [passwords, setPasswords] = useState({ old: '', new: '', confirm: '' });

  useEffect(() => {
    (async () => {
      try {
        const v = await AsyncStorage.getItem('@useDemoData');
        if (v !== null) setUseDemoData(v === 'true');
      } catch {}
      try {
        const savedNotifs = await AsyncStorage.getItem('@mobile_notifs');
        if (savedNotifs) setNotifs(JSON.parse(savedNotifs));
      } catch {}
      try {
        const savedThresholds = await AsyncStorage.getItem('@mobile_thresholds');
        if (savedThresholds) setThresholds(JSON.parse(savedThresholds));
      } catch {}
    })();
  }, []);

  useEffect(() => {
    const loadFarmConfig = async () => {
      if (!user?.id) return;
      setLoadingConfig(true);
      try {
        const farmsRes = await api.get(`/api/farms/user/${user.id}`);
        const farm = Array.isArray(farmsRes.data) && farmsRes.data.length ? farmsRes.data[0] : null;
        if (!farm) {
          setZones([]);
          return;
        }
        setFarmData({
          id: farm.id,
          name: farm.farm_name || '',
          location: farm.location || '',
          soilType: farm.soil_type || '',
          surface: farm.total_surface != null ? String(farm.total_surface) : '',
        });

        const zonesRes = await api.get(`/api/zones/farm/${farm.id}`);
        const zonesData = Array.isArray(zonesRes.data) ? zonesRes.data : [];
        const zonesWithNodes = await Promise.all(
          zonesData.map(async (zone) => {
            try {
              const nodesRes = await api.get(`/api/nodes/zone/${zone.id}`);
              const nodeIds = (Array.isArray(nodesRes.data) ? nodesRes.data : []).map((n) => n.node_id).join(', ');
              return {
                id: zone.id,
                name: zone.name || '',
                surface: zone.surface != null ? String(zone.surface) : '',
                culture_type: zone.culture_type || 'tomate',
                nodeIds,
              };
            } catch {
              return {
                id: zone.id,
                name: zone.name || '',
                surface: zone.surface != null ? String(zone.surface) : '',
                culture_type: zone.culture_type || 'tomate',
                nodeIds: '',
              };
            }
          })
        );
        setZones(zonesWithNodes);
      } catch (e) {
        console.warn('Failed to load settings config:', e.message);
      } finally {
        setLoadingConfig(false);
      }
    };
    loadFarmConfig();
  }, [user?.id]);

  const onToggleDemo = async (val) => {
    setUseDemoData(val);
    try {
      await AsyncStorage.setItem('@useDemoData', val ? 'true' : 'false');
    } catch {}
  };

  const addZone = () => {
    setZones([...zones, { id: Date.now(), name: '', surface: '', culture_type: 'tomate', nodeIds: '' }]);
  };

  const removeZone = (id) => {
    setZones(zones.filter((z) => z.id !== id));
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      if (activeModal === 'farm') {
        let farmId = farmData.id || user?.farmId || user?.farm?.id || null;
        const payload = {
          farm_name: txt(farmData.name) || 'My Farm',
          location: txt(farmData.location) || null,
          soil_type: txt(farmData.soilType) || null,
          total_surface: num(farmData.surface),
        };
        const res = farmId
          ? await api.put(`/api/farms/${farmId}`, payload)
          : await api.post(`/api/farms?user_id=${user.id}`, payload);
        farmId = res?.data?.farm?.id || farmId;
        setFarmData((prev) => ({ ...prev, id: farmId }));
        updateUser?.({ farmId, farmName: payload.farm_name, farm: { id: farmId, farmName: payload.farm_name } });
      } else if (activeModal === 'zones') {
        let farmId = farmData.id || user?.farmId || user?.farm?.id || null;
        if (!farmId) {
          const payload = {
            farm_name: txt(farmData.name) || 'My Farm',
            location: txt(farmData.location) || null,
            soil_type: txt(farmData.soilType) || null,
            total_surface: num(farmData.surface),
          };
          const created = await api.post(`/api/farms?user_id=${user.id}`, payload);
          farmId = created?.data?.farm?.id;
          setFarmData((prev) => ({ ...prev, id: farmId }));
          updateUser?.({ farmId, farmName: payload.farm_name, farm: { id: farmId, farmName: payload.farm_name } });
        }

        const existingRes = await api.get(`/api/zones/farm/${farmId}`);
        const existingZones = Array.isArray(existingRes.data) ? existingRes.data : [];
        const keep = [];
        const saved = [];
        const zonesToSave = zones.filter((z) => txt(z.name) || txt(z.surface) || txt(z.nodeIds));

        for (let i = 0; i < zonesToSave.length; i += 1) {
          const zone = zonesToSave[i];
          const payload = {
            farm_id: farmId,
            name: txt(zone.name) || `Zone ${i + 1}`,
            culture_type: zone.culture_type || 'tomate',
            surface: num(zone.surface),
            gps_lat: null,
            gps_lng: null,
          };
          const persisted = typeof zone.id === 'number' && existingZones.some((e) => e.id === zone.id);
          const res = persisted ? await api.put(`/api/zones/${zone.id}`, payload) : await api.post('/api/zones', payload);
          const savedZone = res?.data?.zone || res?.data;
          keep.push(savedZone.id);
          saved.push({ formZone: zone, savedZone });
        }

        await Promise.all(
          existingZones.filter((z) => !keep.includes(z.id)).map((z) => api.delete(`/api/zones/${z.id}`).catch(() => null))
        );

        for (const item of saved) {
          const currentNodesRes = await api.get(`/api/nodes/zone/${item.savedZone.id}`);
          const currentNodes = Array.isArray(currentNodesRes.data) ? currentNodesRes.data : [];
          const desiredNodeIds = String(item.formZone.nodeIds || '')
            .split(',')
            .map((n) => n.trim().toUpperCase())
            .filter(Boolean);

          const toDelete = currentNodes.filter((n) => !desiredNodeIds.includes(n.node_id));
          await Promise.all(toDelete.map((n) => api.delete(`/api/nodes/${n.node_id}`).catch(() => null)));

          const existingNodeIds = currentNodes.map((n) => n.node_id);
          const toAdd = desiredNodeIds.filter((id) => !existingNodeIds.includes(id));
          for (const nodeId of toAdd) {
            await api.post('/api/nodes', { zone_id: item.savedZone.id, node_id: nodeId, name: nodeId });
          }
        }

        setZones(saved.map((item) => ({ ...item.formZone, id: item.savedZone.id })));
      } else if (activeModal === 'notifs') {
        await AsyncStorage.setItem('@mobile_notifs', JSON.stringify(notifs));
      } else if (activeModal === 'thresholds') {
        await AsyncStorage.setItem('@mobile_thresholds', JSON.stringify(thresholds));
      } else if (activeModal === 'password') {
        if (!passwords.new || passwords.new !== passwords.confirm) {
          alert('Mot de passe invalide ou confirmation differente.');
          return;
        }
      }

      setActiveModal(null);
      alert('Parametres mis a jour avec succes.');
    } catch (e) {
      console.error('Save settings failed:', e);
      alert(e?.response?.data?.detail || e.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <ScrollView className="flex-1 px-6 pt-6" showsVerticalScrollIndicator={false}>
        <View className="mb-8">
          <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Configuration</Text>
          <Text className="text-smartText text-3xl font-black">Parametres</Text>
        </View>

        <View className="bg-smartCard p-6 rounded-[32px] border border-smartCardBorder mb-8 flex-row items-center">
          <View className="w-16 h-16 bg-smartGold/20 rounded-full items-center justify-center border-2 border-smartGold">
            <User size={32} color={COLORS.gold} />
          </View>
          <View className="ml-5 flex-1">
            <Text className="text-smartText text-xl font-black">{user?.fullName || 'Utilisateur'}</Text>
            <Text className="text-smartTextSub text-xs">{user?.email}</Text>
            <View className="bg-smartGold/10 self-start px-3 py-1 rounded-full mt-2">
              <Text className="text-smartGold text-[9px] font-black uppercase tracking-widest">{user?.role || 'Fermier'}</Text>
            </View>
          </View>
        </View>

        <View className="mb-8">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Installation and Ferme</Text>
          <Card className="px-5">
            <SettingItem icon={<Map size={20} color={COLORS.info} />} label="Identite Ferme" sub="Nom, Emplacement, Type de sol" onPress={() => setActiveModal('farm')} />
            <SettingItem
              icon={<Activity size={20} color={COLORS.gold} />}
              label="Gestion des Zones"
              sub={loadingConfig ? 'Chargement...' : `${zones.length} zones configurees`}
              onPress={() => setActiveModal('zones')}
            />
            <SettingItem icon={<Sliders size={20} color={COLORS.warn} />} label="Seuils d'Alerte" sub="Temperature, Humidite, etc." onPress={() => setActiveModal('thresholds')} />
          </Card>
        </View>

        <View className="mb-8">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Communications</Text>
          <Card className="px-5">
            <SettingItem icon={<Bell size={20} color={COLORS.info} />} label="Preferences Alertes" sub="Notifications push, Email, SMS" onPress={() => setActiveModal('notifs')} />
          </Card>
        </View>

        <View className="mb-8">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Securite and App</Text>
          <Card className="px-5">
            <SettingItem icon={<Shield size={20} color={COLORS.green} />} label="Mot de passe" sub="Modifier votre acces" onPress={() => setActiveModal('password')} />
            <SettingItem icon={<SettingsIcon size={20} color={COLORS.textSub} />} label="Theme Sombre" showSwitch value={isDark} onValueChange={toggleTheme} />
            <SettingItem
              icon={<Cloud size={20} color={COLORS.info} />}
              label="Use demo data"
              sub="Afficher des donnees simulees si aucune donnee reelle"
              showSwitch
              value={useDemoData}
              onValueChange={onToggleDemo}
            />
          </Card>
        </View>

        <TouchableOpacity onPress={logout} className="bg-smartDangerDim border border-smartDangerBorder py-5 rounded-[24px] items-center flex-row justify-center mb-20">
          <LogOut size={20} color={COLORS.danger} />
          <Text className="text-smartDanger font-black text-base uppercase tracking-widest ml-3">Se deconnecter</Text>
        </TouchableOpacity>
      </ScrollView>

      <EditModal visible={activeModal === 'farm'} onClose={() => setActiveModal(null)} title="Identite Ferme" onSave={handleSave} loading={loading}>
        <Input label="Nom de la ferme" value={farmData.name} onChange={(v) => setFarmData({ ...farmData, name: v })} />
        <Input label="Emplacement" value={farmData.location} onChange={(v) => setFarmData({ ...farmData, location: v })} />
        <Input label="Type de sol" value={farmData.soilType} onChange={(v) => setFarmData({ ...farmData, soilType: v })} />
        <Input label="Surface totale (m2)" value={farmData.surface} onChange={(v) => setFarmData({ ...farmData, surface: v })} keyboardType="numeric" />
      </EditModal>

      <EditModal visible={activeModal === 'zones'} onClose={() => setActiveModal(null)} title="Zones and Noeuds" onSave={handleSave} loading={loading}>
        {zones.map((zone, idx) => (
          <View key={zone.id} className="bg-smartText/5 p-4 rounded-3xl border border-smartText/10 mb-4">
            <View className="flex-row justify-between items-center mb-4">
              <Text className="text-smartGold font-black text-xs uppercase">Zone #{idx + 1}</Text>
              <TouchableOpacity onPress={() => removeZone(zone.id)}>
                <Trash2 size={16} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
            <Input
              label="Nom de zone"
              value={zone.name}
              onChange={(v) => {
                const next = [...zones];
                next[idx].name = v;
                setZones(next);
              }}
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Input
                  label="Surface"
                  value={String(zone.surface ?? '')}
                  onChange={(v) => {
                    const next = [...zones];
                    next[idx].surface = v;
                    setZones(next);
                  }}
                  keyboardType="numeric"
                />
              </View>
              <View className="flex-1">
                <Input
                  label="Noeuds (virgule)"
                  value={zone.nodeIds || ''}
                  onChange={(v) => {
                    const next = [...zones];
                    next[idx].nodeIds = v.toUpperCase();
                    setZones(next);
                  }}
                  placeholder="NODE_01, NODE_02"
                />
              </View>
            </View>
          </View>
        ))}
        <TouchableOpacity onPress={addZone} className="py-4 border border-dashed border-smartGold/40 rounded-2xl items-center flex-row justify-center mt-2">
          <Plus size={18} color={COLORS.gold} />
          <Text className="text-smartGold font-bold text-xs uppercase ml-2">Ajouter une zone</Text>
        </TouchableOpacity>
      </EditModal>

      <EditModal visible={activeModal === 'thresholds'} onClose={() => setActiveModal(null)} title="Seuils d'Alerte" onSave={handleSave} loading={loading}>
        {thresholds.map((t, idx) => (
          <View key={t.key} className="mb-6">
            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3 ml-1">{t.label} ({t.unit})</Text>
            <View className="flex-row gap-4">
              <View className="flex-1">
                <Input
                  label="MIN"
                  value={t.min}
                  onChange={(v) => {
                    const next = [...thresholds];
                    next[idx].min = v;
                    setThresholds(next);
                  }}
                  keyboardType="numeric"
                />
              </View>
              <View className="flex-1">
                <Input
                  label="MAX"
                  value={t.max}
                  onChange={(v) => {
                    const next = [...thresholds];
                    next[idx].max = v;
                    setThresholds(next);
                  }}
                  keyboardType="numeric"
                />
              </View>
            </View>
          </View>
        ))}
      </EditModal>

      <EditModal visible={activeModal === 'notifs'} onClose={() => setActiveModal(null)} title="Communications" onSave={handleSave} loading={loading}>
        <ToggleRow label="Surveillance Active" desc="Alertes critiques en temps reel" value={notifs.push} onChange={(v) => setNotifs({ ...notifs, push: v })} />
        <ToggleRow label="Rapports par Email" desc="Resume quotidien" value={notifs.email} onChange={(v) => setNotifs({ ...notifs, email: v })} />
        <ToggleRow label="Alertes SMS" desc="Urgences uniquement" value={notifs.sms} onChange={(v) => setNotifs({ ...notifs, sms: v })} />
        <View className="mt-6">
          <Input label="Email principal" value={notifs.emailAddr} onChange={(v) => setNotifs({ ...notifs, emailAddr: v })} keyboardType="email-address" />
          <Input label="Telephone SMS" value={notifs.phone} onChange={(v) => setNotifs({ ...notifs, phone: v })} keyboardType="phone-pad" />
        </View>
      </EditModal>

      <EditModal visible={activeModal === 'password'} onClose={() => setActiveModal(null)} title="Changer le mot de passe" onSave={handleSave} loading={loading}>
        <Input label="Ancien mot de passe" secureTextEntry value={passwords.old} onChange={(v) => setPasswords({ ...passwords, old: v })} />
        <Input label="Nouveau mot de passe" secureTextEntry value={passwords.new} onChange={(v) => setPasswords({ ...passwords, new: v })} />
        <Input label="Confirmation" secureTextEntry value={passwords.confirm} onChange={(v) => setPasswords({ ...passwords, confirm: v })} />
      </EditModal>
    </SafeAreaView>
  );
}
