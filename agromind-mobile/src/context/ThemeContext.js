import React, { createContext, useContext, useState, useMemo } from 'react';
import { COLORS } from '../utils/constants';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const [isDark, setIsDark] = useState(true);

  const theme = useMemo(() => ({
    isDark,
    toggleTheme: () => setIsDark(!isDark),
    colors: isDark ? {
      bg: '#050B07',
      card: '#0A140D',
      cardBorder: 'rgba(74,222,128,0.08)',
      text: '#FFFFFF',
      textSub: '#A0B4AB',
      textMuted: '#5A8070',
      gold: '#C9A84C',
      danger: '#F87171',
      green: '#4ADE80',
    } : {
      bg: '#F8FAF9',
      card: '#FFFFFF',
      cardBorder: 'rgba(0,0,0,0.05)',
      text: '#050B07',
      textSub: '#4B6358',
      textMuted: '#8BA196',
      gold: '#B08D2D',
      danger: '#DC2626',
      green: '#16A34A',
    }
  }), [isDark]);

  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
