import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Leaf, Mail } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../utils/constants';

const { width } = Dimensions.get('window');

const Notice = ({ notice }) => {
  if (!notice) return null;
  const isSuccess = notice.type === 'success';
  return (
    <View className={`${isSuccess ? 'bg-smartGreenDim border-smartGreenBorder' : 'bg-smartDangerDim border-smartDangerBorder'} border p-4 rounded-2xl mb-6 flex-row`}>
      <View className="mt-0.5 mr-3">
        {isSuccess ? <CheckCircle2 size={18} color={COLORS.green} /> : <KeyRound size={18} color={COLORS.danger} />}
      </View>
      <View className="flex-1">
        <Text className={`${isSuccess ? 'text-smartGreen' : 'text-smartDanger'} text-xs font-black uppercase tracking-[1px]`}>
          {notice.title}
        </Text>
        <Text className={`${isSuccess ? 'text-smartTextSub' : 'text-smartDanger'} text-xs font-bold mt-1 leading-5`}>
          {notice.message}
        </Text>
      </View>
    </View>
  );
};

const InputField = ({ label, value, onChangeText, placeholder, keyboardType = 'default', secureTextEntry, onToggle, isPassword }) => (
  <View className="mb-5">
    <Text className="text-smartTextSub text-[10px] font-black uppercase tracking-[2px] mb-2 ml-1">{label}</Text>
    <View className="relative">
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#5A8070"
        keyboardType={keyboardType}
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

export default function ForgotPassword({ onBackToLogin }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);
  const { forgotPassword, resetPassword } = useAuth();

  const requestCode = async () => {
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail) {
      setNotice({ type: 'error', title: 'Email obligatoire', message: 'Saisissez votre email AgroMind.' });
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      const result = await forgotPassword(cleanEmail);
      if (result?.success) {
        setStep('reset');
        setNotice({ type: 'success', title: 'Code envoye', message: result.message });
      } else {
        setNotice({ type: 'error', title: 'Envoi impossible', message: result?.message || 'Erreur serveur.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async () => {
    if (!code || !newPassword || !confirmPassword) {
      setNotice({ type: 'error', title: 'Champs obligatoires', message: 'Remplissez le code et le nouveau mot de passe.' });
      return;
    }
    if (newPassword.length < 6) {
      setNotice({ type: 'error', title: 'Mot de passe court', message: 'Minimum 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'error', title: 'Confirmation invalide', message: 'Les mots de passe ne correspondent pas.' });
      return;
    }

    setLoading(true);
    setNotice(null);
    try {
      const result = await resetPassword({ email, code, newPassword });
      if (result?.success) {
        setNotice({ type: 'success', title: 'Mot de passe modifie', message: 'Vous pouvez vous connecter avec le nouveau mot de passe.' });
        setTimeout(onBackToLogin, 900);
      } else {
        setNotice({ type: 'error', title: 'Code invalide', message: result?.message || 'Code invalide ou expire.' });
      }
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
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} className="px-6 py-10" showsVerticalScrollIndicator={false}>
          <TouchableOpacity onPress={onBackToLogin} className="w-12 h-12 rounded-2xl border border-smartCardBorder bg-smartCard/40 items-center justify-center mt-2">
            <ArrowLeft size={22} color={COLORS.textSub} />
          </TouchableOpacity>

          <View className="items-center mb-10 mt-8">
            <View className="w-20 h-20 bg-smartGold/10 rounded-[28px] items-center justify-center border border-smartGold/20 mb-5">
              {step === 'email' ? <Mail size={38} color={COLORS.gold} /> : <KeyRound size={38} color={COLORS.gold} />}
            </View>
            <Text className="text-smartGold text-3xl font-black uppercase tracking-tighter">AgroMind</Text>
            <Text className="text-smartTextSub text-[10px] tracking-[4px] uppercase mt-2 opacity-60">Mot de passe oublie</Text>
          </View>

          <View className="bg-smartCard/40 p-8 rounded-[40px] border border-smartCardBorder shadow-2xl">
            <View className="mb-8">
              <Text className="text-smartText text-2xl font-black">
                {step === 'email' ? 'Recevoir un code' : 'Nouveau mot de passe'}
              </Text>
              <Text className="text-smartTextSub text-sm mt-1">
                {step === 'email' ? 'Le code arrive sur votre adresse email.' : 'Entrez le code recu par email.'}
              </Text>
            </View>

            <Notice notice={notice} />

            <InputField
              label="Adresse Email"
              placeholder="votre@email.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
            />

            {step === 'reset' ? (
              <>
                <InputField label="Code email" placeholder="123456" value={code} onChangeText={setCode} keyboardType="number-pad" />
                <InputField
                  label="Nouveau mot de passe"
                  placeholder="********"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPass}
                  isPassword
                  onToggle={() => setShowPass(!showPass)}
                />
                <InputField
                  label="Confirmer"
                  placeholder="********"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPass}
                />
              </>
            ) : null}

            <TouchableOpacity
              onPress={step === 'email' ? requestCode : submitReset}
              disabled={loading}
              className={`bg-smartGold py-5 rounded-2xl items-center flex-row justify-center mt-3 shadow-lg shadow-smartGold/20 ${loading ? 'opacity-50' : ''}`}
            >
              <Text className="text-smartDark font-black text-base uppercase tracking-widest mr-2">
                {loading ? 'Patientez...' : step === 'email' ? 'Envoyer code' : 'Reinitialiser'}
              </Text>
              {!loading ? <KeyRound size={20} color="#050B07" /> : null}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
