/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Settings.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Switch, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { COLORS } from '../utils/constants';
import api from '../api/api';
import {
  User, Bell, Map, Shield, ChevronRight, LogOut, Settings as SettingsIcon,
  X, Save, Leaf, Eye, EyeOff
} from 'lucide-react-native';
import Card from '../components/Card';

// JURY-FUNC: Orchestre la logique metier pour: setting item.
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

// JURY-FUNC: Orchestre la logique metier pour: edit modal.
const EditModal = ({ visible, onClose, title, children, onSave, loading, hideSave }) => (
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

          {!hideSave && (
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
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>
);

// JURY-FUNC: Orchestre la logique metier pour: input.
const Input = ({ label, value, onChange, secureTextEntry, keyboardType, placeholder, editable = true, isPassword = false, onToggleVisibility }) => (
  <View className="mb-4">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">{label}</Text>
    <View className={`bg-smartCard/50 border border-smartCardBorder rounded-2xl px-4 py-3.5 flex-row items-center ${!editable ? 'opacity-60' : ''}`}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#5A8070"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        editable={editable}
        className="text-smartText text-base font-medium flex-1"
      />
      {isPassword ? (
        <TouchableOpacity onPress={onToggleVisibility} className="ml-2">
          {secureTextEntry ? <Eye size={18} color={COLORS.textSub} /> : <EyeOff size={18} color={COLORS.textSub} />}
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

// JURY-FUNC: Orchestre la logique metier pour: toggle row.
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

// JURY-FUNC: Orchestre la logique metier pour: txt.
const txt = (v) => String(v ?? '').trim();
// JURY-FUNC: Orchestre la logique metier pour: num.
const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const formatCultureLabel = (value) => {
  const raw = txt(value).toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (!raw) return 'Non definie';
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
};

const getNodeCount = (nodeIds) =>
  String(nodeIds || '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean).length;

// JURY-FUNC: Orchestre la logique metier pour: settings.
export default function Settings() {
  const { user, logout, updateUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [activeModal, setActiveModal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(false);

  const [farmData, setFarmData] = useState({
    id: null,
    name: user?.farmName || '',
    locationLabel: '',
    gpsLat: null,
    gpsLng: null,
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

  const [zones, setZones] = useState([]);
  const [passwords, setPasswords] = useState({ old: '', new: '', confirm: '' });
  const [hideOldPassword, setHideOldPassword] = useState(true);
  const [hideNewPassword, setHideNewPassword] = useState(true);
  const [hideConfirmPassword, setHideConfirmPassword] = useState(true);

  const zoneRows = useMemo(
    () =>
      zones.map((zone, idx) => {
        const name = txt(zone.name) || `Zone ${idx + 1}`;
        const culture = formatCultureLabel(zone.culture_type);
        const surfaceLabel = txt(zone.surface) ? `${zone.surface} ha` : '--';
        const nodesCount = getNodeCount(zone.nodeIds);
        return {
          id: zone.id,
          name,
          culture,
          surfaceLabel,
          nodesCount,
        };
      }),
    [zones]
  );

  const uniqueCulturesCount = useMemo(
    () => new Set(zoneRows.map((z) => z.culture).filter((c) => c !== 'Non definie')).size,
    [zoneRows]
  );

  const totalNodesInZones = useMemo(
    () => zoneRows.reduce((sum, zone) => sum + zone.nodesCount, 0),
    [zoneRows]
  );

  useEffect(() => {
    (async () => {
      try {
        const savedNotifs = await AsyncStorage.getItem('@mobile_notifs');
        if (savedNotifs) setNotifs(JSON.parse(savedNotifs));
      } catch {}
    })();
  }, []);

  useEffect(() => {
    // JURY-FUNC: Recupere les donnees pour: load farm config.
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
          locationLabel: farm.location || '',
          gpsLat: farm.gps_lat ?? null,
          gpsLng: farm.gps_lng ?? null,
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
                culture_type: zone.culture_type || '',
                nodeIds,
              };
            } catch {
              return {
                id: zone.id,
                name: zone.name || '',
                surface: zone.surface != null ? String(zone.surface) : '',
                culture_type: zone.culture_type || '',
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

  // JURY-FUNC: Orchestre la logique metier pour: handle save.
  const handleSave = async () => {
    setLoading(true);
    try {
      if (activeModal === 'farm') {
        let farmId = farmData.id || user?.farmId || user?.farm?.id || null;
        const payload = {
          farm_name: txt(farmData.name) || 'My Farm',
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
            culture_type: txt(zone.culture_type) || null,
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
          <Text className="text-smartGold text-[18px] font-black uppercase tracking-[4px] mb-1">Configuration</Text>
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
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Installation et ferme</Text>
          <Card className="px-5">
            <SettingItem icon={<Map size={20} color={COLORS.info} />} label="Identite Ferme" sub="Nom, Emplacement, Type de sol" onPress={() => setActiveModal('farm')} />
            <SettingItem
              icon={<Leaf size={20} color={COLORS.gold} />}
              label="Zones et cultures"
              sub={loadingConfig ? 'Chargement...' : `${zoneRows.length} zone(s), ${uniqueCulturesCount} culture(s), ${totalNodesInZones} noeud(s)`}
              onPress={() => setActiveModal('zones')}
            />
          </Card>

        </View>

        <View className="mb-8">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Communications</Text>
          <Card className="px-5">
            <SettingItem icon={<Bell size={20} color={COLORS.info} />} label="Preferences Alertes" sub="Notifications push, Email, SMS" onPress={() => setActiveModal('notifs')} />
          </Card>
        </View>

        <View className="mb-8">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-4 ml-1">Securite et application</Text>
          <Card className="px-5">
            <SettingItem icon={<Shield size={20} color={COLORS.green} />} label="Mot de passe" sub="Modifier votre acces" onPress={() => setActiveModal('password')} />
            <SettingItem icon={<SettingsIcon size={20} color={COLORS.textSub} />} label="Mode sombre" showSwitch value={isDark} onValueChange={toggleTheme} />
          </Card>
        </View>

        <TouchableOpacity onPress={logout} className="bg-smartDangerDim border border-smartDangerBorder py-5 rounded-[24px] items-center flex-row justify-center mb-20">
          <LogOut size={20} color={COLORS.danger} />
          <Text className="text-smartDanger font-black text-base uppercase tracking-widest ml-3">Se deconnecter</Text>
        </TouchableOpacity>
      </ScrollView>

      <EditModal visible={activeModal === 'farm'} onClose={() => setActiveModal(null)} title="Identite Ferme" onSave={handleSave} loading={loading} hideSave={true}>
        <Input label="Nom de la ferme" value={farmData.name} onChange={(v) => setFarmData({ ...farmData, name: v })} editable={false} />
        <View className="mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Emplacement</Text>
          <View className="bg-smartCard/50 border border-smartCardBorder rounded-2xl px-4 py-3.5 opacity-60">
            <Text className="text-smartText text-sm font-bold">
              {farmData.locationLabel 
                ? farmData.locationLabel 
                : (Number.isFinite(Number(farmData.gpsLat)) && Number.isFinite(Number(farmData.gpsLng))
                  ? `${Number(farmData.gpsLat).toFixed(4)}, ${Number(farmData.gpsLng).toFixed(4)}`
                  : 'Non definie')}
            </Text>
          </View>
        </View>
        <Input label="Type de sol" value={farmData.soilType} onChange={(v) => setFarmData({ ...farmData, soilType: v })} editable={false} />
        <Input label="Surface totale (m2)" value={farmData.surface} onChange={(v) => setFarmData({ ...farmData, surface: v })} keyboardType="numeric" editable={false} />
      </EditModal>

      <EditModal visible={activeModal === 'zones'} onClose={() => setActiveModal(null)} title="Zones et cultures" onSave={handleSave} loading={loading} hideSave={true}>
        <View className="bg-smartCard/50 border border-smartCardBorder rounded-3xl p-4 mb-4">
          <Text className="text-smartText font-black text-sm mb-1">Resume</Text>
          <Text className="text-smartTextSub text-xs">
            {zoneRows.length} zone(s) | {uniqueCulturesCount} culture(s) | {totalNodesInZones} noeud(s)
          </Text>
        </View>
        {loadingConfig ? (
          <View className="bg-smartText/5 border border-smartText/10 rounded-3xl p-4">
            <Text className="text-smartTextSub text-xs">Chargement des zones...</Text>
          </View>
        ) : zoneRows.length === 0 ? (
          <View className="bg-smartText/5 border border-smartText/10 rounded-3xl p-4">
            <Text className="text-smartTextSub text-xs">Aucune zone configuree.</Text>
          </View>
        ) : (
          zoneRows.map((zone, idx) => (
            <View key={zone.id} className="bg-smartText/5 p-4 rounded-3xl border border-smartText/10 mb-4">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-smartGold font-black text-[10px] uppercase tracking-[2px]">Zone #{idx + 1}</Text>
                <Text className="text-smartGold text-[10px] font-black uppercase">{zone.culture}</Text>
              </View>
              <Text className="text-smartText text-base font-black mb-2">{zone.name}</Text>
              <View className="flex-row justify-between">
                <View className="bg-smartCard/50 border border-smartCardBorder rounded-2xl px-3 py-2 flex-1 mr-2">
                  <Text className="text-smartTextSub text-[9px] uppercase font-black tracking-[1px] mb-1">Surface</Text>
                  <Text className="text-smartText font-bold text-sm">{zone.surfaceLabel}</Text>
                </View>
                <View className="bg-smartCard/50 border border-smartCardBorder rounded-2xl px-3 py-2 flex-1 ml-2">
                  <Text className="text-smartTextSub text-[9px] uppercase font-black tracking-[1px] mb-1">Noeuds</Text>
                  <Text className="text-smartText font-bold text-sm">{zone.nodesCount}</Text>
                </View>
              </View>
            </View>
          ))
        )}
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
        <Input
          label="Ancien mot de passe"
          secureTextEntry={hideOldPassword}
          isPassword
          onToggleVisibility={() => setHideOldPassword((s) => !s)}
          value={passwords.old}
          onChange={(v) => setPasswords({ ...passwords, old: v })}
        />
        <Input
          label="Nouveau mot de passe"
          secureTextEntry={hideNewPassword}
          isPassword
          onToggleVisibility={() => setHideNewPassword((s) => !s)}
          value={passwords.new}
          onChange={(v) => setPasswords({ ...passwords, new: v })}
        />
        <Input
          label="Confirmation"
          secureTextEntry={hideConfirmPassword}
          isPassword
          onToggleVisibility={() => setHideConfirmPassword((s) => !s)}
          value={passwords.confirm}
          onChange={(v) => setPasswords({ ...passwords, confirm: v })}
        />
      </EditModal>
    </SafeAreaView>
  );
}


