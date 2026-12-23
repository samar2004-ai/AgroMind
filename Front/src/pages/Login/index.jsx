/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { SHARED_FORM_STYLES } from '../../utils/helpers';
import { EyeOff, EyeOpen, LeafLogo } from './components';
import { BG_LOGOS, FEATURES } from './constants';

// JURY-FUNC: Orchestre la logique metier pour: login.
export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.state?.info) {
      setInfo(String(location.state.info));
    }
  }, [location.state]);

  // JURY-FUNC: Orchestre la logique metier pour: handle submit.
  const handleSubmit = async (event) => {
    event.preventDefault();

    const safeIdentifier = String(identifier || '').trim();
    const safePassword = String(password || '');

    if (!safeIdentifier || !safePassword) {
      setError('Veuillez remplir tous les champs.');
      return;
    }

    setError('');
    setInfo('');
    setLoading(true);

    try {
      const loginResult = await login(safeIdentifier, safePassword);
      if (!loginResult?.success) {
        // If demo credentials were used and backend is down, offer demo mode
        if (safeIdentifier === 'demo@smartfarm.local') {
          demoLogin();
          navigate('/');
          return;
        }
        setError(loginResult?.message || 'Email ou mot de passe incorrect.');
        setLoading(false);
        return;
      }

      navigate('/');
    } catch (err) {
      // If backend is unreachable with demo credentials, use demo mode
      if (String(identifier || '').trim() === 'demo@smartfarm.local') {
        demoLogin();
        navigate('/');
        return;
      }
      setError('Impossible de contacter le serveur.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-page" style={{
      height: '100vh',
      width: '100%',
      position: 'relative',
      background: `url(${process.env.PUBLIC_URL}/smartfarm-bg.png) center/cover no-repeat`,
      fontFamily: 'DM Sans, Inter, sans-serif',
      overflow: 'hidden'
    }}>
      <style>{SHARED_FORM_STYLES}</style>

      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        {BG_LOGOS.map((position, index) => (
          <div
            key={index}
            style={{
              position: 'absolute',
              top: position.top,
              left: position.left,
              right: position.right,
              bottom: position.bottom,
              transform: `rotate(${position.rotate}deg)`,
              opacity: 0.08,
            }}
          >
            <LeafLogo size={position.size} color="#C9A84C" opacity={0.12} />
          </div>
        ))}
      </div>

      <div className="auth-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(360px, 600px)', height: '100%' }}>
        <section
          className="auth-hero"
          style={{
            padding: '72px 88px',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            background: 'linear-gradient(to right, rgba(2, 6, 4, 0.95) 0%, rgba(2, 6, 4, 0.4) 100%)',
          }}
        >
          <div style={{ position: 'relative', zIndex: 2, maxWidth: 560 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 48 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(201,168,76,0.18), rgba(201,168,76,0.08))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LeafLogo size={32} />
              </div>
              <div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#E8D080', letterSpacing: '-0.02em', lineHeight: 1 }}>AgroMind</div>
                <div style={{ fontSize: 10, color: '#7D6C3A', letterSpacing: '0.24em' }}>IOT MONITOR</div>
              </div>
            </div>

            <h1 style={{ fontSize: 'clamp(40px, 5vw, 56px)', fontWeight: 900, color: '#E2EDE7', marginBottom: 20 }}>
              Pilotez votre ferme
              <br />
              <span style={{ background: 'linear-gradient(90deg, #C9A84C, #E8D080)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                depuis un seul tableau de bord
              </span>
            </h1>

            <p style={{ color: '#93A79C', fontSize: 16, maxWidth: 520, marginBottom: 28 }}>
              Suivez vos capteurs IoT, recevez des alertes utiles et gardez un historique clair de vos cultures.
            </p>

            <div className="auth-hero-feature-list" style={{ display: 'grid', gap: 14 }}>
              {FEATURES.map((feature) => (
                <div
                  key={feature.text}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'rgba(10, 20, 13, 0.42)',
                    border: '1px solid rgba(201,168,76,0.12)',
                  }}
                >
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#C9A84C', boxShadow: '0 0 12px rgba(201,168,76,0.45)' }} />
                  <span style={{ color: '#D8E5DE', fontSize: 14 }}>{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          className="auth-panel"
          style={{
            padding: '48px 80px',
            background: 'rgba(3, 7, 5, 0.65)',
            backdropFilter: 'blur(35px) brightness(0.8)',
            WebkitBackdropFilter: 'blur(35px) brightness(0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            zIndex: 1,
            borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
            boxShadow: '-15px 0 45px rgba(0,0,0,0.6)'
          }}
        >
          <form className="auth-form" onSubmit={handleSubmit} style={{ width: '100%', maxWidth: 540 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, rgba(201,168,76,0.18), rgba(201,168,76,0.08))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LeafLogo size={32} />
              </div>
              <div>
                <div className="auth-form-title" style={{ fontSize: 32, fontWeight: 900, color: '#E8D080', letterSpacing: '-0.02em' }}>Connexion</div>
                <div className="auth-form-subtitle" style={{ fontSize: 16, color: '#A3B8AD', marginTop: 6 }}>Accedez a votre tableau de bord AgroMind</div>
              </div>
            </div>

            {info && !error ? (
              <div style={{ marginBottom: 14, color: '#A7F3D0', padding: 12, borderRadius: 12, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                {info}
              </div>
            ) : null}

            {error ? (
              <div style={{ marginBottom: 14, color: '#FCA5A5', padding: 12, borderRadius: 12, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.14)' }}>
                {error}
              </div>
            ) : null}

            <div style={{ display: 'grid', gap: 24 }}>
              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#F0F4F2', marginBottom: 12, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Adresse Email</label>
                <input
                  className="lp-input"
                  type="email"
                  name="identifier"
                  autoComplete="username"
                  placeholder="vous@email.com"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(201, 168, 76, 0.3)',
                    padding: '18px 24px',
                    fontSize: 18,
                    borderRadius: 16
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#F0F4F2', marginBottom: 12, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Mot de Passe</label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="lp-input"
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Votre mot de passe"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    style={{
                      padding: '18px 60px 18px 24px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(201, 168, 76, 0.3)',
                      fontSize: 18,
                      borderRadius: 16
                    }}
                  />
                  <button className="lp-toggle-pass" type="button" onClick={() => setShowPass((value) => !value)} aria-label="Afficher le mot de passe">
                    {showPass ? <EyeOff /> : <EyeOpen />}
                  </button>
                </div>
                <div style={{ marginTop: 10, textAlign: 'right' }}>
                  <Link to="/forgot-password" style={{ fontSize: 14, color: '#C9A84C', fontWeight: 800 }}>
                    Mot de passe oublie ?
                  </Link>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                <button className="lp-btn" type="submit" disabled={loading}>
                  <span style={{ position: 'relative', zIndex: 1 }}>{loading ? 'Connexion en cours...' : 'Se connecter'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('/demo')}
                style={{ width: '100%', minHeight: 54, borderRadius: 14, border: '1px solid #C9A84C', background: 'transparent', color: '#E8D080', font: 'inherit', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
              >
                Essayer la démo, sans compte
              </button>

              <div style={{ marginTop: 24, textAlign: 'center' }}>
                <span style={{ fontSize: 16, color: '#6B8978' }}>Pas encore de compte ? </span>
                <Link to="/signup" style={{ fontSize: 16, color: '#C9A84C', fontWeight: 800 }}>
                  Creer votre compte
                </Link>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}




