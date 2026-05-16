/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\FarmerMode\index.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { healthColor, healthLabel, sColor, airLabel } from '../../utils/sensorHelpers';
import { sensorCards } from './constants';

const STATUS_ICON = {
  normal: '',
  warning: '',
  danger: '',
};

const STATUS_LABEL = {
  normal: 'Normal',
  warning: 'Attention',
  danger: 'Critique',
};

// JURY-FUNC: Orchestre la logique metier pour: farmer mode.
export default function FarmerMode({ zones, current, health, onExit }) {
  const accent = healthColor(health);
  const cards = sensorCards(current).map((card) => ({
    ...card,
    color:
      card.field === 'light_lux'
        ? '#FBBF24'
        : card.field === 'air_quality_ppm'
          ? airLabel(current.air_quality_ppm ?? 0).color
          : sColor(current[card.field] ?? 0, card.lo, card.hi),
  }));

  return (
    <div style={{ minHeight: '100vh', background: '#0E1A0B', padding: 20, display: 'flex', flexDirection: 'column', gap: 16, fontFamily: "'Segoe UI', sans-serif", color: '#ECFDF5' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 12, color: '#4B6B3E' }}>Mode terrain</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>Vue simplifiee</div>
        </div>
        <button onClick={onExit} style={{ background: '#243B1E', border: '1px solid #334155', color: '#86EFAC', borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
          Retour
        </button>
      </div>

      <div style={{ background: '#0E1A0B', borderRadius: 16, padding: 24, border: `2px solid ${accent}40`, textAlign: 'center', boxShadow: `0 0 40px ${accent}18` }}>
        <div style={{ fontSize: 72, fontWeight: 900, color: accent, lineHeight: 1 }}>{health}</div>
        <div style={{ fontSize: 18, color: '#86EFAC', marginTop: 4 }}>/100 - {healthLabel(health)}</div>
        <div style={{ height: 8, background: '#243B1E', borderRadius: 8, overflow: 'hidden', maxWidth: 300, margin: '16px auto 0' }}>
          <div style={{ height: '100%', width: `${health}%`, background: accent, borderRadius: 8, transition: 'width 1s ease' }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {zones.map((zone) => (
          <div key={zone.id} style={{ background: '#0E1A0B', borderRadius: 14, border: `2px solid ${zone.color}50`, padding: 16, textAlign: 'center', boxShadow: zone.status === 'danger' ? `0 0 20px ${zone.color}30` : 'none' }}>
            <div style={{ fontSize: 32, marginBottom: 6 }}>{zone.icon}</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 2 }}>{zone.label}</div>
            <div style={{ fontSize: 11, color: '#4B6B3E', marginBottom: 10 }}>{zone.desc}</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: zone.color }}>{STATUS_ICON[zone.status]}</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: zone.color, marginTop: 4 }}>{STATUS_LABEL[zone.status]}</div>
            <div style={{ fontSize: 12, color: '#4B6B3E', marginTop: 6 }}>{zone.capteurs?.temp_air?.toFixed(1) ?? '0.0'}C  {zone.capteurs?.hum_air?.toFixed(0) ?? '0'}%</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {cards.map((card) => (
          <div key={card.label} style={{ background: '#0E1A0B', borderRadius: 14, border: `2px solid ${card.color}40`, padding: '18px 20px', boxShadow: !card.ok ? `0 0 20px ${card.color}30` : 'none' }}>
            <div style={{ fontSize: 13, color: '#4B6B3E', marginBottom: 6 }}>{card.icon} {card.label}</div>
            <div style={{ fontSize: 36, fontWeight: 900, color: card.color, lineHeight: 1 }}>{card.val}</div>
            <div style={{ marginTop: 8, fontSize: 12, color: card.ok ? '#4ADE80' : '#EF4444', fontWeight: 600 }}>{card.ok ? 'Normal' : 'Attention requise'}</div>
          </div>
        ))}
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, color: '#4B6B3E' }}>Mise a jour en temps reel  AgroMind IoT</div>
    </div>
  );
}



