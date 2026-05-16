/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\History\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useLiveData } from '../../hooks/useLiveData';
import { airLabel, statusColor } from '../../utils/helpers';

// JURY-FUNC: Orchestre la logique metier pour: history.
export default function History() {
  const { history } = useLiveData();
  const { user } = useAuth();
  const [visibleCurves, setVisibleCurves] = useState({
    temperature: true,
    humiditeAir: true,
    humiditeSol: true,
    qualiteAir: true,
    luminosite: true,
    soilEC: true,
  });

  const curves = [
    { key: 'temperature', label: 'TEMP AIR', color: '#F97316', dataKey: 'temperature', yAxisId: 'deg' },
    { key: 'humiditeAir', label: 'HUM AIR', color: '#38BDF8', dataKey: 'humiditeAir', yAxisId: 'pct' },
    { key: 'humiditeSol', label: 'HUM SOL', color: '#4ADE80', dataKey: 'humiditeSol', yAxisId: 'pct' },
    { key: 'qualiteAir', label: 'AIR', color: '#C084FC', dataKey: 'qualiteAir', yAxisId: 'ppm' },
    { key: 'luminosite', label: 'LUX', color: '#FBBF24', dataKey: 'luminosite', yAxisId: 'lux' },
    { key: 'soilEC', label: 'EC', color: '#A3E635', dataKey: 'soilEC', yAxisId: 'ec' },
  ];

  const hasHistory = Array.isArray(history) && history.length > 0;
  const visibleCount = curves.filter((curve) => visibleCurves[curve.key]).length;

  // JURY-FUNC: Orchestre la logique metier pour: show all curves.
  const showAllCurves = () =>
    setVisibleCurves({
      temperature: true,
      humiditeAir: true,
      humiditeSol: true,
      qualiteAir: true,
      luminosite: true,
      soilEC: true,
    });

  // JURY-FUNC: Orchestre la logique metier pour: hide all curves.
  const hideAllCurves = () =>
    setVisibleCurves({
      temperature: false,
      humiditeAir: false,
      humiditeSol: false,
      qualiteAir: false,
      luminosite: false,
      soilEC: false,
    });

  return (
    <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
        <h1 style={{ color: '#ECFDF5', margin: 0 }}>Historique {user?.farmName ? `- ${user.farmName}` : ''}</h1>
        <span style={{ color: '#94A3B8', fontSize: 13 }}>{user?.fullName ? `par ${user.fullName}` : ''}</span>
      </div>

      <div style={{ background: 'linear-gradient(135deg,#0F172A,#1E293B)', border: '1px solid #1E293B', borderRadius: 16, padding: '20px 20px 10px' }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: '#ECFDF5', marginBottom: 10 }}>Historique complet des capteurs</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            {curves.map((curve) => (
              <button
                key={curve.key}
                onClick={() => setVisibleCurves((current) => ({ ...current, [curve.key]: !current[curve.key] }))}
                style={{
                  background: visibleCurves[curve.key] ? `${curve.color}22` : 'transparent',
                  border: `1px solid ${visibleCurves[curve.key] ? curve.color : '#334155'}`,
                  color: visibleCurves[curve.key] ? curve.color : '#64748B',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {curve.label}
              </button>
            ))}
            <button
              onClick={showAllCurves}
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid #475569', color: '#E2E8F0', padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              Reinitialiser (defaut)
            </button>
            <button
              onClick={hideAllCurves}
              style={{ background: 'transparent', border: '1px solid #334155', color: '#94A3B8', padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Tout masquer
            </button>
          </div>
          <div style={{ fontSize: 11, color: '#4B6B3E', fontFamily: "'DM Mono', monospace" }}>
            Dernieres 40 mesures - {visibleCount}/{curves.length} courbes visibles
          </div>
        </div>

        {!hasHistory ? (
          <div style={{ height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 14 }}>
            Aucune donnee historique disponible pour le moment.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={history} margin={{ top: 4, right: 52, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#243B1E" />
              <XAxis dataKey="time" tick={{ fill: '#4B6B3E', fontSize: 10 }} interval={4} />

              <YAxis yAxisId="deg" orientation="left" width={40} tick={{ fill: '#F97316', fontSize: 9 }} />
              <YAxis yAxisId="pct" orientation="left" width={34} tick={{ fill: '#38BDF8', fontSize: 9 }} />
              <YAxis yAxisId="ppm" orientation="right" width={38} tick={{ fill: '#C084FC', fontSize: 9 }} />
              <YAxis yAxisId="lux" orientation="right" width={42} tick={{ fill: '#FBBF24', fontSize: 9 }} tickFormatter={(v) => `${Math.round((Number(v) || 0) / 1000)}k`} />
              <YAxis yAxisId="ec" orientation="right" width={34} tick={{ fill: '#A3E635', fontSize: 9 }} />

              <Tooltip contentStyle={{ background: '#162013', border: '1px solid #1E293B', borderRadius: 8, fontSize: 12 }} labelStyle={{ color: '#86EFAC' }} />

              {curves.map((curve) =>
                visibleCurves[curve.key] ? (
                  <Line
                    key={curve.key}
                    yAxisId={curve.yAxisId}
                    type="monotone"
                    dataKey={curve.dataKey}
                    stroke={curve.color}
                    strokeWidth={2}
                    dot={false}
                    name={curve.label}
                    isAnimationActive={false}
                    connectNulls
                  />
                ) : null
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={{ background: 'linear-gradient(135deg,#0F172A,#1E293B)', border: '1px solid #1E293B', borderRadius: 16, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #1E293B', fontWeight: 600, fontSize: 14, color: '#ECFDF5' }}>Tableau des donnees</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#0E1A0B' }}>{['Heure', 'Temp C', 'Hum air %', 'Hum sol %', 'Lux', 'Qualite air', 'EC sol'].map((header) => <th key={header} style={{ padding: '10px 16px', textAlign: 'left', color: '#4B6B3E', fontFamily: "'DM Mono', monospace", fontSize: 11, letterSpacing: 1 }}>{header}</th>)}</tr>
            </thead>
            <tbody>
              {[...(history || [])].reverse().slice(0, 15).map((row, index) => (
                <tr key={index} style={{ borderTop: '1px solid #1E293B11', background: index % 2 === 0 ? 'transparent' : '#0A162844' }}>
                  <td style={{ padding: '9px 16px', fontFamily: "'DM Mono', monospace", fontSize: 12, color: '#4B6B3E' }}>{row.time}</td>
                  <td style={{ padding: '9px 16px', color: row.temperature != null ? statusColor(row.temperature, 10, 38) : '#94A3B8' }}>{row.temperature != null ? row.temperature.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#38BDF8' }}>{row.humiditeAir != null ? row.humiditeAir.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: row.humiditeSol != null ? statusColor(row.humiditeSol, 30, 80) : '#94A3B8' }}>{row.humiditeSol != null ? row.humiditeSol.toFixed(1) : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#FBBF24' }}>{row.luminosite != null ? `${(row.luminosite / 1000).toFixed(1)}k` : '--'}</td>
                  <td style={{ padding: '9px 16px', color: row.qualiteAir != null ? airLabel(row.qualiteAir).color : '#94A3B8' }}>{row.qualiteAir != null ? row.qualiteAir : '--'}</td>
                  <td style={{ padding: '9px 16px', color: '#A3E635' }}>{row.soilEC != null ? row.soilEC.toFixed(2) : '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}


