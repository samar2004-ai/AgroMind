import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { T } from '../utils/helpers';
import { API_URL } from '../config/api';
import { getAuthToken } from '../utils/authToken';
import SmartFarmLogo from '../pages/Smartfarmlogo';

const NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'alerts', label: 'Alertes et recos' },
  { id: 'history', label: 'Historique' },
  { id: 'reports', label: 'Rapports mensuels' },
  { id: 'nodes', label: 'Nœuds' },
  { id: 'settings', label: 'Paramètres ferme' },
];

export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const [activeId, setActiveId] = useState('dashboard');
  const [liveNodes, setLiveNodes] = useState([]);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const SECTION_IDS = new Set(['dashboard', 'alerts', 'history', 'reports', 'nodes']);

  const farmName = user?.farmName || user?.farm?.farmName || 'Ferme AgroMind';
  const displayName = user?.fullName || user?.name || user?.email || 'Utilisateur';

  useEffect(() => {
    if (location.pathname !== '/') return undefined;

    const scrollContainer = document.querySelector('main > div');
    if (!scrollContainer) return undefined;

    const handleScroll = () => {
      let currentId = 'dashboard';
      let minDistance = window.innerHeight;

      NAV.forEach((item) => {
        const element = document.getElementById(item.id);
        if (!element) return;

        const rect = element.getBoundingClientRect();
        const distance = Math.abs(rect.top - 100);
        if (distance < minDistance) {
          minDistance = distance;
          currentId = item.id;
        }
      });

      setActiveId(currentId);
    };

    handleScroll();
    scrollContainer.addEventListener('scroll', handleScroll);
    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/settings') {
      setActiveId('settings');
      return;
    }
    if (location.pathname === '/') {
      setActiveId((current) => (current === 'settings' ? 'dashboard' : current));
    }
  }, [location.pathname]);

  // Fetch real nodes from API
  useEffect(() => {
    let mounted = true;
    const fetchNodes = async () => {
      const token = getAuthToken();
      if (!token) return;
      try {
        const res = await fetch(`${API_URL}/api/nodes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          window.dispatchEvent(new Event('sf-auth-expired'));
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!mounted) return;
        setLiveNodes(
          (Array.isArray(data) ? data : []).map((n) => ({
            id: n.node_id || n.name || `Node ${n.id}`,
            zone: `Zone ${n.zone_id}`,
            status: n.status === 'active' ? 'online' : 'offline',
          }))
        );
      } catch {
        // Non-blocking: sidebar still works without nodes
      }
    };
    fetchNodes();
    const interval = window.setInterval(fetchNodes, 30000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // Navigation: redirige vers la page correspondante
  const handleNavClick = (id) => {
    if (id === 'settings') {
      navigate('/settings');
      setActiveId(id);
      return;
    }

    if (!SECTION_IDS.has(id)) return;

    if (location.pathname !== '/') {
      navigate('/');
      window.setTimeout(() => {
        const target = document.getElementById(id);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      const target = document.getElementById(id);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setActiveId(id);
  };

  const width = open ? 248 : 68;

  return (
    <aside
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
            <div style={{ fontWeight: 800, fontSize: 17, color: T.text }}>{farmName}</div>
            <div style={{ fontSize: 10, color: T.textMuted, letterSpacing: 2, fontFamily: 'monospace' }}>IOT MONITOR</div>
          </div>
        ) : null}

        <button
          onClick={() => setOpen((value) => !value)}
          style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: T.textMuted, fontSize: 16, flexShrink: 0 }}
          aria-label={open ? 'Réduire la barre latérale' : 'Ouvrir la barre latérale'}
        >
          {open ? '<' : '>'}
        </button>
      </div>

      <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }}>
        {open ? <div style={{ padding: '6px 12px 8px', fontSize: 10, color: T.textMuted, letterSpacing: 2, fontFamily: 'monospace' }}>NAVIGATION</div> : null}

        {NAV.map((item) => {
          const active = activeId === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              title={!open ? item.label : undefined}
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
              {open ? <span style={{ fontSize: 14, fontWeight: active ? 600 : 400, flex: 1 }}>{item.label}</span> : null}
              {open && active ? <div style={{ width: 7, height: 7, borderRadius: '50%', background: T.accent }} /> : null}
            </button>
          );
        })}
      </nav>

      {open ? (
        <div style={{ padding: '14px 16px', borderTop: `1px solid ${T.border}`, flexShrink: 0 }}>
          <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 10, letterSpacing: 2, fontFamily: 'monospace' }}>NŒUDS ESP32</div>
          {liveNodes.length === 0 ? (
            <div style={{ fontSize: 11, color: T.textMuted, fontStyle: 'italic' }}>Aucun nœud</div>
          ) : (
            liveNodes.map((node) => (
              <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    flexShrink: 0,
                    background: node.status === 'online' ? '#4ADE80' : '#EF4444',
                    boxShadow: node.status === 'online' ? '0 0 7px #4ADE8099' : 'none',
                  }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: T.text, fontWeight: 600 }}>{node.id}</div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>{node.zone}</div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: node.status === 'online' ? '#4ADE80' : '#EF4444' }}>
                  {node.status === 'online' ? 'ON' : 'OFF'}
                </span>
              </div>
            ))
          )}
        </div>
      ) : null}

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
          title={farmName ? `Ferme: ${farmName}` : 'Ferme non renseignée'}
        >
          {open ? (
            <>
              <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>{displayName}</div>
              <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2, textTransform: 'capitalize' }}>{user?.role || 'Utilisateur'}</div>
              {farmName ? <div style={{ fontSize: 11, color: '#A3F7B8', marginTop: 4, fontWeight: 600 }}>{farmName}</div> : null}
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
          <span>OUT</span>
          {open ? <span>Déconnexion</span> : null}
        </button>
      </div>
    </aside>
  );
}



