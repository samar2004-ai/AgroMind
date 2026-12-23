/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\App.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GLOBAL_STYLES, SHARED_FORM_STYLES, T } from './utils/helpers';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import Dashboard from './pages/Dashboard';
import AlertsRecommendations from './pages/AlertsRecommendations';
import History from './pages/History';
import Reports from './pages/Reports';
import Nodes from './pages/Nodes';
import SettingsFarmSetup from './pages/SettingsFarmSetup/index';
import RequestsPage from './pages/Requests';
import RegistrationsPage from './pages/Registrations';
import Sidebar from './components/Sidebar';
import { DemoBanner, DemoEntry } from './demo/DemoUI';

// JURY-FUNC: Orchestre la logique metier pour: smart farm logo.
const SmartFarmLogo = ({ size = 40, color = '#C9A84C', opacity = 1, style = {} }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', opacity, ...style }}>
    <path d="M50 85 C50 85 12 68 10 35 C10 35 28 28 42 42 C48 48 50 58 50 85Z" fill={color} opacity="0.95" />
    <path d="M50 85 C44 65 28 50 18 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.5" />
    <path d="M50 85 C50 85 88 68 90 35 C90 35 72 28 58 42 C52 48 50 58 50 85Z" fill={color} opacity="0.75" />
    <path d="M50 85 C56 65 72 50 82 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
    <path d="M50 85 L50 92" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M50 40 C50 40 38 28 42 15 C42 15 55 18 56 32 C57 38 50 40 50 40Z" fill={color} opacity="0.9" />
    <path d="M36 92 Q50 88 64 92" stroke={color} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
  </svg>
);

const BG_LOGOS_DEFAULT = [
  { size: 340, top: '-80px', left: '-80px', rotate: -20, opacity: 0.05 },
  { size: 260, top: '-40px', right: '-60px', rotate: 30, opacity: 0.05 },
  { size: 200, bottom: '60px', left: '-50px', rotate: -10, opacity: 0.05 },
  { size: 280, bottom: '-60px', right: '-40px', rotate: 15, opacity: 0.05 },
  { size: 150, top: '40%', left: '38%', rotate: 5, opacity: 0.05 },
];
const BG_LOGOS_ADMIN = [
  { size: 360, top: '-90px', left: '-100px', rotate: -18, opacity: 0.08 },
  { size: 300, top: '-70px', right: '-80px', rotate: 24, opacity: 0.08 },
  { size: 220, bottom: '30px', left: '-70px', rotate: -10, opacity: 0.075 },
  { size: 310, bottom: '-70px', right: '-55px', rotate: 14, opacity: 0.08 },
  { size: 170, top: '45%', left: '42%', rotate: 6, opacity: 0.07 },
];
const MAIN_WATERMARKS_ADMIN = [
  { size: 310, top: '-70px', right: '-65px', rotate: 16, opacity: 0.11 },
  { size: 260, bottom: '-85px', left: '-65px', rotate: -18, opacity: 0.095 },
  { size: 180, top: '36%', left: '48%', rotate: 8, opacity: 0.065 },
];

