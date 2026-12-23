import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isDemo } from './demo';

// Adresse /demo : ouvre la demo directement, sans compte.
export function DemoEntry() {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    demoLogin();
    navigate('/dashboard', { replace: true });
  }, [demoLogin, navigate]);
  return null;
}

export function DemoBanner() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user || !isDemo()) return null;
  return (
    <div
      role="note"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px 16px', flexWrap: 'wrap', padding: '10px 20px', background: '#C9A84C', color: '#0a1f0f', fontSize: 14, fontWeight: 600, position: 'relative', zIndex: 2 }}
    >
      <span>Démo : toutes les données sont fictives. Si un mot de passe est demandé, écrivez « demo ».</span>
      <button
        type="button"
        onClick={() => { logout(); navigate('/login'); }}
        style={{ minHeight: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #0a1f0f', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
      >
        Quitter la démo
      </button>
    </div>
  );
}
