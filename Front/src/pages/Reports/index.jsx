/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useEffect, useState } from 'react';
import { API_URL } from '../../config/api';
import { useAuth } from '../../context/AuthContext';
import { T } from '../../utils/helpers';
import { getAuthHeaders } from '../../utils/authToken';
import MonthlyReport from './MonthlyReport';

// JURY-FUNC: Orchestre la logique metier pour: reports.
export default function Reports() {
  const { user, logout } = useAuth();
  const [farmId, setFarmId] = useState(user?.farmId || null);
  const [farmName, setFarmName] = useState(user?.farmName || '');
  const [loadingFarm, setLoadingFarm] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id) return;

    let mounted = true;
    // JURY-FUNC: Recupere les donnees pour: fetch farm.
    const fetchFarm = async () => {
      setLoadingFarm(true);
      setError('');
      try {
        if (user?.farmId) {
          if (mounted) {
            setFarmId(user.farmId);
            setFarmName(user.farmName || '');
            setLoadingFarm(false);
          }
          return;
        }

        const response = await fetch(`${API_URL}/api/farms/user/${user.id}`, {
          headers: getAuthHeaders(),
        });

        if (response.status === 401) {
          logout();
          throw new Error('Session expiree. Reconnecte-toi.');
        }

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.detail || 'Impossible de charger la ferme.');
        }

        const payload = await response.json();
        if (!mounted) return;
        const firstFarm = (Array.isArray(payload) ? payload : [])[0];
        if (firstFarm) {
          setFarmId(firstFarm.id);
          setFarmName(firstFarm.farm_name || firstFarm.farmName || '');
        } else {
          setFarmId(null);
          setFarmName('');
        }
      } catch (fetchError) {
        if (!mounted) return;
        setError(fetchError.message || 'Erreur lors du chargement de la ferme.');
        setFarmId(null);
        setFarmName('');
      } finally {
        if (mounted) setLoadingFarm(false);
      }
    };

    fetchFarm();
    return () => {
      mounted = false;
    };
  }, [user?.id, user?.farmId, user?.farmName, logout]);

  if (loadingFarm) {
    return <div style={{ padding: 24 }}>Chargement de la ferme...</div>;
  }

  if (error) {
    return <div style={{ padding: 24, color: '#DC2626' }}>{error}</div>;
  }

  if (!farmId) {
    return <div style={{ padding: 24 }}>Aucune ferme disponible pour generer un rapport.</div>;
  }

  return (
    <div>
      <div
        style={{
          padding: '14px 24px 0',
          background: T.bg,
          borderBottom: `1px solid ${T.border}`,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Ferme:</span>
        <span style={{ marginLeft: 8, fontSize: 13, color: T.textSub }}>{farmName || 'Ferme AgroMind'}</span>
      </div>

      <MonthlyReport farmId={farmId} />
    </div>
  );
}


