/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\HomeScroll\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import Dashboard from '../Dashboard';
import AlertsRecommendations from '../AlertsRecommendations';
import Reports from '../Reports/index';
import SettingsFarmSetup from '../SettingsFarmSetup/index';
import History from '../History';
import Nodes from '../Nodes';
import { useAuth } from '../../context/AuthContext';

const sections = [
  { id: 'dashboard', component: <Dashboard /> },
  { id: 'alerts', component: <AlertsRecommendations /> },
  { id: 'history', component: <History /> },
  { id: 'reports', component: <Reports /> },
  { id: 'nodes', component: <Nodes /> },
  { id: 'settings', component: <SettingsFarmSetup /> },
];

// JURY-FUNC: Orchestre la logique metier pour: home scroll.
export default function HomeScroll() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const visibleSections = useMemo(
    () => (
      isAdmin
        ? sections.filter((section) => !['alerts', 'history', 'reports'].includes(section.id))
        : sections
    ),
    [isAdmin]
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const sectionId = String(params.get('section') || '').trim().toLowerCase();
    if (!sectionId) return;
    if (!visibleSections.some((section) => section.id === sectionId)) return;

    const timer = window.setTimeout(() => {
      const target = document.getElementById(sectionId);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [location.search, visibleSections]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 100 }}>
      {visibleSections.map((section) => (
        <section key={section.id} id={section.id} style={{ scrollMarginTop: '80px' }}>
          {section.component}
        </section>
      ))}
    </div>
  );
}


