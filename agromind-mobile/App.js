import "./global.css";
import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import Dashboard from './src/screens/Dashboard';
import Login from './src/screens/Login';
import Signup from './src/screens/Signup';
import Alerts from './src/screens/Alerts';
import Settings from './src/screens/Settings';
import Reports from './src/screens/Reports';
import Nodes from './src/screens/Nodes';
import FarmerMode from './src/screens/FarmerMode';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LayoutDashboard, Bell, Settings as SettingsIcon, FileText, Cpu } from 'lucide-react-native';
import { COLORS } from './src/utils/constants';

function Root() {
  const { user, loading } = useAuth();
  const { isDark } = useTheme();
  const [currentScreen, setCurrentScreen] = useState('login'); 
  const [currentTab, setCurrentTab] = useState('dashboard'); 
  const [farmerMode, setFarmerMode] = useState(false);

  if (loading) {
    return (
      <View className={`flex-1 ${isDark ? 'bg-smartDark' : 'bg-white'} items-center justify-center`}>
        <Text className="text-smartGold font-black uppercase tracking-[5px]">AgroMind</Text>
      </View>
    );
  }

  if (user) {
    if (farmerMode) return <FarmerMode onExit={() => setFarmerMode(false)} />;

    return (
      <View className={`flex-1 ${isDark ? 'bg-smartDark' : 'bg-white'}`}>
        <View className="flex-1">
          {currentTab === 'dashboard' && <Dashboard onEnterFarmerMode={() => setFarmerMode(true)} />}
          {currentTab === 'alerts' && <Alerts />}
          {currentTab === 'nodes' && <Nodes />}
          {currentTab === 'reports' && <Reports />}
          {currentTab === 'settings' && <Settings />}
        </View>
        
        {/* Bottom Tab Bar */}
        <View className="bg-smartCard/90 border-t border-smartCardBorder py-3 px-6 flex-row justify-around items-center" style={{ paddingBottom: 25 }}>
          <TabItem 
            active={currentTab === 'dashboard'} 
            onPress={() => setCurrentTab('dashboard')} 
            icon={<LayoutDashboard size={22} color={currentTab === 'dashboard' ? COLORS.gold : COLORS.textMuted} />}
            label="Home"
          />
          <TabItem 
            active={currentTab === 'alerts'} 
            onPress={() => setCurrentTab('alerts')} 
            icon={<Bell size={22} color={currentTab === 'alerts' ? COLORS.gold : COLORS.textMuted} />}
            label="Alerts"
          />
          <TabItem 
            active={currentTab === 'nodes'} 
            onPress={() => setCurrentTab('nodes')} 
            icon={<Cpu size={22} color={currentTab === 'nodes' ? COLORS.gold : COLORS.textMuted} />}
            label="Noeuds"
          />
          <TabItem 
            active={currentTab === 'reports'} 
            onPress={() => setCurrentTab('reports')} 
            icon={<FileText size={22} color={currentTab === 'reports' ? COLORS.gold : COLORS.textMuted} />}
            label="Reports"
          />
          <TabItem 
            active={currentTab === 'settings'} 
            onPress={() => setCurrentTab('settings')} 
            icon={<SettingsIcon size={22} color={currentTab === 'settings' ? COLORS.gold : COLORS.textMuted} />}
            label="Setup"
          />
        </View>
      </View>
    );
  }
  
  return currentScreen === 'login' 
    ? <Login onGoToSignup={() => setCurrentScreen('signup')} /> 
    : <Signup onBackToLogin={() => setCurrentScreen('login')} />;
}

const TabItem = ({ active, onPress, icon, label }) => (
  <TouchableOpacity onPress={onPress} className="items-center">
    <View className={`p-2 rounded-2xl ${active ? 'bg-smartGold/10' : ''}`}>
      {icon}
    </View>
    <Text className={`text-[10px] font-black uppercase tracking-tighter mt-1 ${active ? 'text-smartGold' : 'text-smartTextMuted'}`}>
      {label}
    </Text>
  </TouchableOpacity>
);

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
