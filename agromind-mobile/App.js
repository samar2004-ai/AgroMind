import './global.css';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import Dashboard from './src/screens/Dashboard';
import Login from './src/screens/Login';
import Signup from './src/screens/Signup';
import ForgotPassword from './src/screens/ForgotPassword';
import Alerts from './src/screens/Alerts';
import Settings from './src/screens/Settings';
import Reports from './src/screens/Reports';
import Nodes from './src/screens/Nodes';
import DiseaseScan from './src/screens/DiseaseScan';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  LayoutDashboard,
  Bell,
  Settings as SettingsIcon,
  FileText,
  Cpu,
  UserRoundPlus,
  LogOut,
  Search,
  CalendarDays,
  ShieldCheck,
  Camera,
} from 'lucide-react-native';
import { COLORS } from './src/utils/constants';
import api from './src/api/api';
import { CROPS_LIST, SOIL_TYPES as SIGNUP_SOIL_TYPES } from './src/utils/signupConstants';

const ADMIN_ACTIVE_REQUEST_STATUSES = new Set(['pending', 'approved', 'approved_waiting_installation', 'mark_installed']);
const REGISTRATION_QUERY = 'pending_review,approved_waiting_installation,active,rejected';
const INSTALLATION_REQUEST_TYPES = new Set(['maintenance_node', 'extension_zone']);

const REQUEST_STATUS_LABELS = {
  pending: 'En attente',
  approved: 'Approuvee',
  approved_waiting_installation: 'En attente installation',
  mark_installed: 'Installation confirmee',
  completed: 'Terminee',
  rejected: 'Refusee',
  cancelled: 'Annulee',
};

const REGISTRATION_STATUS_LABELS = {
  pending_review: 'En attente validation',
  approved_waiting_installation: 'En attente installation',
  active: 'Actif',
  rejected: 'Refusee / Desactivee',
};

const STATUS_TONES = {
  pending: { color: COLORS.warn, bg: COLORS.warnDim, border: COLORS.warnBorder },
  pending_review: { color: COLORS.warn, bg: COLORS.warnDim, border: COLORS.warnBorder },
  approved: { color: COLORS.green, bg: COLORS.greenDim, border: COLORS.greenBorder },
  approved_waiting_installation: { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' },
  mark_installed: { color: '#22d3ee', bg: 'rgba(34,211,238,0.14)', border: '#22d3ee' },
  completed: { color: '#34d399', bg: 'rgba(52,211,153,0.14)', border: '#34d399' },
  active: { color: COLORS.green, bg: COLORS.greenDim, border: COLORS.greenBorder },
  rejected: { color: COLORS.danger, bg: COLORS.dangerDim, border: COLORS.dangerBorder },
  cancelled: { color: COLORS.textMuted, bg: 'rgba(122,158,122,0.12)', border: COLORS.textMuted },
};

const REGISTRATION_TABS = [
  { key: 'pending_review', label: 'Demandes' },
  { key: 'approved_waiting_installation', label: 'Installation' },
  { key: 'active', label: 'Inscrits' },
  { key: 'rejected', label: 'Refuses' },
];

const FARMER_ACTIVE_REQUEST_STATUSES = new Set(['pending', 'approved', 'approved_waiting_installation', 'mark_installed']);
const FARMER_HISTORY_REQUEST_STATUSES = new Set(['completed', 'rejected', 'cancelled']);
const FARMER_REQUEST_TYPES = [
  { value: 'maintenance_node', label: 'Maintenance zone' },
  { value: 'extension_zone', label: 'Ajouter une zone' },
  { value: 'modification_zone', label: 'Modifier une zone' },
  { value: 'reduction_zone', label: 'Reduire/Supprimer' },
];

const REQUEST_TYPE_LABELS = {
  maintenance_node: 'Maintenance zone',
  extension_zone: 'Ajout de zone',
  modification_zone: 'Modification de zone',
  reduction_zone: 'Reduction / suppression',
};

function toRequestTypeLabel(value) {
  const key = String(value || '').trim().toLowerCase();
  return REQUEST_TYPE_LABELS[key] || (key || '--');
}

const TabItem = ({ active, onPress, icon, label }) => (
  <TouchableOpacity onPress={onPress} className="items-center flex-1 px-1">
    <View className={`p-2 rounded-2xl ${active ? 'bg-smartGold/10' : ''}`}>{icon}</View>
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      className={`text-[9px] font-black mt-1 text-center ${active ? 'text-smartGold' : 'text-smartTextMuted'}`}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

const AdminStatCard = ({ label, value, hint, color = COLORS.gold }) => (
  <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 flex-1">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-wider mb-2">{label}</Text>
    <Text style={{ color }} className="text-2xl font-black">{value}</Text>
    {hint ? <Text className="text-smartTextMuted text-[10px] mt-1">{hint}</Text> : null}
  </View>
);

function formatDate(value) {
  if (!value) return '--';
  try {
    return new Date(value).toLocaleString('fr-FR');
  } catch {
    return String(value);
  }
}

function todayInputDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDateForApi(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return `${clean}T09:00:00`;
  return clean;
}

function toPositiveNumber(value) {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function toHectares(value) {
  const parsed = toPositiveNumber(value);
  if (!parsed) return null;
  return Number(parsed.toFixed(6));
}

function formatArea(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return '--';
  if (amount < 1) {
    const squareMeters = Math.round(amount * 10000);
    return `${squareMeters} m2`;
  }
  const rounded = Number(amount.toFixed(2));
  const display = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return `${display} ha`;
}

function indexToLetters(index) {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function zoneNameToIndex(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const match = raw.match(/^(?:zone\s+)?([a-z]+|\d+)$/i);
  if (!match) return null;
  const val = match[1].toUpperCase();
  if (/^\d+$/.test(val)) {
    return { type: 'num', index: parseInt(val, 10) - 1 };
  }
  let index = 0;
  for (let i = 0; i < val.length; i += 1) {
    index = index * 26 + (val.charCodeAt(i) - 64);
  }
  return { type: 'alpha', index: index - 1 };
}

function buildRegistrationTitle(item) {
  const fullName = `${String(item?.first_name || '').trim()} ${String(item?.last_name || '').trim()}`.trim() || '--';
  const farmName = String(item?.farm_name || '').trim() || 'Ferme non precisee';
  const status = String(item?.status || '').toLowerCase();

  if (status === 'active') return `${fullName} - ${farmName}`;
  if (status === 'rejected') return `Inscription refusee: ${fullName} - ${farmName}`;
  if (status === 'approved_waiting_installation') return `En attente installation: ${fullName} - ${farmName}`;
  return `Demande inscription: ${fullName} - ${farmName}`;
}

function getRequestActions(item) {
  const status = String(item?.status || '').toLowerCase();
  const reqType = String(item?.type || '').toLowerCase();
  const requiresInstallation = INSTALLATION_REQUEST_TYPES.has(reqType);
  const buttons = [];

  if (status === 'pending') {
    buttons.push({
      key: requiresInstallation ? 'approved_waiting_installation' : 'approved',
      label: 'Approuver',
      color: COLORS.green,
    });
    buttons.push({ key: 'rejected', label: 'Refuser', color: COLORS.danger });
  } else if (status === 'approved') {
    if (requiresInstallation) {
      buttons.push({ key: 'approved_waiting_installation', label: 'Planifier installation', color: '#f59e0b' });
    } else {
      buttons.push({ key: 'complete', label: 'Terminer', color: '#34d399' });
    }
    buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: COLORS.danger });
  } else if (status === 'approved_waiting_installation') {
    buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: COLORS.danger });
  } else if (status === 'mark_installed') {
    if (!requiresInstallation) {
      buttons.push({ key: 'complete', label: 'Terminer', color: '#34d399' });
    }
    buttons.push({ key: 'cancelled', label: 'Annuler la demande', color: COLORS.danger });
  }

  return buttons;
}

