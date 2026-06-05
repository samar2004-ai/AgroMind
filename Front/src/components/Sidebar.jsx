/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\Sidebar.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { T } from '../utils/helpers';
import SmartFarmLogo from '../pages/Smartfarmlogo';

const NAV = [
  { id: 'dashboard', label: 'Cockpit AgroMind', path: '/dashboard' },
  { id: 'alerts', label: 'Alertes et recos', path: '/alerts' },
  { id: 'history', label: 'Historique', path: '/history' },
  { id: 'registrations', label: 'Inscriptions', path: '/admin/registrations' },
  { id: 'requests', label: 'Demandes', path: '/requests' },
  { id: 'reports', label: 'Rapports mensuels', path: '/reports' },
  { id: 'nodes', label: 'Noeuds', path: '/nodes' },
  { id: 'settings', label: 'Parametres', path: '/settings' },
];

const FARMER_NAV_ORDER = ['dashboard', 'alerts', 'reports', 'requests', 'settings'];
const FARMER_NAV_LABELS = {
  dashboard: 'Accueil',
  alerts: 'Alertes',
  reports: 'Rapport',
  requests: 'Demande',
  settings: 'Profil',
};

// JURY-FUNC: Orchestre la logique metier pour: sidebar.
export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const [activeId, setActiveId] = useState('dashboard');
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const ADMIN_ONLY_NAV_IDS = useMemo(() => new Set(['registrations']), []);
  const navItems = useMemo(
    () => (
      isAdmin
        ? NAV.filter((item) => !['alerts', 'history', 'reports'].includes(item.id))
        : FARMER_NAV_ORDER
            .map((id) => NAV.find((item) => item.id === id))
            .filter(Boolean)
            .filter((item) => !ADMIN_ONLY_NAV_IDS.has(item.id) && item.id !== 'nodes')
            .map((item) => ({ ...item, label: FARMER_NAV_LABELS[item.id] || item.label }))
    ),
    [ADMIN_ONLY_NAV_IDS, isAdmin]
  );
  const requestsPath = isAdmin ? '/admin/requests' : '/farmer/requests';
  const requestsLabel = isAdmin ? 'Gestion demandes' : 'Demande';

  const farmName = user?.farmName || user?.farm?.farmName || 'Ferme AgroMind';
  const orgName = isAdmin ? 'Administration AgroMind' : farmName;
  const orgSubtitle = isAdmin ? 'SUPERVISION SYSTEME' : 'SURVEILLANCE IOT';
  const displayName = user?.fullName || user?.name || user?.email || 'Utilisateur';

  useEffect(() => {
    const pathname = String(location.pathname || '').toLowerCase();
    if (pathname === '/settings') {
      setActiveId('settings');
      return;
    }
    if (pathname === '/requests' || pathname === '/admin/requests' || pathname === '/farmer/requests') {
      setActiveId('requests');
      return;
    }
    if (pathname === '/admin/registrations' || pathname === '/registrations') {
      setActiveId('registrations');
      return;
    }
    if (pathname === '/alerts') {
      setActiveId('alerts');
      return;
    }
    if (pathname === '/history') {
      setActiveId('history');
      return;
    }
    if (pathname === '/reports') {
      setActiveId('reports');
      return;
    }
    if (pathname === '/nodes') {
      setActiveId('nodes');
      return;
    }
    if (pathname === '/' || pathname === '/dashboard') {
      setActiveId('dashboard');
      return;
    }
  }, [location.pathname]);

  // JURY-FUNC: Orchestre la logique metier pour: handle nav click.
  const handleNavClick = (id) => {
    if (id === 'requests') {
      navigate(requestsPath);
      setActiveId(id);
      return;
    }
    const item = navItems.find((entry) => entry.id === id);
    if (!item?.path) return;
    navigate(item.path);
    setActiveId(id);
  };

  const width = open ? 248 : 68;

  return (
    <aside
      className="app-sidebar"
      style={{
        width,
        minWidth: width,
        height: '100%',
        background: T.sidebar,
        border: `1px solid ${T.border}`,
        borderRadius: 24,
        display: 'flex',
        flexDirection: 'column',
        transition: 'width .3s cubic-bezier(0.16, 1, 0.3, 1)',
        overflow: 'hidden',
        zIndex: 20,
        boxShadow: '0 10px 40px rgba(0,0,0,0.4)',
      }}
    >
      <div style={{ padding: '20px 16px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            flexShrink: 0,
            background: T.gradient,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
          }}
        >
          <SmartFarmLogo size={28} />
        </div>

        {open ? (
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: T.text }}>{orgName}</div>
            <div style={{ fontSize: 10, color: T.textMuted, letterSpacing: 2, fontFamily: 'monospace' }}>{orgSubtitle}</div>
          </div>
        ) : null}

        <button
          onClick={() => setOpen((value) => !value)}
          style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: T.textMuted, fontSize: 16, flexShrink: 0 }}
          aria-label={open ? 'Reduire la barre laterale' : 'Ouvrir la barre laterale'}
        >
          {open ? '<' : '>'}
        </button>
      </div>

      <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }}>
        {open ? <div style={{ padding: '6px 12px 8px', fontSize: 10, color: T.textMuted, letterSpacing: 2, fontFamily: 'monospace' }}>NAVIGATION</div> : null}

        {navItems.map((item) => {
          const active = activeId === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              title={!open ? (item.id === 'requests' ? requestsLabel : item.label) : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: open ? '12px 14px' : '13px',
                borderRadius: 10,
                border: 'none',
                cursor: 'pointer',
                width: '100%',
                textAlign: 'left',
                whiteSpace: 'nowrap',
                background: active ? T.accentMuted : 'transparent',
                borderLeft: `3px solid ${active ? T.accent : 'transparent'}`,
                color: active ? T.accentLight : T.textSub,
                justifyContent: open ? 'flex-start' : 'center',
                transition: 'all .15s',
              }}
            >
              {open ? <span style={{ fontSize: 14, fontWeight: active ? 600 : 400, flex: 1 }}>{item.id === 'requests' ? requestsLabel : item.label}</span> : null}
              {open && active ? <div style={{ width: 7, height: 7, borderRadius: '50%', background: T.accent }} /> : null}
            </button>
          );
        })}
      </nav>

      <div style={{ padding: '12px 10px', borderTop: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div
          style={{
            marginBottom: 10,
            padding: '10px 12px',
            background: '#4ADE800A',
            borderRadius: 10,
            border: `1px solid ${T.border}`,
            minHeight: 60,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
          title={isAdmin ? 'Administration systeme AgroMind' : (farmName ? `Ferme: ${farmName}` : 'Ferme non renseignee')}
        >
          {open ? (
            <>
              <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>{displayName}</div>
              <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2, textTransform: 'capitalize' }}>{user?.role || 'Utilisateur'}</div>
              {isAdmin ? (
                <div style={{ fontSize: 11, color: '#A3F7B8', marginTop: 4, fontWeight: 600 }}>Supervision systeme</div>
              ) : (farmName ? <div style={{ fontSize: 11, color: '#A3F7B8', marginTop: 4, fontWeight: 600 }}>{farmName}</div> : null)}
            </>
          ) : (
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600, textAlign: 'center' }}>AM</div>
          )}
        </div>

        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          style={{
            width: '100%',
            padding: '10px 12px',
            background: '#EF444410',
            border: '1px solid #EF444428',
            borderRadius: 10,
            color: '#F87171',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            justifyContent: open ? 'flex-start' : 'center',
          }}
        >
          <span>Sortie</span>
          {open ? <span>Deconnexion</span> : null}
        </button>
      </div>
    </aside>
  );
}