// JURY-FUNC: Orchestre la logique metier pour: layout.
function Layout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const shellLogos = isAdmin ? BG_LOGOS_ADMIN : BG_LOGOS_DEFAULT;

  return (
    <div
      className="app-root"
      style={{
        minHeight: '100vh',
        overflow: 'hidden',
        position: 'relative',
        background: 'radial-gradient(circle at top left, #0d2713 0%, #04100b 45%, #020704 100%)',
        color: T.text,
        fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
        fontSize: 16,
        lineHeight: 1.45,
      }}
    >
      <style>{SHARED_FORM_STYLES}</style>
      <style>{`
        @keyframes bgFloat {
          0%,100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-16px) scale(1.02); }
        }
        @keyframes bgGlow {
          0%,100% { opacity: 1; }
          50% { opacity: 0.82; }
        }
        .bg-logo-app { position: absolute; pointer-events: none; z-index: 0; animation: bgFloat 14s ease-in-out infinite; }
        .bg-logo-app:nth-child(2) { animation-delay: -3s; }
        .bg-logo-app:nth-child(3) { animation-delay: -6s; }
        .bg-logo-app:nth-child(4) { animation-delay: -9s; }
        .bg-logo-app:nth-child(5) { animation-delay: -4.5s; }
        .main-bg-logo { position: absolute; pointer-events: none; animation: bgFloat 16s ease-in-out infinite, bgGlow 10s ease-in-out infinite; }
        .main-bg-logo:nth-child(2) { animation-delay: -4s, -2s; }
        .main-bg-logo:nth-child(3) { animation-delay: -8s, -5s; }
      `}</style>

      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
        {shellLogos.map((item, index) => (
          <div key={index} className="bg-logo-app" style={{ top: item.top, bottom: item.bottom, left: item.left, right: item.right, transform: `rotate(${item.rotate}deg)` }}>
            <SmartFarmLogo size={item.size} color="#C9A84C" opacity={item.opacity} />
          </div>
        ))}
      </div>

      <div className="app-shell" style={{ display: 'flex', height: '100vh', position: 'relative', zIndex: 1 }}>
        <Sidebar />
        <main
          className="app-main"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 24,
            border: isAdmin ? '1px solid rgba(201,168,76,0.28)' : `1px solid ${T.border}`,
            boxShadow: isAdmin ? '0 0 40px rgba(0,0,0,0.52), 0 0 0 1px rgba(201,168,76,0.08) inset' : '0 0 40px rgba(0,0,0,0.5)',
            background: 'transparent',
          }}
        >
          {isAdmin ? (
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
              {MAIN_WATERMARKS_ADMIN.map((item, index) => (
                <div
                  key={`admin-wm-${index}`}
                  className="main-bg-logo"
                  style={{
                    top: item.top,
                    bottom: item.bottom,
                    left: item.left,
                    right: item.right,
                    transform: `rotate(${item.rotate}deg)`,
                    filter: 'saturate(1.05)',
                  }}
                >
                  <SmartFarmLogo size={item.size} color="#C9A84C" opacity={item.opacity} />
                </div>
              ))}
            </div>
          ) : null}
          <DemoBanner />
          <div className="app-main-scroll" style={{ flex: 1, overflowY: 'auto', position: 'relative', zIndex: 1 }}>{children}</div>
        </main>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        style={{
          padding: 40,
          color: '#F87171',
          background: '#0A0A0A',
          minHeight: '100vh',
          fontFamily: 'monospace',
        }}
      >
        <h2>L'application a plante</h2>
        <pre style={{ background: '#1A1A1A', padding: 20, whiteSpace: 'pre-wrap', borderRadius: 8 }}>
          {this.state.error ? String(this.state.error) : ''}
        </pre>
        <pre
          style={{
            background: '#1A1A1A',
            padding: 20,
            whiteSpace: 'pre-wrap',
            marginTop: 10,
            fontSize: 12,
            borderRadius: 8,
          }}
        >
          {this.state.errorInfo?.componentStack || ''}
        </pre>
        <button
          onClick={() => {
            localStorage.clear();
            window.location.href = '/login';
          }}
          style={{
            padding: '10px 20px',
            marginTop: 20,
            background: '#F87171',
            color: '#000',
            border: 'none',
            cursor: 'pointer',
            borderRadius: 5,
          }}
        >
          Revenir a la connexion
        </button>
      </div>
    );
  }
}

// JURY-FUNC: Orchestre la logique metier pour: app routes.
function AppRoutes() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/demo" element={<DemoEntry />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<Layout><Dashboard /></Layout>} />
      <Route path="/alerts" element={<Layout><AlertsRecommendations /></Layout>} />
      <Route
        path="/history"
        element={isAdmin ? <Layout><History /></Layout> : <Navigate to="/dashboard" replace />}
      />
      <Route path="/reports" element={<Layout><Reports /></Layout>} />
      <Route
        path="/nodes"
        element={isAdmin ? <Layout><Nodes /></Layout> : <Navigate to="/dashboard" replace />}
      />
      <Route path="/settings" element={<Layout><SettingsFarmSetup /></Layout>} />
      <Route path="/farmer/requests" element={<Layout><RequestsPage mode="farmer" /></Layout>} />
      <Route path="/admin/requests" element={<Layout><RequestsPage mode="admin" /></Layout>} />
      <Route path="/admin/registrations" element={<Layout><RegistrationsPage /></Layout>} />
      <Route path="/requests" element={<Navigate to={isAdmin ? "/admin/requests" : "/farmer/requests"} replace />} />
      <Route path="/registrations" element={<Navigate to={isAdmin ? "/admin/registrations" : "/dashboard"} replace />} />
      <Route path="/farm-setup" element={<Navigate to="/settings" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

// JURY-FUNC: Orchestre la logique metier pour: app.
export default function App() {
  return (
    <ErrorBoundary>
      <style>{GLOBAL_STYLES}</style>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}