function isRequestReasonAction(action) {
  const key = String(action || '').toLowerCase();
  return key === 'rejected' || key === 'cancelled';
}

function StatusBadge({ status, labels }) {
  const key = String(status || '').toLowerCase();
  const style = STATUS_TONES[key] || { color: COLORS.textSub, bg: 'transparent', border: COLORS.cardBorder };
  return (
    <View
      style={{ borderColor: style.border, backgroundColor: style.bg }}
      className="border rounded-full px-3 py-1 self-start"
    >
      <Text style={{ color: style.color }} className="text-[10px] font-black uppercase tracking-wider">
        {labels[key] || key}
      </Text>
    </View>
  );
}

function AdminInput({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  multiline = false,
  keyboardType = 'default',
}) {
  return (
    <View className="mb-3">
      <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#5A8070"
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        keyboardType={keyboardType}
        className="bg-smartCard/50 border border-smartCardBorder text-smartText px-4 py-3 rounded-2xl text-sm"
        style={multiline ? { minHeight: 84, textAlignVertical: 'top' } : undefined}
      />
    </View>
  );
}

function ActionChip({ label, color, onPress, active = false, disabled = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={{
        borderColor: color,
        backgroundColor: active ? `${color}22` : 'transparent',
        opacity: disabled ? 0.6 : 1,
      }}
      className="border rounded-xl px-3 py-2"
    >
      <Text style={{ color }} className="text-xs font-black uppercase tracking-wide">
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function ModalContainer({ visible, title, onClose, children, disableClose = false }) {
  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View className="flex-1 bg-black/65 justify-end">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end">
          <View className="bg-smartDark border-t border-smartCardBorder rounded-t-[34px] p-5 pb-10 max-h-[92%]">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-smartText text-lg font-black flex-1 pr-3">{title}</Text>
              <TouchableOpacity onPress={onClose} disabled={disableClose} className="px-3 py-2 rounded-xl border border-smartCardBorder">
                <Text className="text-smartTextSub text-xs font-black uppercase">{disableClose ? '...' : 'Fermer'}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>{children}</ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function AdminDashboardScreen() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalNodes: 0,
    onlineNodes: 0,
    offlineNodes: 0,
    pendingRequests: 0,
    pendingRegistrations: 0,
  });

  const load = useCallback(async () => {
    try {
      setError('');
      const [healthRes, requestsRes, regsRes] = await Promise.all([
        api.get('/api/nodes/health-summary'),
        api.get('/api/admin/requests'),
        api.get('/api/auth/registrations', {
          params: { status: REGISTRATION_QUERY },
        }),
      ]);

      const healthItems = Array.isArray(healthRes?.data?.items) ? healthRes.data.items : [];
      const requests = Array.isArray(requestsRes?.data) ? requestsRes.data : [];
      const registrations = Array.isArray(regsRes?.data) ? regsRes.data : [];

      const onlineNodes = healthItems.filter((n) => n?.is_online).length;
      const totalNodes = healthItems.length;
      const offlineNodes = Math.max(totalNodes - onlineNodes, 0);
      const pendingRequests = requests.filter((r) => ADMIN_ACTIVE_REQUEST_STATUSES.has(String(r?.status || '').toLowerCase())).length;
      const pendingRegistrations = registrations.filter((r) =>
        ['pending_review', 'approved_waiting_installation'].includes(String(r?.status || '').toLowerCase())
      ).length;

      setStats({ totalNodes, onlineNodes, offlineNodes, pendingRequests, pendingRegistrations });
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Erreur chargement dashboard admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <ScrollView className="flex-1 bg-smartDark px-6 pt-6" showsVerticalScrollIndicator={false}>
      <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Admin</Text>
      <Text className="text-smartText text-3xl font-black mb-6">Vue globale</Text>

      {loading ? (
        <View className="py-10 items-center">
          <ActivityIndicator color={COLORS.gold} />
        </View>
      ) : null}

      {error ? (
        <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-4">
          <Text className="text-smartDanger text-xs font-bold">{error}</Text>
        </View>
      ) : null}

      <View className="flex-row gap-3 mb-3">
        <AdminStatCard label="Noeuds totaux" value={stats.totalNodes} color={COLORS.info} />
        <AdminStatCard label="Noeuds en ligne" value={stats.onlineNodes} color={COLORS.green} />
      </View>
      <View className="flex-row gap-3 mb-3">
        <AdminStatCard label="Noeuds hors ligne" value={stats.offlineNodes} color={COLORS.danger} />
        <AdminStatCard label="Demandes actives" value={stats.pendingRequests} color={COLORS.warn} />
      </View>
      <View className="mb-8">
        <AdminStatCard
          label="Inscriptions a traiter"
          value={stats.pendingRegistrations}
          hint="A valider + attente installation"
          color={COLORS.gold}
        />
      </View>
    </ScrollView>
  );
}

function AdminRequestsScreen() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');

  const [selectedItem, setSelectedItem] = useState(null);
  const [pendingAction, setPendingAction] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [actionDate, setActionDate] = useState(todayInputDate());
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      const res = await api.get('/api/admin/requests');
      const all = Array.isArray(res?.data) ? res.data : [];
      const active = all.filter((r) => ADMIN_ACTIVE_REQUEST_STATUSES.has(String(r?.status || '').toLowerCase()));
      setItems(active);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Erreur chargement demandes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 12000);
    return () => clearInterval(id);
  }, [load]);

  const filteredItems = useMemo(() => {
    const q = String(search || '').trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const payload = item?.payload_json || {};
      const fields = [
        item?.title,
        item?.description,
        item?.farmer_name,
        item?.farmer_email,
        item?.farmer_phone,
        item?.farm_name,
        item?.zone_name,
        payload?.contact_email,
        payload?.contact_phone,
      ];
      return fields.some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [items, search]);

  const openAction = (item, action) => {
    setSelectedItem(item);
    setPendingAction(action);
    setAdminPassword('');
    setActionDate(todayInputDate());
    setReason('');
    setModalError('');
  };

  const closeModal = () => {
    if (busy) return;
    setSelectedItem(null);
    setPendingAction('');
    setAdminPassword('');
    setActionDate(todayInputDate());
    setReason('');
    setModalError('');
  };

  const confirmAction = async () => {
    if (!selectedItem || !pendingAction) return;
    const cleanPassword = String(adminPassword || '').trim();
    const cleanReason = String(reason || '').trim();
    const cleanDate = String(actionDate || '').trim();

    if (!cleanPassword) {
      setModalError('Mot de passe admin obligatoire.');
      return;
    }
    if (isRequestReasonAction(pendingAction)) {
      if (!cleanReason) {
        setModalError(pendingAction === 'cancelled' ? 'Raison d annulation obligatoire.' : 'Raison de refus obligatoire.');
        return;
      }
    } else if (!cleanDate) {
      setModalError('Date action obligatoire.');
      return;
    }

    const note = isRequestReasonAction(pendingAction) ? cleanReason : cleanDate;
    const requestId = selectedItem.id;
    let endpoint = '';
    let method = 'PATCH';
    let body = {};

    if (pendingAction === 'mark_installed') {
      endpoint = `/api/admin/requests/${requestId}/mark-installed`;
      method = 'POST';
      body = { status: 'mark_installed', note, admin_password: cleanPassword };
    } else if (pendingAction === 'complete') {
      endpoint = `/api/admin/requests/${requestId}/complete`;
      method = 'POST';
      body = { status: 'completed', note, admin_password: cleanPassword };
    } else {
      endpoint = `/api/admin/requests/${requestId}/status`;
      body = { status: pendingAction, note, admin_password: cleanPassword };
    }

    try {
      setBusy(true);
      setModalError('');
      await api.request({ url: endpoint, method, data: body });
      closeModal();
      load();
    } catch (e) {
      setModalError(e?.response?.data?.detail || e?.message || 'Action admin impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ScrollView className="flex-1 bg-smartDark px-6 pt-6" showsVerticalScrollIndicator={false}>
        <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Admin</Text>
        <Text className="text-smartText text-3xl font-black mb-6">Demandes</Text>

        <View className="bg-smartCard border border-smartCardBorder rounded-2xl px-4 py-3 mb-4 flex-row items-center">
          <Search size={16} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Recherche: agriculteur, email, ferme, zone"
            placeholderTextColor="#5A8070"
            className="flex-1 text-smartText ml-3"
          />
        </View>

        {loading ? <ActivityIndicator color={COLORS.gold} /> : null}
        {error ? (
          <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-4">
            <Text className="text-smartDanger text-xs font-bold">{error}</Text>
          </View>
        ) : null}

        {filteredItems.map((item) => {
          const actions = getRequestActions(item);
          return (
            <View key={item.id} className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-3">
              <View className="flex-row justify-between items-start gap-2">
                <View className="flex-1 pr-2">
                  <Text className="text-smartText font-black">{item.title || item.type}</Text>
                  <Text className="text-smartTextSub text-xs mt-1">{item.farmer_name || item.farmer_email || 'Agriculteur'}</Text>
                  <Text className="text-smartTextMuted text-[10px] mt-1">
                    {item.farm_name || '--'} | {item.zone_name || '--'}
                  </Text>
                  <Text className="text-smartTextMuted text-[10px] mt-1">Maj: {formatDate(item.updated_at)}</Text>
                </View>
                <StatusBadge status={item.status} labels={REQUEST_STATUS_LABELS} />
              </View>

              {actions.length ? (
                <View className="flex-row flex-wrap gap-2 mt-3">
                  {actions.map((action) => (
                    <ActionChip
                      key={action.key}
                      label={action.label}
                      color={action.color}
                      onPress={() => openAction(item, action.key)}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}

        {!loading && !filteredItems.length ? (
          <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4">
            <Text className="text-smartTextSub text-xs">Aucune demande active.</Text>
          </View>
        ) : null}
      </ScrollView>

      <ModalContainer
        visible={!!selectedItem}
        title={selectedItem ? `${selectedItem.title || selectedItem.type}` : 'Action demande'}
        onClose={closeModal}
        disableClose={busy}
      >
        {selectedItem ? (
          <View>
            <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-3 mb-3">
              <Text className="text-smartTextSub text-xs">Agriculteur: {selectedItem.farmer_name || selectedItem.farmer_email || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Ferme: {selectedItem.farm_name || '--'} | Zone: {selectedItem.zone_name || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Type: {toRequestTypeLabel(selectedItem.type)} | Statut: {REQUEST_STATUS_LABELS[String(selectedItem.status || '').toLowerCase()] || selectedItem.status}</Text>
            </View>

            {INSTALLATION_REQUEST_TYPES.has(String(selectedItem.type || '').toLowerCase()) && ['approved_waiting_installation', 'mark_installed'].includes(String(selectedItem.status || '').toLowerCase()) ? (
              <View className="bg-smartWarnDim border border-smartWarnBorder rounded-2xl p-3 mb-3">
                <Text className="text-smartWarn text-xs font-bold">
                  Confirmation automatique: la demande sera cloturee apres reception des donnees reelles du noeud installe.
                </Text>
              </View>
            ) : null}

            <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Action admin</Text>
            <View className="flex-row flex-wrap gap-2 mb-3">
              {getRequestActions(selectedItem).map((action) => (
                <ActionChip
                  key={action.key}
                  label={action.label}
                  color={action.color}
                  active={pendingAction === action.key}
                  onPress={() => {
                    setPendingAction(action.key);
                    setModalError('');
                  }}
                  disabled={busy}
                />
              ))}
            </View>

            {!!pendingAction ? (
              <View className="bg-smartCard/60 border border-smartCardBorder rounded-2xl p-3 mb-3">
                {isRequestReasonAction(pendingAction) ? (
                  <AdminInput
                    label={pendingAction === 'cancelled' ? 'Raison d annulation' : 'Raison de refus'}
                    value={reason}
                    onChangeText={setReason}
                    placeholder={pendingAction === 'cancelled' ? 'Expliquer pourquoi la demande est annulee' : 'Expliquer pourquoi la demande est refusee'}
                    multiline
                  />
                ) : (
                  <AdminInput
                    label="Date action (AAAA-MM-JJ)"
                    value={actionDate}
                    onChangeText={setActionDate}
                    placeholder="2026-05-04"
                  />
                )}
                <AdminInput
                  label="Mot de passe admin"
                  value={adminPassword}
                  onChangeText={setAdminPassword}
                  secureTextEntry
                  placeholder="Mot de passe admin"
                />
              </View>
            ) : null}

            {modalError ? (
              <View className="bg-smartDangerDim border border-smartDangerBorder rounded-2xl p-3 mb-3">
                <Text className="text-smartDanger text-xs font-bold">{modalError}</Text>
              </View>
            ) : null}

            <View className="flex-row gap-2 mt-2">
              <TouchableOpacity onPress={closeModal} disabled={busy} className="flex-1 py-3 rounded-2xl border border-smartCardBorder items-center">
                <Text className="text-smartTextSub text-xs font-black uppercase tracking-widest">{busy ? '...' : 'Fermer'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmAction}
                disabled={busy || !pendingAction}
                className="flex-1 py-3 rounded-2xl border border-smartGold bg-smartGold/20 items-center flex-row justify-center"
              >
                <ShieldCheck size={16} color={COLORS.gold} />
                <Text className="text-smartGold text-xs font-black uppercase tracking-widest ml-2">
                  {busy ? 'Traitement...' : 'Confirmer'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ModalContainer>
    </>
  );
}

function AdminRegistrationsScreen() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [activeTab, setActiveTab] = useState('pending_review');
  const [search, setSearch] = useState('');

  const [detailsItem, setDetailsItem] = useState(null);
  const [pendingAction, setPendingAction] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [actionDate, setActionDate] = useState(todayInputDate());
  const [plannedInstallationAt, setPlannedInstallationAt] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const res = await api.get('/api/auth/registrations', {
        params: { status: REGISTRATION_QUERY },
      });
      const all = Array.isArray(res?.data) ? res.data : [];
      setItems(all);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Erreur chargement inscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 12000);
    return () => clearInterval(id);
  }, [load]);

  const counts = useMemo(() => {
    const base = { pending_review: 0, approved_waiting_installation: 0, active: 0, rejected: 0 };
    items.forEach((item) => {
      const key = String(item?.status || '').toLowerCase();
      if (key in base) base[key] += 1;
    });
    return base;
  }, [items]);

  const filteredItems = useMemo(() => {
    const byStatus = items.filter((item) => String(item?.status || '').toLowerCase() === activeTab);
    const q = String(search || '').trim().toLowerCase();
    if (!q) return byStatus;
    return byStatus.filter((item) => {
      const fields = [
        item?.phone,
        item?.email,
        item?.farm_name,
        item?.first_name,
        item?.last_name,
      ];
      return fields.some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [activeTab, items, search]);

  const openDetails = (item) => {
    setDetailsItem(item);
    setPendingAction('');
    setAdminPassword('');
    setActionDate(todayInputDate());
    setPlannedInstallationAt('');
    setReason('');
    setModalError('');
  };

  const closeDetails = () => {
    if (busy) return;
    setDetailsItem(null);
    setPendingAction('');
    setAdminPassword('');
    setActionDate(todayInputDate());
    setPlannedInstallationAt('');
    setReason('');
    setModalError('');
  };

  const applyRegistrationAction = async () => {
    if (!detailsItem || !pendingAction) return;
    const cleanPassword = String(adminPassword || '').trim();
    const cleanReason = String(reason || '').trim();
    const cleanActionDate = String(actionDate || '').trim();
    const planned = normalizeDateForApi(plannedInstallationAt);

    if (!cleanPassword) {
      setModalError('Mot de passe admin obligatoire.');
      return;
    }
    if (pendingAction === 'reject' || pendingAction === 'deactivate') {
      if (!cleanReason) {
        setModalError('Raison obligatoire pour cette action.');
        return;
      }
    } else if (!cleanActionDate) {
      setModalError('Date action obligatoire.');
      return;
    }
    if (pendingAction === 'approve' && !planned) {
      setModalError('Date installation prevue obligatoire.');
      return;
    }

    try {
      setBusy(true);
      setModalError('');
      const id = detailsItem.id;

      if (pendingAction === 'approve' || pendingAction === 'reject') {
        await api.patch(`/api/auth/registrations/${id}/review`, {
          action: pendingAction,
          note: pendingAction === 'reject' ? cleanReason : cleanActionDate,
          admin_password: cleanPassword,
          planned_installation_at: pendingAction === 'approve' ? planned : null,
        });
      } else if (pendingAction === 'deactivate') {
        await api.patch(`/api/auth/registrations/${id}/deactivate`, {
          note: cleanReason,
          admin_password: cleanPassword,
        });
      }

      closeDetails();
      load();
    } catch (e) {
      setModalError(e?.response?.data?.detail || e?.message || 'Action admin impossible.');
    } finally {
      setBusy(false);
    }
  };

  const detailsStatus = String(detailsItem?.status || '').toLowerCase();
  const canApprove = detailsStatus === 'pending_review';
  const waitingInstallation = detailsStatus === 'approved_waiting_installation';
  const canDeactivate = detailsStatus === 'active';
  const canManageRegistration = canApprove || canDeactivate;

  return (
    <>
      <ScrollView className="flex-1 bg-smartDark px-6 pt-6" showsVerticalScrollIndicator={false}>
        <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Admin</Text>
        <Text className="text-smartText text-3xl font-black mb-4">Inscriptions</Text>

        <View className="flex-row flex-wrap gap-2 mb-3">
          {REGISTRATION_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={{ borderColor: active ? COLORS.gold : COLORS.cardBorder }}
                className={`px-3 py-2 rounded-full border ${active ? 'bg-smartGold/20' : 'bg-smartCard'}`}
              >
                <Text className={`text-xs font-black ${active ? 'text-smartGold' : 'text-smartText'}`}>
                  {tab.label} ({counts[tab.key] || 0})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View className="bg-smartCard border border-smartCardBorder rounded-2xl px-4 py-3 mb-4 flex-row items-center">
          <Search size={16} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Filtrer: telephone / email / ferme"
            placeholderTextColor="#5A8070"
            className="flex-1 text-smartText ml-3"
          />
        </View>

        {loading ? <ActivityIndicator color={COLORS.gold} /> : null}
        {error ? (
          <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-4">
            <Text className="text-smartDanger text-xs font-bold">{error}</Text>
          </View>
        ) : null}

        {filteredItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            onPress={() => openDetails(item)}
            className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-3"
            activeOpacity={0.9}
          >
            <View className="flex-row justify-between items-start gap-2">
              <View className="flex-1 pr-2">
                <Text className="text-smartText font-black">{buildRegistrationTitle(item)}</Text>
                <Text className="text-smartTextSub text-xs mt-1">{item.email || '--'}</Text>
                <Text className="text-smartTextMuted text-[10px] mt-1">{item.farm_name || '--'} | Cree le {formatDate(item.created_at)}</Text>
              </View>
              <StatusBadge status={item.status} labels={REGISTRATION_STATUS_LABELS} />
            </View>
          </TouchableOpacity>
        ))}

        {!loading && !filteredItems.length ? (
          <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4">
            <Text className="text-smartTextSub text-xs">Aucune inscription dans cette section.</Text>
          </View>
        ) : null}
      </ScrollView>

      <ModalContainer
        visible={!!detailsItem}
        title={detailsItem ? buildRegistrationTitle(detailsItem) : 'Inscription'}
        onClose={closeDetails}
        disableClose={busy}
      >
        {detailsItem ? (
          <View>
            <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-3 mb-3">
              <Text className="text-smartTextSub text-xs">Email: {detailsItem.email || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Telephone: {detailsItem.phone || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Ferme: {detailsItem.farm_name || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Surface: {detailsItem.total_surface ?? '--'} ha</Text>
              <Text className="text-smartTextSub text-xs mt-1">Sol: {detailsItem.soil_type || '--'}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Cree le: {formatDate(detailsItem.created_at)}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Valide le: {formatDate(detailsItem.approved_at)}</Text>
              <Text className="text-smartTextSub text-xs mt-1">Installation terminee: {formatDate(detailsItem.installation_completed_at)}</Text>
            </View>

            {waitingInstallation ? (
              <View className="bg-smartWarnDim border border-smartWarnBorder rounded-2xl p-3 mb-3">
                <Text className="text-smartWarn text-xs font-bold">
                  Activation automatique apres installation reelle: le compte sera active lorsque les premieres donnees capteurs seront recues.
                </Text>
              </View>
            ) : null}

            {canManageRegistration ? (
              <>
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Action admin</Text>
                <View className="flex-row flex-wrap gap-2 mb-3">
                  {canApprove ? (
                    <>
                      <ActionChip
                        label="Approuver"
                        color={COLORS.green}
                        active={pendingAction === 'approve'}
                        onPress={() => {
                          setPendingAction('approve');
                          setModalError('');
                        }}
                        disabled={busy}
                      />
                      <ActionChip
                        label="Refuser"
                        color={COLORS.danger}
                        active={pendingAction === 'reject'}
                        onPress={() => {
                          setPendingAction('reject');
                          setModalError('');
                        }}
                        disabled={busy}
                      />
                    </>
                  ) : null}
                  {canDeactivate ? (
                    <ActionChip
                      label="Desactiver client"
                      color={COLORS.danger}
                      active={pendingAction === 'deactivate'}
                      onPress={() => {
                        setPendingAction('deactivate');
                        setModalError('');
                      }}
                      disabled={busy}
                    />
                  ) : null}
                </View>
              </>
            ) : null}

            {!!pendingAction ? (
              <View className="bg-smartCard/60 border border-smartCardBorder rounded-2xl p-3 mb-3">
                {(pendingAction === 'reject' || pendingAction === 'deactivate') ? (
                  <AdminInput
                    label="Raison"
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Ecrire la raison"
                    multiline
                  />
                ) : (
                  <AdminInput
                    label="Date action (AAAA-MM-JJ)"
                    value={actionDate}
                    onChangeText={setActionDate}
                    placeholder="2026-05-04"
                  />
                )}

                {pendingAction === 'approve' ? (
                  <View>
                    <AdminInput
                      label="Date installation prevue (AAAA-MM-JJ)"
                      value={plannedInstallationAt}
                      onChangeText={setPlannedInstallationAt}
                      placeholder="2026-05-10"
                    />
                    <View className="flex-row items-center mb-2">
                      <CalendarDays size={14} color={COLORS.textMuted} />
                      <Text className="text-smartTextMuted text-[10px] ml-2">
                        Cette date sera envoyee au client par email.
                      </Text>
                    </View>
                  </View>
                ) : null}

                <AdminInput
                  label="Mot de passe admin"
                  value={adminPassword}
                  onChangeText={setAdminPassword}
                  secureTextEntry
                  placeholder="Mot de passe admin"
                />
              </View>
            ) : null}

            {modalError ? (
              <View className="bg-smartDangerDim border border-smartDangerBorder rounded-2xl p-3 mb-3">
                <Text className="text-smartDanger text-xs font-bold">{modalError}</Text>
              </View>
            ) : null}

            <View className="flex-row gap-2 mt-2">
              <TouchableOpacity onPress={closeDetails} disabled={busy} className="flex-1 py-3 rounded-2xl border border-smartCardBorder items-center">
                <Text className="text-smartTextSub text-xs font-black uppercase tracking-widest">{busy ? '...' : 'Fermer'}</Text>
              </TouchableOpacity>
              {canManageRegistration ? (
                <TouchableOpacity
                  onPress={applyRegistrationAction}
                  disabled={busy || !pendingAction}
                  className="flex-1 py-3 rounded-2xl border border-smartGold bg-smartGold/20 items-center flex-row justify-center"
                >
                  <ShieldCheck size={16} color={COLORS.gold} />
                  <Text className="text-smartGold text-xs font-black uppercase tracking-widest ml-2">
                    {busy ? 'Traitement...' : 'Confirmer'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}
      </ModalContainer>
    </>
  );
}

function FarmerRequestsScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [zones, setZones] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [listMode, setListMode] = useState('active');

  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    password: '',
    error: '',
    busy: false,
    body: null,
  });

  const [form, setForm] = useState({
    type: 'maintenance_node',
    description: '',
    selectedMaintenanceZoneId: '',
    extensionZoneName: '',
    extensionCultureType: '',
    extensionSurface: '',
    extensionSoilType: '',
    modificationZoneId: '',
    modificationSurface: '',
    reductionZoneId: '',
    reductionMode: 'reduce',
    reductionNewSurface: '',
  });

  const loadRequests = useCallback(async () => {
    try {
      setError('');
      const res = await api.get('/api/requests/my');
      const list = Array.isArray(res?.data) ? res.data : [];
      setItems(list);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Erreur chargement demandes.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadZones = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await api.get(`/api/zones/user/${user.id}`);
      const list = Array.isArray(res?.data) ? res.data : [];
      setZones(list);
    } catch {
      setZones([]);
    }
  }, [user?.id]);

  useEffect(() => {
    loadRequests();
    loadZones();
    const id = setInterval(loadRequests, 12000);
    return () => clearInterval(id);
  }, [loadRequests, loadZones]);

  const nextAutoZoneName = useMemo(() => {
    const infos = (zones || []).map((zone) => zoneNameToIndex(zone?.name)).filter((info) => info != null);
    const useAlpha = infos.some(i => i.type === 'alpha') || !infos.length;
    const maxIdx = infos.length ? Math.max(...infos.map(i => i.index)) : (zones.length - 1);
    const nextIdx = maxIdx + 1;
    
    if (useAlpha) {
      return `Zone ${indexToLetters(nextIdx)}`;
    }
    return `Zone ${nextIdx + 1}`;
  }, [zones]);

  useEffect(() => {
    setForm((current) => {
      if (current.type !== 'extension_zone') return current;
      if (current.extensionZoneName === nextAutoZoneName) return current;
      return { ...current, extensionZoneName: nextAutoZoneName };
    });
  }, [form.type, nextAutoZoneName]);

  const selectedMaintenanceZone = useMemo(
    () => zones.find((zone) => String(zone.id) === String(form.selectedMaintenanceZoneId)) || null,
    [zones, form.selectedMaintenanceZoneId]
  );
  const selectedModificationZone = useMemo(
    () => zones.find((zone) => String(zone.id) === String(form.modificationZoneId)) || null,
    [zones, form.modificationZoneId]
  );
  const selectedReductionZone = useMemo(
    () => zones.find((zone) => String(zone.id) === String(form.reductionZoneId)) || null,
    [zones, form.reductionZoneId]
  );

  const visibleItems = useMemo(() => {
    if (listMode === 'history') {
      return items.filter((item) => FARMER_HISTORY_REQUEST_STATUSES.has(String(item?.status || '').toLowerCase()));
    }
    return items.filter((item) => FARMER_ACTIVE_REQUEST_STATUSES.has(String(item?.status || '').toLowerCase()));
  }, [items, listMode]);

  const getFarmerStatusLabel = useCallback((status) => {
    const key = String(status || '').toLowerCase();
    if (['approved', 'approved_waiting_installation', 'mark_installed'].includes(key)) return 'En cours installation';
    return REQUEST_STATUS_LABELS[key] || key;
  }, []);

  const resetForm = useCallback(() => {
    setForm({
      type: 'maintenance_node',
      description: '',
      selectedMaintenanceZoneId: '',
      extensionZoneName: nextAutoZoneName,
      extensionCultureType: '',
      extensionSurface: '',
      extensionSoilType: '',
      modificationZoneId: '',
      modificationSurface: '',
      reductionZoneId: '',
      reductionMode: 'reduce',
      reductionNewSurface: '',
    });
  }, [nextAutoZoneName]);

  const onConfirmRequestWithPassword = async () => {
    if (!confirmModal.password.trim()) {
      setConfirmModal(c => ({ ...c, error: 'Mot de passe requis.' }));
      return;
    }
    setConfirmModal(c => ({ ...c, busy: true, error: '' }));
    try {
      // Verify password
      const authRes = await api.post('/api/auth/reauth', { password: confirmModal.password });
      if (!authRes.data?.valid) {
        throw new Error('Mot de passe incorrect.');
      }

      // If valid, send request
      await api.post('/api/requests', confirmModal.body);
      
      resetForm();
      setShowCreate(false);
      setConfirmModal({ visible: false, password: '', error: '', busy: false, body: null });
      await loadRequests();
      await loadZones();
      alert('Demande envoyee avec succes. Un email de confirmation vous a ete envoye.');
    } catch (e) {
      setConfirmModal(c => ({ ...c, error: e?.response?.data?.detail || e?.message || 'Erreur de confirmation.' }));
    } finally {
      setConfirmModal(c => ({ ...c, busy: false }));
    }
  };

  const onCreateRequest = useCallback(async () => {
    setError('');
    const farmId = user?.farmId || user?.farm?.id || null;
    try {
      let body = null;
      const type = form.type;
      const description = String(form.description || '').trim() || null;

      if (type === 'maintenance_node') {
        const zoneId = Number(form.selectedMaintenanceZoneId);
        if (!Number.isInteger(zoneId) || zoneId <= 0) throw new Error('Choisis une zone concernee.');
        const zoneName = selectedMaintenanceZone?.name || `Zone ${zoneId}`;
        body = {
          type,
          farm_id: farmId,
          zone_id: zoneId,
          node_id: null,
          title: `Demande maintenance - ${zoneName}`,
          description: null,
          payload_json: { selected_zone_name: zoneName },
        };
      }

      if (type === 'extension_zone') {
        const requestedSurface = toHectares(form.extensionSurface);
        const requestedZoneName = String(nextAutoZoneName || '').trim();
        if (!requestedZoneName) throw new Error('Nom de la nouvelle zone obligatoire.');
        if (!String(form.extensionCultureType || '').trim()) throw new Error('Type de culture obligatoire.');
        if (!String(form.extensionSoilType || '').trim()) throw new Error('Type de sol obligatoire.');
        if (!requestedSurface) throw new Error('Surface demandee invalide.');
        body = {
          type,
          farm_id: farmId,
          zone_id: null,
          node_id: null,
          title: `Demande ajout zone - ${requestedZoneName}`,
          description,
          payload_json: {
            requested_zone_name: requestedZoneName,
            culture_type: String(form.extensionCultureType || '').trim(),
            requested_surface: requestedSurface,
            soil_type: String(form.extensionSoilType || '').trim(),
          },
        };
      }

      if (type === 'modification_zone') {
        const zoneId = Number(form.modificationZoneId);
        if (!Number.isInteger(zoneId) || zoneId <= 0) throw new Error('Choisis une zone a modifier.');
        const desiredSurface = toHectares(form.modificationSurface);
        if (!desiredSurface) throw new Error('Nouvelle surface invalide.');
        body = {
          type,
          farm_id: farmId,
          zone_id: zoneId,
          node_id: null,
          title: `Demande modification - ${selectedModificationZone?.name || `Zone ${zoneId}`}`,
          description,
          payload_json: {
            desired_changes: {
              surface: desiredSurface,
            },
          },
        };
      }

      if (type === 'reduction_zone') {
        const zoneId = Number(form.reductionZoneId);
        if (!Number.isInteger(zoneId) || zoneId <= 0) throw new Error('Choisis une zone.');
        const mode = form.reductionMode === 'remove' ? 'remove' : 'reduce';
        const payloadJson = { action_mode: mode };
        if (mode === 'reduce') {
          const newSurface = toHectares(form.reductionNewSurface);
          if (!newSurface) throw new Error('Nouvelle surface invalide.');
          const currentSurface = Number(selectedReductionZone?.surface);
          if (Number.isFinite(currentSurface) && newSurface >= currentSurface) {
            throw new Error(`La nouvelle surface doit etre inferieure a ${formatArea(currentSurface)}.`);
          }
          payloadJson.new_surface = newSurface;
        }
        body = {
          type,
          farm_id: farmId,
          zone_id: zoneId,
          node_id: null,
          title: `Demande reduction - ${selectedReductionZone?.name || `Zone ${zoneId}`}`,
          description,
          payload_json: payloadJson,
        };
      }

      if (!body) throw new Error('Type de demande invalide.');

      setConfirmModal({
        visible: true,
        password: '',
        error: '',
        busy: false,
        body,
      });
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || 'Creation de demande impossible.');
    }
  }, [
    form,
    selectedMaintenanceZone?.name,
    selectedModificationZone?.name,
    selectedReductionZone?.name,
    selectedReductionZone?.surface,
    nextAutoZoneName,
    user?.farm?.id,
    user?.farmId,
  ]);

  const renderDetails = useCallback((item) => {
    const payload = item?.payload_json || {};
    const type = String(item?.type || '').toLowerCase();
    const rows = [];

    if (type === 'maintenance_node') {
      const zoneName = payload?.node_snapshot?.zone_name || payload?.zone_snapshot?.name || payload?.selected_zone_name;
      if (zoneName) rows.push(`Zone: ${zoneName}`);
    } else if (type === 'extension_zone') {
      if (payload.requested_zone_name) rows.push(`Nouvelle zone: ${payload.requested_zone_name}`);
      if (payload.culture_type) rows.push(`Culture: ${payload.culture_type}`);
      if (payload.requested_surface != null) rows.push(`Surface: ${formatArea(payload.requested_surface)}`);
      if (payload.soil_type) rows.push(`Sol: ${payload.soil_type}`);
    } else if (type === 'modification_zone') {
      const desired = payload.desired_changes || {};
      if (desired.surface != null) rows.push(`Nouvelle surface: ${formatArea(desired.surface)}`);
      if (desired.name) rows.push(`Nouveau nom: ${desired.name}`);
    } else if (type === 'reduction_zone') {
      if (payload.action_mode) rows.push(`Action: ${payload.action_mode}`);
      if (payload.new_surface != null) rows.push(`Nouvelle surface: ${formatArea(payload.new_surface)}`);
    }

    if (!rows.length) return null;
    return (
      <View className="mt-2">
        {rows.map((line) => (
          <Text key={line} className="text-sky-200 text-[11px] mb-1">{line}</Text>
        ))}
      </View>
    );
  }, []);

  return (
    <ScrollView className="flex-1 bg-smartDark px-6 pt-6" showsVerticalScrollIndicator={false}>
      <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Agriculteur</Text>
      <Text className="text-smartText text-3xl font-black mb-4">Mes demandes</Text>

      <View className="flex-row gap-2 mb-3">
        <TouchableOpacity
          onPress={() => setListMode('active')}
          className={`px-3 py-2 rounded-full border ${listMode === 'active' ? 'bg-smartGold/20 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
        >
          <Text className={`text-xs font-black ${listMode === 'active' ? 'text-smartGold' : 'text-smartText'}`}>Actives</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setListMode('history')}
          className={`px-3 py-2 rounded-full border ${listMode === 'history' ? 'bg-smartGold/20 border-smartGold' : 'bg-smartCard border-smartCardBorder'}`}
        >
          <Text className={`text-xs font-black ${listMode === 'history' ? 'text-smartGold' : 'text-smartText'}`}>Historique</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setShowCreate((v) => !v)}
          className="ml-auto px-3 py-2 rounded-full border border-smartGreenBorder bg-smartGreenDim"
        >
          <Text className="text-smartGreen text-xs font-black">{showCreate ? 'Fermer' : '+ Nouvelle demande'}</Text>
        </TouchableOpacity>
      </View>

      {showCreate ? (
        <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-4">
          <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Type de demande</Text>
          <View className="flex-row flex-wrap gap-2 mb-3">
            {FARMER_REQUEST_TYPES.map((item) => (
              <ActionChip
                key={item.value}
                label={item.label}
                color={form.type === item.value ? COLORS.gold : COLORS.textMuted}
                active={form.type === item.value}
                onPress={() =>
                  setForm((current) => ({
                    ...current,
                    type: item.value,
                    description: item.value === 'maintenance_node' ? '' : current.description,
                    extensionZoneName: item.value === 'extension_zone' ? nextAutoZoneName : current.extensionZoneName,
                  }))
                }
              />
            ))}
          </View>

          {form.type === 'maintenance_node' ? (
            <>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Zone concernee</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {zones.map((zone) => (
                  <ActionChip
                    key={zone.id}
                    label={zone.name || `Zone ${zone.id}`}
                    color={String(form.selectedMaintenanceZoneId) === String(zone.id) ? COLORS.gold : COLORS.textMuted}
                    active={String(form.selectedMaintenanceZoneId) === String(zone.id)}
                    onPress={() => setForm((current) => ({ ...current, selectedMaintenanceZoneId: String(zone.id) }))}
                  />
                ))}
              </View>
            </>
          ) : null}

          {form.type === 'extension_zone' ? (
            <>
              <View className="mb-3">
                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Nouvelle zone</Text>
                <View className="bg-smartCard/50 border border-smartCardBorder px-4 py-3 rounded-2xl">
                  <Text className="text-smartGold text-base font-black">{nextAutoZoneName}</Text>
                </View>
              </View>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Culture</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {CROPS_LIST.map((crop) => (
                  <ActionChip
                    key={crop}
                    label={crop}
                    color={form.extensionCultureType === crop ? COLORS.gold : COLORS.textMuted}
                    active={form.extensionCultureType === crop}
                    onPress={() => setForm((current) => ({ ...current, extensionCultureType: crop }))}
                  />
                ))}
              </View>

              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Type de sol</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {SIGNUP_SOIL_TYPES.map((soil) => (
                  <ActionChip
                    key={soil}
                    label={soil}
                    color={form.extensionSoilType === soil ? COLORS.gold : COLORS.textMuted}
                    active={form.extensionSoilType === soil}
                    onPress={() => setForm((current) => ({ ...current, extensionSoilType: soil }))}
                  />
                ))}
              </View>
              <AdminInput
                label="Surface (ha)"
                value={form.extensionSurface}
                onChangeText={(value) => setForm((current) => ({ ...current, extensionSurface: value }))}
                placeholder="2"
                keyboardType="numeric"
              />
            </>
          ) : null}

          {form.type === 'modification_zone' ? (
            <>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Zone a modifier</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {zones.map((zone) => (
                  <ActionChip
                    key={zone.id}
                    label={zone.name || `Zone ${zone.id}`}
                    color={String(form.modificationZoneId) === String(zone.id) ? COLORS.gold : COLORS.textMuted}
                    active={String(form.modificationZoneId) === String(zone.id)}
                    onPress={() => setForm((current) => ({ ...current, modificationZoneId: String(zone.id) }))}
                  />
                ))}
              </View>
              <AdminInput
                label="Nouvelle surface (ha)"
                value={form.modificationSurface}
                onChangeText={(value) => setForm((current) => ({ ...current, modificationSurface: value }))}
                placeholder="3"
                keyboardType="numeric"
              />
            </>
          ) : null}

          {form.type === 'reduction_zone' ? (
            <>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Zone concernee</Text>
              <View className="flex-row flex-wrap gap-2 mb-3">
                {zones.map((zone) => (
                  <ActionChip
                    key={zone.id}
                    label={zone.name || `Zone ${zone.id}`}
                    color={String(form.reductionZoneId) === String(zone.id) ? COLORS.gold : COLORS.textMuted}
                    active={String(form.reductionZoneId) === String(zone.id)}
                    onPress={() => setForm((current) => ({ ...current, reductionZoneId: String(zone.id) }))}
                  />
                ))}
              </View>
              <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">Action</Text>
              <View className="flex-row gap-2 mb-3">
                <ActionChip
                  label="Reduire"
                  color={form.reductionMode === 'reduce' ? COLORS.gold : COLORS.textMuted}
                  active={form.reductionMode === 'reduce'}
                  onPress={() => setForm((current) => ({ ...current, reductionMode: 'reduce' }))}
                />
                <ActionChip
                  label="Supprimer"
                  color={form.reductionMode === 'remove' ? COLORS.gold : COLORS.textMuted}
                  active={form.reductionMode === 'remove'}
                  onPress={() => setForm((current) => ({ ...current, reductionMode: 'remove' }))}
                />
              </View>
              {form.reductionMode === 'reduce' ? (
                <AdminInput
                  label="Nouvelle surface (ha)"
                  value={form.reductionNewSurface}
                  onChangeText={(value) => setForm((current) => ({ ...current, reductionNewSurface: value }))}
                  placeholder="1.5"
                  keyboardType="numeric"
                />
              ) : null}
            </>
          ) : null}

          {form.type !== 'maintenance_node' ? (
            <AdminInput
              label="Description (optionnelle)"
              value={form.description}
              onChangeText={(value) => setForm((current) => ({ ...current, description: value }))}
              placeholder="Ajoutez plus de details pour accelerer et faciliter l'acceptation de la demande"
              multiline
            />
          ) : null}

          <TouchableOpacity
            onPress={onCreateRequest}
            disabled={submitting}
            className="py-3 rounded-2xl border border-smartGold bg-smartGold/20 items-center mt-1"
          >
            <Text className="text-smartGold text-xs font-black uppercase tracking-widest">
              {submitting ? 'Envoi...' : 'Envoyer demande'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Modal transparent visible={confirmModal.visible} animationType="fade">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
          <View className="flex-1 bg-smartDark/90 items-center justify-center p-6">
            <View className="bg-smartCard border border-smartCardBorder rounded-3xl p-6 w-full max-w-sm">
              <View className="items-center mb-4">
                <View className="bg-smartGold/10 p-4 rounded-full mb-3">
                  <ShieldCheck size={32} color={COLORS.gold} />
                </View>
                <Text className="text-smartText text-xl font-black text-center">Confirmation</Text>
                <Text className="text-smartTextSub text-xs text-center mt-1">
                  Saisis ton mot de passe pour confirmer l'envoi de cette demande.
                </Text>
              </View>

              <TextInput
                secureTextEntry
                placeholder="Ton mot de passe"
                placeholderTextColor={COLORS.textMuted}
                className="bg-smartDark border border-smartCardBorder rounded-2xl p-4 text-smartText mb-3"
                value={confirmModal.password}
                onChangeText={(v) => setConfirmModal((c) => ({ ...c, password: v }))}
              />

              {confirmModal.error ? (
                <Text className="text-red-400 text-[10px] font-bold text-center mb-3 uppercase tracking-wider">
                  {confirmModal.error}
                </Text>
              ) : null}

              <View className="flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setConfirmModal({ visible: false, password: '', error: '', busy: false, body: null })}
                  disabled={confirmModal.busy}
                  className="flex-1 py-4 rounded-2xl bg-smartCard border border-smartCardBorder items-center"
                >
                  <Text className="text-smartTextSub text-xs font-black uppercase tracking-widest">Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={onConfirmRequestWithPassword}
                  disabled={confirmModal.busy}
                  className="flex-1 py-4 rounded-2xl bg-smartGold/20 border border-smartGold items-center"
                >
                  <Text className="text-smartGold text-xs font-black uppercase tracking-widest">
                    {confirmModal.busy ? '...' : 'Confirmer'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {loading ? <ActivityIndicator color={COLORS.gold} /> : null}
      {error ? (
        <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-4">
          <Text className="text-smartDanger text-xs font-bold">{error}</Text>
        </View>
      ) : null}

      {visibleItems.map((item) => {
        const statusKey = String(item?.status || '').toLowerCase();
        const statusLabel = getFarmerStatusLabel(statusKey);
        const tone = ['approved', 'approved_waiting_installation', 'mark_installed'].includes(statusKey)
          ? { color: '#f59e0b', bg: 'rgba(245,158,11,0.14)', border: '#f59e0b' }
          : STATUS_TONES[statusKey] || { color: COLORS.textSub, bg: 'transparent', border: COLORS.cardBorder };
        return (
          <View key={item.id} className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-3">
            <View className="flex-row justify-between items-start gap-2">
              <View className="flex-1 pr-2">
                <Text className="text-smartText font-black">{item.title || item.type}</Text>
                <Text className="text-smartTextSub text-xs mt-1">Type: {toRequestTypeLabel(item.type)}</Text>
                <Text className="text-smartTextMuted text-[10px] mt-1">Cree le: {formatDate(item.created_at)}</Text>
                {!!item.closed_at ? (
                  <Text className="text-smartTextMuted text-[10px] mt-1">
                    {statusKey === 'completed' ? 'Terminee le' : statusKey === 'rejected' ? 'Refusee le' : 'Annulee le'}: {formatDate(item.closed_at)}
                  </Text>
                ) : null}
              </View>
              <View style={{ borderColor: tone.border, backgroundColor: tone.bg }} className="border rounded-full px-3 py-1">
                <Text style={{ color: tone.color }} className="text-[10px] font-black uppercase tracking-wider">
                  {statusLabel}
                </Text>
              </View>
            </View>
            {renderDetails(item)}
            {!!item.admin_note ? (
              <Text className="text-smartTextMuted text-[10px] mt-2">Info admin: {item.admin_note}</Text>
            ) : null}
          </View>
        );
      })}

      {!loading && !visibleItems.length ? (
        <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-8">
          <Text className="text-smartTextSub text-xs">
            {listMode === 'history' ? 'Aucune demande dans historique.' : 'Aucune demande active.'}
          </Text>
        </View>
      ) : (
        <View className="mb-8" />
      )}
    </ScrollView>
  );
}

function AdminSettingsScreen({ onLogout }) {
  return (
    <View className="flex-1 bg-smartDark px-6 pt-6">
      <Text className="text-smartGold text-[10px] font-black uppercase tracking-[4px] mb-1">Admin</Text>
      <Text className="text-smartText text-3xl font-black mb-6">Parametres</Text>
      <View className="bg-smartCard border border-smartCardBorder rounded-2xl p-4 mb-4">
        <Text className="text-smartTextSub text-xs">Session administrateur active.</Text>
      </View>
      <TouchableOpacity onPress={onLogout} className="bg-smartDangerDim border border-smartDangerBorder py-4 rounded-2xl items-center flex-row justify-center">
        <LogOut size={18} color={COLORS.danger} />
        <Text className="text-smartDanger font-black text-sm uppercase tracking-widest ml-2">Se deconnecter</Text>
      </TouchableOpacity>
    </View>
  );
}

function AdminRoot() {
  const { logout } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');

  const Screen = useMemo(() => {
    if (currentTab === 'dashboard') return <AdminDashboardScreen />;
    if (currentTab === 'requests') return <AdminRequestsScreen />;
    if (currentTab === 'registrations') return <AdminRegistrationsScreen />;
    if (currentTab === 'nodes') return <Nodes />;
    return <AdminSettingsScreen onLogout={logout} />;
  }, [currentTab, logout]);

  return (
    <View className="flex-1 bg-smartDark">
      <View className="flex-1">{Screen}</View>
      <View className="bg-smartCard/90 border-t border-smartCardBorder py-3 px-4 flex-row justify-around items-center" style={{ paddingBottom: 25 }}>
        <TabItem
          active={currentTab === 'dashboard'}
          onPress={() => setCurrentTab('dashboard')}
          icon={<LayoutDashboard size={22} color={currentTab === 'dashboard' ? COLORS.gold : COLORS.textMuted} />}
          label="Admin"
        />
        <TabItem
          active={currentTab === 'requests'}
          onPress={() => setCurrentTab('requests')}
          icon={<FileText size={22} color={currentTab === 'requests' ? COLORS.gold : COLORS.textMuted} />}
          label="Demandes"
        />
        <TabItem
          active={currentTab === 'registrations'}
          onPress={() => setCurrentTab('registrations')}
          icon={<UserRoundPlus size={22} color={currentTab === 'registrations' ? COLORS.gold : COLORS.textMuted} />}
          label="Inscri."
        />
        <TabItem
          active={currentTab === 'nodes'}
          onPress={() => setCurrentTab('nodes')}
          icon={<Cpu size={22} color={currentTab === 'nodes' ? COLORS.gold : COLORS.textMuted} />}
          label="Noeuds"
        />
        <TabItem
          active={currentTab === 'settings'}
          onPress={() => setCurrentTab('settings')}
          icon={<SettingsIcon size={22} color={currentTab === 'settings' ? COLORS.gold : COLORS.textMuted} />}
          label="Profil"
        />
      </View>
    </View>
  );
}

function FarmerRoot() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const [currentScreen, setCurrentScreen] = useState('login');
  const [currentTab, setCurrentTab] = useState('dashboard');

  if (user) {
    return (
      <View className={`flex-1 ${isDark ? 'bg-smartDark' : 'bg-white'}`}>
        <View className="flex-1">
          {currentTab === 'dashboard' && <Dashboard />}
          {currentTab === 'alerts' && <Alerts />}
          {currentTab === 'scan' && <DiseaseScan />}
          {currentTab === 'requests' && <FarmerRequestsScreen />}
          {currentTab === 'reports' && <Reports />}
          {currentTab === 'settings' && <Settings />}
        </View>

        <View className="bg-smartCard/90 border-t border-smartCardBorder py-3 px-2 flex-row justify-between items-center" style={{ paddingBottom: 25 }}>
          <TabItem
            active={currentTab === 'dashboard'}
            onPress={() => setCurrentTab('dashboard')}
            icon={<LayoutDashboard size={22} color={currentTab === 'dashboard' ? COLORS.gold : COLORS.textMuted} />}
            label="Accueil"
          />
          <TabItem
            active={currentTab === 'alerts'}
            onPress={() => setCurrentTab('alerts')}
            icon={<Bell size={22} color={currentTab === 'alerts' ? COLORS.gold : COLORS.textMuted} />}
            label="Alertes"
          />
          <TabItem
            active={currentTab === 'scan'}
            onPress={() => setCurrentTab('scan')}
            icon={<Camera size={22} color={currentTab === 'scan' ? COLORS.gold : COLORS.textMuted} />}
            label="Scan IA"
          />
          <TabItem
            active={currentTab === 'reports'}
            onPress={() => setCurrentTab('reports')}
            icon={<FileText size={22} color={currentTab === 'reports' ? COLORS.gold : COLORS.textMuted} />}
            label="Rapport"
          />
          <TabItem
            active={currentTab === 'requests'}
            onPress={() => setCurrentTab('requests')}
            icon={<FileText size={22} color={currentTab === 'requests' ? COLORS.gold : COLORS.textMuted} />}
            label="Demande"
          />
          <TabItem
            active={currentTab === 'settings'}
            onPress={() => setCurrentTab('settings')}
            icon={<SettingsIcon size={22} color={currentTab === 'settings' ? COLORS.gold : COLORS.textMuted} />}
            label="Profil"
          />
        </View>
      </View>
    );
  }

  if (currentScreen === 'forgotPassword') {
    return <ForgotPassword onBackToLogin={() => setCurrentScreen('login')} />;
  }

  return currentScreen === 'login'
    ? <Login onGoToSignup={() => setCurrentScreen('signup')} onForgotPassword={() => setCurrentScreen('forgotPassword')} />
    : <Signup onBackToLogin={() => setCurrentScreen('login')} />;
}

function Root() {
  const { user, loading } = useAuth();
  const { isDark } = useTheme();
  const role = String(user?.role || '').toLowerCase();

  if (loading) {
    return (
      <View className={`flex-1 ${isDark ? 'bg-smartDark' : 'bg-white'} items-center justify-center`}>
        <Text className="text-smartGold font-black uppercase tracking-[5px]">AgroMind</Text>
      </View>
    );
  }

  if (user && role === 'admin') {
    return <AdminRoot />;
  }

  return <FarmerRoot />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <StatusBar style="auto" />
          <Root />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
