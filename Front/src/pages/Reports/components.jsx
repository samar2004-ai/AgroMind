/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Reports\components.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { T } from '../../utils/helpers';

export const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;

  return (
    <div style={{ background: '#162013', border: '1px solid #243B1E', borderRadius: 10, padding: '10px 14px' }}>
      <div style={{ fontSize: 12, color: '#4B6B3E', marginBottom: 6 }}>{label}</div>
      {payload.map((item, i) => (
        <div key={item?.name ?? i} style={{ fontSize: 13, color: item.color, fontWeight: 600 }}>
          {item.name}: {item.value}
          {item.name === 'Sante' ? '/100' : item.name === 'Temp.' ? 'C' : item.name === 'Irrigation' ? ' L' : ''}
        </div>
      ))}
    </div>
  );
};

export const KpiCard = ({ icon, label, val, delta, good }) => (
  <div style={{ padding: '18px 20px', borderRadius: 14, background: T.card, border: `1px solid ${T.border}` }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <span style={{ fontSize: 20 }}>{icon}</span>
      <span style={{ fontSize: 12, color: T.muted }}>{label}</span>
    </div>
    <div style={{ fontSize: 26, fontWeight: 800, color: T.text, marginBottom: 6 }}>{val}</div>
    {delta ? <div style={{ fontSize: 12, fontWeight: 600, color: good ? '#4ADE80' : '#F87171' }}>{delta} vs mois precedent</div> : null}
  </div>
);

export const RecommendationRow = ({ icon, text }) => (
  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 14px', borderRadius: 10, background: T.card, border: `1px solid ${T.border}` }}>
    <span style={{ fontSize: 16, flexShrink: 0 }}>{icon}</span>
    <span style={{ fontSize: 13, color: T.textSub, lineHeight: 1.6 }}>{text}</span>
  </div>
);

export const ChartCard = ({ title, children }) => (
  <div style={{ padding: 20, borderRadius: 14, background: T.card, border: `1px solid ${T.border}` }}>
    <div style={{ fontSize: 14, fontWeight: 700, color: T.text, marginBottom: 16 }}>{title}</div>
    {children}
  </div>
);


