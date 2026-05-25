/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Signup.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import api from '../api/api';
import * as Location from 'expo-location';
import { Leaf, ArrowRight, ArrowLeft, CheckCircle2, LocateFixed, Eye, EyeOff, Mail } from 'lucide-react-native';
import { COLORS } from '../utils/constants';
import { SOIL_TYPES } from '../utils/signupConstants';

// JURY-FUNC: Orchestre la logique metier pour: input field.
const InputField = ({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, isPassword, onToggleVisibility }) => (
  <View className="mb-4">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">
      {label}
    </Text>
    <View className="bg-smartCard/50 border border-smartCardBorder rounded-2xl px-4 py-3 flex-row items-center">
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#5A8070"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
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

// JURY-FUNC: Orchestre la logique metier pour: chip.
const Chip = ({ label, selected, onPress }) => (
  <TouchableOpacity
    onPress={onPress}
    className={`px-4 py-2 rounded-full border mb-2 mr-2 ${selected ? 'bg-smartGold/20 border-smartGold' : 'bg-smartText/5 border-smartText/10'}`}
  >
    <Text className={`text-xs font-bold ${selected ? 'text-smartGold' : 'text-smartTextSub'}`}>{label}</Text>
  </TouchableOpacity>
);

// JURY-FUNC: Orchestre la logique metier pour: to number.
const toNumber = (value) => {
  const n = parseFloat(String(value || '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const normalizeCultureValue = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

const toCultureLabel = (slug) =>
  String(slug || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

// JURY-FUNC: Orchestre la logique metier pour: signup.
export default function Signup({ onBackToLogin }) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    emailVerificationCode: '',
    farmName: '',
    totalSurface: '',
    soilType: '',
    crops: [],
    numZones: 1,
    zones: [{ name: '', culture: '', surface: '' }],
    gpsLat: null,
    gpsLng: null,
    locationSource: 'mobile_gps',
    locationName: '',
  });
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hidePassword, setHidePassword] = useState(true);
  const [hideConfirmPassword, setHideConfirmPassword] = useState(true);
  const [systemCultures, setSystemCultures] = useState([]);
  const [loadingCultures, setLoadingCultures] = useState(false);
  const [culturesError, setCulturesError] = useState('');
  const [emailVerification, setEmailVerification] = useState({
    sent: false,
    verified: false,
    loading: false,
    message: '',
  });
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState('');
  const { signup, sendSignupEmailCode, verifySignupEmail } = useAuth();

  const availableCrops = useMemo(() => {
    const cleaned = systemCultures
      .map((item) => normalizeCultureValue(item))
      .filter(Boolean);
    return Array.from(new Set(cleaned));
  }, [systemCultures]);

  useEffect(() => {
    let mounted = true;
    // JURY-FUNC: Recupere les donnees pour: load system cultures.
    const loadSystemCultures = async () => {
      setLoadingCultures(true);
      setCulturesError('');
      try {
        const res = await api.get('/api/auth/system-cultures');
        const cultures = Array.isArray(res?.data?.cultures) ? res.data.cultures : [];
        if (mounted) {
          setSystemCultures(cultures);
          if (cultures.length === 0) {
            setCulturesError("Aucune culture n'est configuree cote admin.");
          }
        }
      } catch (e) {
        if (mounted) {
          setSystemCultures([]);
          setCulturesError('Impossible de charger la liste des cultures depuis le backend.');
        }
      } finally {
        if (mounted) setLoadingCultures(false);
      }
    };
    loadSystemCultures();
    return () => {
      mounted = false;
    };
  }, []);

  // JURY-FUNC: Met a jour les donnees pour: set field.
  const setField = (name, value) => {
    setFormData((current) => ({ ...current, [name]: value }));
    if (name === 'email') {
      setEmailVerification({ sent: false, verified: false, loading: false, message: '' });
      setFormData((current) => ({ ...current, emailVerificationCode: '' }));
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: send signup email code.
  const handleSendEmailCode = async ({ goToEmailStep = false } = {}) => {
    const email = String(formData.email || '').trim();
    if (!email) {
      setError('Veuillez saisir votre email avant de demander le code.');
      return;
    }
    setError('');
    setEmailVerification((current) => ({ ...current, loading: true, message: '' }));
    try {
      const result = await sendSignupEmailCode(email);
      if (result?.success) {
        setEmailVerification({ sent: true, verified: false, loading: false, message: result.message || 'Code envoye par email.' });
        if (goToEmailStep) setStep(2);
      } else {
        setEmailVerification({ sent: false, verified: false, loading: false, message: '' });
        setError(result?.message || "Impossible d'envoyer le code email.");
      }
    } finally {
      setEmailVerification((current) => ({ ...current, loading: false }));
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: verify signup email code.
  const handleVerifyEmailCode = async () => {
    const email = String(formData.email || '').trim();
    const code = String(formData.emailVerificationCode || '').trim();
    if (!email || !code) {
      setError('Veuillez saisir email et code de verification.');
      return;
    }
    setError('');
    setEmailVerification((current) => ({ ...current, loading: true }));
    try {
      const result = await verifySignupEmail({ email, code });
      if (result?.success) {
        setEmailVerification({ sent: true, verified: true, loading: false, message: result.message || 'Email verifie.' });
        setStep(3);
      } else {
        setEmailVerification((current) => ({ ...current, verified: false, message: '' }));
        setError(result?.message || 'Code email invalide ou expire.');
      }
    } finally {
      setEmailVerification((current) => ({ ...current, loading: false }));
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: toggle crop.
  const toggleCrop = (crop) => {
    setFormData((prev) => ({
      ...prev,
      crops: prev.crops.includes(crop)
        ? prev.crops.filter((c) => c !== crop)
        : [...prev.crops, crop],
    }));
  };

  // JURY-FUNC: Met a jour les donnees pour: set zone surface.
  const setZoneSurface = (index, value) => {
    setFormData((prev) => {
      const nextZones = [...prev.zones];
      nextZones[index] = { ...nextZones[index], surface: value };
      return { ...prev, zones: nextZones };
    });
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle detect location.
  const handleDetectLocation = async () => {
    setError('');
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError("Permission GPS refusee. Activez-la pour continuer.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      const lat = Number(pos?.coords?.latitude);
      const lng = Number(pos?.coords?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setError('Position GPS non disponible. Reessayez.');
        return;
      }
      let name = '';
      try {
        const reverse = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (reverse && reverse.length > 0) {
          const r = reverse[0];
          name = [r.city, r.region, r.country].filter(Boolean).join(', ');
        }
      } catch (e) {
        console.warn('Reverse geocoding failed:', e);
      }

      setFormData((prev) => ({
        ...prev,
        gpsLat: lat,
        gpsLng: lng,
        locationName: name,
        locationSource: 'mobile_gps',
      }));
    } catch (e) {
      setError('Impossible de recuperer la position GPS.');
    } finally {
      setLocating(false);
    }
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle step1 next.
  const handleStep1Next = () => {
    if (!formData.firstName || !formData.lastName || !formData.phone || !formData.email || !formData.password || !formData.confirmPassword) {
      setError("Veuillez remplir tous les champs de l'etape 1.");
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }
    setError('');
    handleSendEmailCode({ goToEmailStep: true });
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle step2 next.
  const handleStep2Next = () => {
    if (availableCrops.length === 0) {
      setError("La liste des cultures n'est pas disponible. Verifiez la configuration admin.");
      return;
    }
    if (!formData.farmName || !formData.totalSurface || !formData.soilType || formData.crops.length === 0) {
      setError("Veuillez remplir toutes les informations de la ferme.");
      return;
    }
    if (!Number.isFinite(formData.gpsLat) || !Number.isFinite(formData.gpsLng)) {
      setError("Veuillez d'abord detecter la position GPS de votre ferme.");
      return;
    }

    const autoZones = formData.crops.map((crop, index) => ({
      name: `Zone ${String.fromCharCode(65 + index)}`,
      culture: crop,
      surface: '',
    }));

    setFormData((prev) => ({
      ...prev,
      numZones: autoZones.length || 1,
      zones: autoZones.length ? autoZones : prev.zones,
    }));
    setError('');
    setStep(4);
  };

  // JURY-FUNC: Orchestre la logique metier pour: handle submit.
  const handleSubmit = async () => {
    const zonesValid = formData.zones.every((z) => z.name && z.culture && String(z.surface || '').trim() !== '');
    if (!zonesValid) {
      setError('Veuillez remplir les surfaces de toutes les zones.');
      return;
    }

    const totalSurface = toNumber(formData.totalSurface);
    const sumZones = formData.zones.reduce((sum, z) => sum + toNumber(z.surface), 0);
    if (sumZones - totalSurface > 0.01) {
      setError(
        `Somme des zones (${sumZones.toFixed(2)} ha) ne doit pas depasser la surface totale (${totalSurface.toFixed(2)} ha).`
      );
      return;
    }

    setError('');
    setSuccessInfo('');
    setLoading(true);
    try {
      const result = await signup(formData);
      if (!result.success) {
        setError(result.message || "Erreur lors de l'inscription.");
      } else if (result.pending) {
        setSuccessInfo(result.message || "Inscription envoyee, en attente de validation de l'administrateur.");
        setStep(1);
        if (typeof onBackToLogin === 'function') {
          setTimeout(() => onBackToLogin(), 900);
        }
      }
    } catch (err) {
      setError('Erreur de connexion au serveur.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <View className="absolute inset-0 opacity-10 pointer-events-none">
        <View className="absolute -top-10 -left-10 transform rotate-[-20deg]">
          <Leaf size={300} color={COLORS.gold} />
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} className="px-6 py-6" showsVerticalScrollIndicator={false}>
          <View className="flex-row items-center justify-between mb-8 mt-4">
            <View className="flex-row items-center gap-3">
              <View className="w-12 h-12 bg-smartGold/10 rounded-2xl items-center justify-center border border-smartGold/20">
                <Leaf size={26} color={COLORS.gold} />
              </View>
              <View>
                <Text className="text-smartGold text-lg font-black uppercase tracking-tight">Inscription</Text>
                <Text className="text-smartTextSub text-[10px] uppercase tracking-widest">
                  Etape {step}/4
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onBackToLogin} className="bg-smartText/5 px-4 py-2 rounded-full border border-smartText/10">
              <Text className="text-smartTextSub text-xs font-bold">Retour</Text>
            </TouchableOpacity>
          </View>

          <View className="bg-smartCard/40 p-6 rounded-[40px] border border-smartCardBorder shadow-2xl mb-10">
            {error ? (
              <View className="bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-6">
                <Text className="text-smartDanger text-xs font-bold">{error}</Text>
              </View>
            ) : null}
            {successInfo ? (
              <View className="bg-smartGreen/10 border border-smartGreen/40 p-4 rounded-2xl mb-6">
                <Text className="text-smartGreen text-xs font-bold">{successInfo}</Text>
              </View>
            ) : null}

            {step === 1 ? (
              <View>
                <Text className="text-smartText text-2xl font-black mb-1">Bienvenue</Text>
                <Text className="text-smartTextSub text-xs mb-8">Vos informations utilisateur</Text>
                <InputField label="Prenom" placeholder="Ahmed" value={formData.firstName} onChangeText={(v) => setField('firstName', v)} />
                <InputField label="Nom" placeholder="Ben Salah" value={formData.lastName} onChangeText={(v) => setField('lastName', v)} />
                <InputField label="Telephone" placeholder="+216 ..." value={formData.phone} onChangeText={(v) => setField('phone', v)} keyboardType="phone-pad" />
                <InputField label="Email" placeholder="votre@email.com" value={formData.email} onChangeText={(v) => setField('email', v)} keyboardType="email-address" />
                <InputField
                  label="Mot de passe"
                  placeholder="********"
                  value={formData.password}
                  onChangeText={(v) => setField('password', v)}
                  secureTextEntry={hidePassword}
                  isPassword
                  onToggleVisibility={() => setHidePassword((s) => !s)}
                />
                <InputField
                  label="Confirmation"
                  placeholder="********"
                  value={formData.confirmPassword}
                  onChangeText={(v) => setField('confirmPassword', v)}
                  secureTextEntry={hideConfirmPassword}
                  isPassword
                  onToggleVisibility={() => setHideConfirmPassword((s) => !s)}
                />
                <TouchableOpacity
                  onPress={handleStep1Next}
                  disabled={emailVerification.loading}
                  className="bg-smartGold py-5 rounded-2xl items-center flex-row justify-center mt-6"
                  style={{ opacity: emailVerification.loading ? 0.6 : 1 }}
                >
                  <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">Suivant</Text>
                  {emailVerification.loading ? <Mail size={20} color="#050B07" /> : <ArrowRight size={20} color="#050B07" />}
                </TouchableOpacity>
              </View>
            ) : null}

            {step === 2 ? (
              <View>
                <Text className="text-smartText text-2xl font-black mb-1">Confirmer l'email</Text>
                <Text className="text-smartTextSub text-xs mb-8">
                  Un code a ete envoye a {String(formData.email || '').trim()}. Entrez le code recu pour continuer.
                </Text>

                <View className="bg-smartText/5 border border-smartText/10 rounded-2xl p-4 mb-5">
                  <View className="flex-row items-center mb-4">
                    <View className="w-10 h-10 rounded-2xl bg-smartGold/10 border border-smartGold/20 items-center justify-center mr-3">
                      <Mail size={18} color={COLORS.gold} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-smartGold text-[10px] font-black uppercase tracking-[2px]">Code envoye</Text>
                      <Text className="text-smartTextMuted text-[10px] mt-1">Verifiez votre boite mail puis saisissez le code.</Text>
                    </View>
                  </View>
                  <InputField
                    label="Code recu par email"
                    placeholder="123456"
                    value={formData.emailVerificationCode}
                    onChangeText={(v) => setField('emailVerificationCode', v)}
                    keyboardType="number-pad"
                  />
                  {emailVerification.message ? (
                    <Text className="text-smartTextSub text-[10px] font-bold mb-3">{emailVerification.message}</Text>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => handleSendEmailCode()}
                    disabled={emailVerification.loading}
                    className="border border-smartGold bg-smartGold/10 py-3 rounded-xl items-center flex-row justify-center"
                    style={{ opacity: emailVerification.loading ? 0.6 : 1 }}
                  >
                    <Mail size={15} color={COLORS.gold} />
                    <Text className="text-smartGold text-xs font-black uppercase tracking-widest ml-2">Renvoyer le code</Text>
                  </TouchableOpacity>
                </View>

                <View className="flex-row gap-4 mt-2">
                  <TouchableOpacity onPress={() => setStep(1)} className="bg-smartText/5 border border-smartText/10 w-16 h-16 rounded-2xl items-center justify-center">
                    <ArrowLeft size={24} color={COLORS.textSub} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleVerifyEmailCode}
                    disabled={emailVerification.loading}
                    className="bg-smartGold flex-1 py-5 rounded-2xl items-center flex-row justify-center shadow-lg shadow-smartGold/20"
                    style={{ opacity: emailVerification.loading ? 0.6 : 1 }}
                  >
                    <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">Continuer</Text>
                    <CheckCircle2 size={20} color="#050B07" />
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {step === 3 ? (
              <View>
                <Text className="text-smartText text-2xl font-black mb-1">Votre Ferme</Text>
                <Text className="text-smartTextSub text-xs mb-8">Configuration generale</Text>
                <InputField label="Nom de la ferme" placeholder="Ferme El Baraka" value={formData.farmName} onChangeText={(v) => setField('farmName', v)} />
                <InputField label="Surface (Hectares)" placeholder="5.5" value={formData.totalSurface} onChangeText={(v) => setField('totalSurface', v)} keyboardType="numeric" />

                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3 ml-1">Type de sol</Text>
                <View className="flex-row flex-wrap mb-4">
                  {SOIL_TYPES.map((soil) => (
                    <Chip key={soil} label={soil} selected={formData.soilType === soil} onPress={() => setField('soilType', soil)} />
                  ))}
                </View>

                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3 ml-1">Cultures</Text>
                {culturesError ? (
                  <View className="bg-smartWarnDim border border-smartWarnBorder rounded-xl p-3 mb-3">
                    <Text className="text-smartWarn text-xs font-bold">{culturesError}</Text>
                  </View>
                ) : null}
                <View className="flex-row flex-wrap mb-6">
                  {loadingCultures ? (
                    <Text className="text-smartTextSub text-xs">Chargement des cultures...</Text>
                  ) : availableCrops.length === 0 ? (
                    <Text className="text-smartTextSub text-xs">Aucune culture disponible.</Text>
                  ) : availableCrops.map((crop) => (
                    <Chip key={crop} label={toCultureLabel(crop)} selected={formData.crops.includes(crop)} onPress={() => toggleCrop(crop)} />
                  ))}
                </View>

                <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-3 ml-1">Position GPS</Text>
                <View className="bg-smartText/5 border border-smartText/10 rounded-2xl p-4 mb-4">
                  <Text className="text-smartTextSub text-xs mb-3">
                    Position actuelle de la ferme (obligatoire, verrouillee apres creation).
                  </Text>
                  <TouchableOpacity
                    onPress={handleDetectLocation}
                    disabled={locating}
                    className="bg-smartGold/20 border border-smartGold rounded-xl py-3 px-4 flex-row items-center justify-center"
                    style={{ opacity: locating ? 0.6 : 1 }}
                  >
                    <LocateFixed size={16} color={COLORS.gold} />
                    <Text className="text-smartGold font-black text-xs uppercase tracking-wider ml-2">
                      {locating ? 'Detection...' : 'Detecter ma position actuelle'}
                    </Text>
                  </TouchableOpacity>
                  <Text className="text-smartText text-xs mt-3">
                    {Number.isFinite(formData.gpsLat) && Number.isFinite(formData.gpsLng)
                      ? (formData.locationName ? `Emplacement: ${formData.locationName}` : `GPS confirme: ${formData.gpsLat.toFixed(6)}, ${formData.gpsLng.toFixed(6)}`)
                      : 'GPS non detecte'}
                  </Text>
                </View>

                <View className="flex-row gap-4 mt-2">
                  <TouchableOpacity onPress={() => setStep(2)} className="bg-smartText/5 border border-smartText/10 w-16 h-16 rounded-2xl items-center justify-center">
                    <ArrowLeft size={24} color={COLORS.textSub} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleStep2Next} className="bg-smartGold flex-1 py-5 rounded-2xl items-center flex-row justify-center shadow-lg shadow-smartGold/20">
                    <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">Configurer Zones</Text>
                    <ArrowRight size={20} color="#050B07" />
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {step === 4 ? (
              <View>
                <Text className="text-smartText text-2xl font-black mb-1">Zones</Text>
                <Text className="text-smartTextSub text-xs mb-8">
                  Renseignez la surface de chaque zone ({formData.numZones}).
                </Text>

                {formData.zones.map((zone, idx) => (
                  <View key={`${zone.name}-${idx}`} className="mb-4 bg-smartText/5 border border-smartText/10 rounded-2xl p-4">
                    <View className="flex-row justify-between items-center mb-2">
                      <Text className="text-smartGold font-black text-xs uppercase">{zone.name}</Text>
                      <Text className="text-smartGreen text-[10px] font-bold uppercase">{toCultureLabel(zone.culture)}</Text>
                    </View>
                    <InputField
                      label="Surface zone (Hectares)"
                      value={String(zone.surface)}
                      onChangeText={(v) => setZoneSurface(idx, v)}
                      keyboardType="numeric"
                      placeholder="Ex: 1.5"
                    />
                  </View>
                ))}

                <View className="flex-row gap-4 mt-2">
                  <TouchableOpacity onPress={() => setStep(3)} className="bg-smartText/5 border border-smartText/10 w-16 h-16 rounded-2xl items-center justify-center">
                    <ArrowLeft size={24} color={COLORS.textSub} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleSubmit} disabled={loading} className="bg-smartGold flex-1 py-5 rounded-2xl items-center flex-row justify-center shadow-lg shadow-smartGold/20">
                    <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">
                      {loading ? 'Creation...' : 'Finaliser'}
                    </Text>
                    <CheckCircle2 size={20} color="#050B07" />
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}



