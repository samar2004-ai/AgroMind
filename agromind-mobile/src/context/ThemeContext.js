/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\agromind-mobile\src\context\ThemeContext.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { useColorScheme } from 'nativewind';
import { COLORS } from '../utils/constants';

const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [isDark, setIsDark] = useState(colorScheme === 'dark' || true); // Default to true if undefined

  useEffect(() => {
    if (colorScheme) {
      setIsDark(colorScheme === 'dark');
    }
  }, [colorScheme]);

  // JURY-FUNC: Orchestre la logique metier pour: toggle theme.
  const toggleTheme = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    setIsDark(!isDark);
    setColorScheme(nextTheme);
  };

  const theme = useMemo(() => ({
    isDark,
    toggleTheme,
    colors: isDark ? {
      bg: '#050B07',
      card: 'rgba(8,18,10,0.78)',
      cardBorder: 'rgba(74,222,128,0.08)',
      text: '#F3F6E9',
      textSub: '#B1C5A5',
      textMuted: '#7A9E7A',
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


