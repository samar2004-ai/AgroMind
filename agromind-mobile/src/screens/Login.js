/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\screens\Login.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { Leaf, Eye, EyeOff, LogIn, Clock3, ShieldAlert } from 'lucide-react-native';
import { COLORS } from '../utils/constants';

const { width } = Dimensions.get('window');

// JURY-FUNC: Transforme/formate les donnees pour: login notice.
const buildLoginNotice = (result) => {
  const reason = String(result?.reason || '').toLowerCase();
  const message = result?.message || 'Email ou mot de passe incorrect.';

  if (reason === 'pending_review') {
    return {
      type: 'warning',
      title: 'Compte en attente de validation',
      message: message || "Votre demande est enregistree. Un administrateur doit valider votre compte avant la connexion.",
    };
  }

  if (reason === 'approved_waiting_installation') {
    return {
      type: 'warning',
      title: 'Installation en attente',
      message: message || "Votre compte est valide, mais l'installation du materiel n'est pas encore terminee.",
    };
  }

  if (reason === 'rejected') {
    return {
      type: 'error',
      title: 'Demande refusee',
      message,
    };
  }

  if (reason === 'network') {
    return {
      type: 'error',
      title: 'Serveur inaccessible',
      message,
    };
  }

  return {
    type: 'error',
    title: 'Connexion impossible',
    message,
  };
};

// JURY-FUNC: Orchestre la logique metier pour: login notice card.
const LoginNotice = ({ notice }) => {
  if (!notice) return null;
  const isWarning = notice.type === 'warning';
  const containerClass = isWarning
    ? 'bg-smartWarn/10 border border-smartWarn/40 p-4 rounded-2xl mb-6 flex-row'
    : 'bg-smartDangerDim border border-smartDangerBorder p-4 rounded-2xl mb-6 flex-row';
  const titleClass = isWarning
    ? 'text-smartWarn text-xs font-black uppercase tracking-[1px]'
    : 'text-smartDanger text-xs font-black uppercase tracking-[1px]';
  const bodyClass = isWarning
    ? 'text-smartTextSub text-xs font-semibold mt-1 leading-5'
    : 'text-smartDanger text-xs font-bold mt-1 leading-5';
  const Icon = isWarning ? Clock3 : ShieldAlert;
  const iconColor = isWarning ? COLORS.warn : COLORS.danger;

  return (
    <View className={containerClass}>
      <View className="mt-0.5 mr-3">
        <Icon size={18} color={iconColor} />
      </View>
      <View className="flex-1">
        <Text className={titleClass}>{notice.title}</Text>
        <Text className={bodyClass}>{notice.message}</Text>
      </View>
    </View>
  );
};

// JURY-FUNC: Orchestre la logique metier pour: input field.
const InputField = ({ label, value, onChangeText, placeholder, secureTextEntry, onToggle, isPassword }) => (
  <View className="mb-5">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">{label}</Text>
    <View className="relative">
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#5A8070"
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        className="bg-smartCard/50 border border-smartCardBorder text-smartText px-4 py-4 rounded-2xl text-base font-medium"
      />
      {isPassword ? (
        <TouchableOpacity onPress={onToggle} className="absolute right-4 top-4">
          {secureTextEntry ? <EyeOff size={20} color="#5A8070" /> : <Eye size={20} color="#C9A84C" />}
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

// JURY-FUNC: Orchestre la logique metier pour: login.
export default function Login({ onGoToSignup, onForgotPassword }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  // JURY-FUNC: Orchestre la logique metier pour: handle login.
  const handleLogin = async () => {
    if (!identifier || !password) {
      setNotice({
        type: 'error',
        title: 'Champs obligatoires',
        message: 'Veuillez remplir tous les champs.',
      });
      return;
    }
    setNotice(null);
    setLoading(true);
    try {
      const result = await login(identifier, password);
      if (!result?.success) setNotice(buildLoginNotice(result));
    } catch {
      setNotice({
        type: 'error',
        title: 'Serveur inaccessible',
        message: 'Erreur de connexion au serveur.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-smartDark" style={{ flex: 1 }}>
      <View className="absolute inset-0 opacity-10 pointer-events-none">
        <View className="absolute -top-10 -left-10 transform rotate-[-20deg]">
          <Leaf size={width * 0.8} color={COLORS.gold} />
        </View>
        <View className="absolute bottom-20 -right-10 transform rotate-[15deg]">
          <Leaf size={width * 0.7} color={COLORS.gold} />
        </View>
        <View className="absolute top-[40%] left-[30%] opacity-5">
          <Leaf size={150} color={COLORS.gold} />
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} className="px-6 py-10" showsVerticalScrollIndicator={false}>
          <View className="items-center mb-12 mt-10">
            <View className="w-24 h-24 bg-smartGold/10 rounded-[32px] items-center justify-center border border-smartGold/20 mb-6 shadow-xl shadow-smartGold/10">
              <Leaf size={48} color={COLORS.gold} />
            </View>
            <Text className="text-smartGold text-4xl font-black uppercase tracking-tighter">AgroMind</Text>
            <Text className="text-smartTextSub text-[10px] tracking-[6px] uppercase mt-2 opacity-60">Surveillance intelligente</Text>
          </View>

          <View className="bg-smartCard/40 p-8 rounded-[48px] border border-smartCardBorder shadow-2xl">
            <View className="mb-10">
              <Text className="text-smartText text-3xl font-black">Connexion</Text>
              <Text className="text-smartTextSub text-sm mt-1">Accedez a votre ferme AgroMind</Text>
            </View>

            <LoginNotice notice={notice} />

            <InputField label="Adresse Email" placeholder="votre@email.com" value={identifier} onChangeText={setIdentifier} />

            <InputField
              label="Mot de passe"
              placeholder="********"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              isPassword
              onToggle={() => setShowPass(!showPass)}
            />

            <TouchableOpacity onPress={onForgotPassword} className="self-end">
              <Text className="text-smartGold font-bold text-xs">Mot de passe oublie ?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleLogin}
              disabled={loading}
              className={`bg-smartGold py-5 rounded-2xl items-center flex-row justify-center mt-6 shadow-lg shadow-smartGold/20 ${loading ? 'opacity-50' : ''}`}
            >
              <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">
                {loading ? 'Connexion...' : 'Se connecter'}
              </Text>
              {!loading ? <LogIn size={20} color="#050B07" /> : null}
            </TouchableOpacity>

            <View className="flex-row justify-center mt-10">
              <Text className="text-smartTextSub text-sm">Pas encore de compte ? </Text>
              <TouchableOpacity onPress={onGoToSignup}>
                <Text className="text-smartGold font-bold text-sm">Creer un compte</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View className="items-center mt-auto py-6">
            <Text className="text-smartTextMuted text-[10px] uppercase tracking-[3px] opacity-40">AgroMind v1.0 | Edition professionnelle</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}


