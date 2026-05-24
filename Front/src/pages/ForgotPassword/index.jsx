/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\ForgotPassword\index.jsx
Role: Reinitialisation du mot de passe cote web avec code email.
*/

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { SHARED_FORM_STYLES } from '../../utils/helpers';
import { EyeOff, EyeOpen, LeafLogo } from '../Login/components';

const Notice = ({ notice }) => {
  if (!notice) return null;
  const isSuccess = notice.type === 'success';
  return (
    <div
      style={{
        marginBottom: 14,
        color: isSuccess ? '#A7F3D0' : '#FCA5A5',
        padding: 12,
        borderRadius: 12,
        background: isSuccess ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
        border: isSuccess ? '1px solid rgba(16,185,129,0.2)' : '1px solid rgba(239,68,68,0.14)',
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >
      <strong style={{ display: 'block', marginBottom: 4 }}>{notice.title}</strong>
      {notice.message}
    </div>
  );
};

export default function ForgotPassword() {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);
  const { forgotPassword, resetPassword } = useAuth();
  const navigate = useNavigate();

  const requestCode = async (event) => {
    event.preventDefault();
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
        setNotice({
          type: 'success',
          title: 'Code envoye',
          message: result.message || 'Si cet email existe, un code de reinitialisation a ete envoye.',
        });
      } else {
        setNotice({ type: 'error', title: 'Envoi impossible', message: result?.message || 'Erreur serveur.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (event) => {
    event.preventDefault();
    const cleanCode = String(code || '').trim();

    if (!cleanCode || !newPassword || !confirmPassword) {
      setNotice({ type: 'error', title: 'Champs obligatoires', message: 'Remplissez le code et le nouveau mot de passe.' });
      return;
    }
    if (cleanCode.length !== 6) {
      setNotice({ type: 'error', title: 'Code invalide', message: 'Le code doit contenir 6 chiffres.' });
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
      const result = await resetPassword({ email, code: cleanCode, newPassword });
      if (result?.success) {
        navigate('/login', {
          replace: true,
          state: { info: 'Mot de passe reinitialise. Connectez-vous avec le nouveau mot de passe.' },
        });
      } else {
        setNotice({ type: 'error', title: 'Code invalide', message: result?.message || 'Code invalide ou expire.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="auth-page"
      style={{
        minHeight: '100vh',
        width: '100%',
        position: 'relative',
        background: `url(${process.env.PUBLIC_URL}/smartfarm-bg.png) center/cover no-repeat`,
        fontFamily: 'DM Sans, Inter, sans-serif',
        overflow: 'auto',
      }}
    >
      <style>{SHARED_FORM_STYLES}</style>

      <div className="auth-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(360px, 600px)', minHeight: '100vh' }}>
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
                <div style={{ fontSize: 24, fontWeight: 900, color: '#E8D080', lineHeight: 1 }}>AgroMind</div>
                <div style={{ fontSize: 10, color: '#7D6C3A', letterSpacing: '0.24em' }}>SECURE ACCESS</div>
              </div>
            </div>

            <h1 style={{ fontSize: 'clamp(40px, 5vw, 56px)', fontWeight: 900, color: '#E2EDE7', marginBottom: 20, lineHeight: 1.08 }}>
              Recuperer
              <br />
              <span style={{ background: 'linear-gradient(90deg, #C9A84C, #E8D080)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                votre acces
              </span>
            </h1>

            <p style={{ color: '#93A79C', fontSize: 16, maxWidth: 520, lineHeight: 1.6 }}>
              Recevez un code de reinitialisation sur votre email puis definissez un nouveau mot de passe.
            </p>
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
            boxShadow: '-15px 0 45px rgba(0,0,0,0.6)',
          }}
        >
          <form className="auth-form" onSubmit={step === 'email' ? requestCode : submitReset} style={{ width: '100%', maxWidth: 540 }}>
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
                <div className="auth-form-title" style={{ fontSize: 30, fontWeight: 900, color: '#E8D080' }}>
                  {step === 'email' ? 'Mot de passe oublie' : 'Nouveau mot de passe'}
                </div>
                <div className="auth-form-subtitle" style={{ fontSize: 15, color: '#A3B8AD', marginTop: 6 }}>
                  {step === 'email' ? 'Un code vous sera envoye par email.' : 'Entrez le code recu et votre nouveau mot de passe.'}
                </div>
              </div>
            </div>

            <Notice notice={notice} />

            <div style={{ display: 'grid', gap: 18 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#F0F4F2', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Adresse email</label>
                <input
                  className="lp-input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  placeholder="vous@email.com"
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={step === 'reset'}
                  style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }}
                />
              </div>

              {step === 'reset' ? (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#F0F4F2', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Code email</label>
                    <input
                      className="lp-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={code}
                      placeholder="123456"
                      onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))}
                      style={{ padding: '16px 20px', fontSize: 18, letterSpacing: '0.16em', borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#F0F4F2', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Nouveau mot de passe</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="lp-input"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPassword}
                        placeholder="Nouveau mot de passe"
                        onChange={(event) => setNewPassword(event.target.value)}
                        style={{ padding: '16px 60px 16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }}
                      />
                      <button className="lp-toggle-pass" type="button" onClick={() => setShowPass((value) => !value)} aria-label="Afficher le mot de passe">
                        {showPass ? <EyeOff /> : <EyeOpen />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#F0F4F2', marginBottom: 10, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Confirmation</label>
                    <input
                      className="lp-input"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      placeholder="Confirmer le mot de passe"
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      style={{ padding: '16px 20px', fontSize: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(201, 168, 76, 0.3)' }}
                    />
                  </div>
                </>
              ) : null}

              <button className="lp-btn" type="submit" disabled={loading}>
                <span style={{ position: 'relative', zIndex: 1 }}>
                  {loading ? 'Patientez...' : step === 'email' ? 'Envoyer le code' : 'Reinitialiser'}
                </span>
              </button>

              {step === 'reset' ? (
                <button className="lp-btn-secondary" type="button" onClick={requestCode} disabled={loading}>
                  Renvoyer le code
                </button>
              ) : null}
            </div>

            <div style={{ marginTop: 26, textAlign: 'center' }}>
              <Link to="/login" style={{ fontSize: 15, color: '#C9A84C', fontWeight: 800 }}>
                Retour a la connexion
              </Link>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
