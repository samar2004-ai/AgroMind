import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GLOBAL_STYLES, SHARED_FORM_STYLES, T } from './utils/helpers';
import Login from './pages/Login';
import Signup from './pages/Signup';
import HomeScroll from './pages/HomeScroll';
import SettingsFarmSetup from './pages/SettingsFarmSetup/index';
import RequestsPage from './pages/Requests';
import Sidebar from './components/Sidebar';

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

const BG_LOGOS = [
  { size: 340, top: '-80px', left: '-80px', rotate: -20, opacity: 0.05 },
  { size: 260, top: '-40px', right: '-60px', rotate: 30, opacity: 0.05 },
  { size: 200, bottom: '60px', left: '-50px', rotate: -10, opacity: 0.05 },
  { size: 280, bottom: '-60px', right: '-40px', rotate: 15, opacity: 0.05 },
  { size: 150, top: '40%', left: '38%', rotate: 5, opacity: 0.05 },
];

function Layout({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div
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
        .bg-logo-app { position: absolute; pointer-events: none; z-index: 0; animation: bgFloat 14s ease-in-out infinite; }
        .bg-logo-app:nth-child(2) { animation-delay: -3s; }
        .bg-logo-app:nth-child(3) { animation-delay: -6s; }
        .bg-logo-app:nth-child(4) { animation-delay: -9s; }
        .bg-logo-app:nth-child(5) { animation-delay: -4.5s; }
      `}</style>

      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
        {BG_LOGOS.map((item, index) => (
          <div key={index} className="bg-logo-app" style={{ top: item.top, bottom: item.bottom, left: item.left, right: item.right, transform: `rotate(${item.rotate}deg)` }}>
            <SmartFarmLogo size={item.size} color="#C9A84C" opacity={item.opacity} />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', height: '100vh', position: 'relative', zIndex: 1 }}>
        <Sidebar />
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: 24,
            border: `1px solid ${T.border}`,
            boxShadow: '0 0 40px rgba(0,0,0,0.5)',
            background: 'transparent',
          }}
        >
          <div style={{ flex: 1, overflowY: 'auto' }}>{children}</div>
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

function AppRoutes() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/" element={<Layout><HomeScroll /></Layout>} />
      <Route path="/settings" element={<Layout><SettingsFarmSetup /></Layout>} />
      <Route path="/farmer/requests" element={<Layout><RequestsPage mode="farmer" /></Layout>} />
      <Route path="/admin/requests" element={<Layout><RequestsPage mode="admin" /></Layout>} />
      <Route path="/requests" element={<Navigate to={isAdmin ? "/admin/requests" : "/farmer/requests"} replace />} />
      <Route path="/farm-setup" element={<Navigate to="/settings" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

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
