/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\components.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

//  SettingsFarmSetup Sub-Components 
import { T } from '../../utils/helpers';

/** Leaf logo SVG for decorative use */
export const LeafLogo = ({ size = 40, color = '#C9A84C', opacity = 1, style = {} }) => (
  <svg width={size} height={size} viewBox="0 0 100 100"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    style={{ display: 'block', opacity, ...style }}>
    <path d="M50 85 C50 85 12 68 10 35 C10 35 28 28 42 42 C48 48 50 58 50 85Z" fill={color} opacity="0.95" />
    <path d="M50 85 C44 65 28 50 18 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
    <path d="M50 85 C50 85 88 68 90 35 C90 35 72 28 58 42 C52 48 50 58 50 85Z" fill={color} opacity="0.7" />
    <path d="M50 85 C56 65 72 50 82 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.35" />
    <path d="M50 85 L50 92" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M50 40 C50 40 38 28 42 15 C42 15 55 18 56 32 C57 38 50 40 50 40Z" fill={color} opacity="0.88" />
    <path d="M36 92 Q50 88 64 92" stroke={color} strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
  </svg>
);

/** Generic labelled text / number input */
export const InputField = ({ label, value, onChange, type = 'text', placeholder, unit, name, autoComplete }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <label style={{ fontSize: 12, color: T.textSub, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</label>
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <input
        name={name}
        autoComplete={autoComplete}
        value={value}
        onChange={e => onChange(e.target.value)}
        type={type}
        placeholder={placeholder}
        style={{
          width: '100%', padding: '12px 14px', background: 'rgba(0,0,0,0.4)',
          border: `1px solid rgba(201,168,76,0.15)`, borderRadius: 8,
          color: '#fff', fontSize: 15, outline: 'none', transition: 'all 0.2s',
          fontFamily: 'inherit', fontWeight: 600, paddingRight: unit ? 40 : 14,
        }}
        onFocus={e => { e.target.style.border = `1px solid #C9A84C`; e.target.style.background = 'rgba(0,0,0,0.6)'; e.target.style.boxShadow = `0 0 0 3px rgba(201,168,76,0.1)`; }}
        onBlur={e  => { e.target.style.border = `1px solid rgba(201,168,76,0.15)`; e.target.style.background = 'rgba(0,0,0,0.4)'; e.target.style.boxShadow = 'none'; }}
      />
      {unit && <span style={{ position: 'absolute', right: 14, color: T.textMuted, fontSize: 14, fontWeight: 700, pointerEvents: 'none' }}>{unit}</span>}
    </div>
  </div>
);

/** Inline threshold number input */
export const ThresholdInput = ({ t, onUpdate }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 12, background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: `1px solid rgba(255,255,255,0.04)` }}>
    <label style={{ fontSize: 12, color: t.color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t.label}</label>
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <input
        value={t.value}
        onChange={e => onUpdate(t.key, e.target.value)}
        type="number"
        style={{
          width: '100%', padding: '10px 12px', background: '#030805',
          border: `1px solid rgba(255,255,255,0.1)`, borderRadius: 6,
          color: '#fff', fontSize: 18, outline: 'none', transition: 'all 0.2s',
          fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, textAlign: 'right',
        }}
        onFocus={e => { e.target.style.border = `1px solid ${t.color}`; }}
        onBlur={e  => { e.target.style.border = `1px solid rgba(255,255,255,0.1)`; }}
      />
      <span style={{ color: T.textMuted, fontSize: 16, fontWeight: 700, marginLeft: 10, width: 30 }}>{t.unit}</span>
    </div>
  </div>
);

/** Animated toggle switch  */
export const ToggleSwitch = ({ label, desc, value, onChange, color = '#C9A84C' }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 16, background: 'rgba(0,0,0,0.2)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.03)' }}>
    <div>
      <div style={{ fontSize: 15, color: '#ecfdf5', fontWeight: 600 }}>{label}</div>
      {desc && <div style={{ fontSize: 12, color: T.textMuted, marginTop: 4 }}>{desc}</div>}
    </div>
    <button onClick={() => onChange(!value)} style={{
      width: 52, height: 28, borderRadius: 14, border: 'none', cursor: 'pointer',
      background: value ? color : 'rgba(255,255,255,0.1)', position: 'relative', transition: 'background .3s', flexShrink: 0,
    }}>
      <div style={{
        width: 22, height: 22, borderRadius: '50%', background: '#fff',
        position: 'absolute', top: 3, left: value ? 27 : 3, transition: 'all .3s cubic-bezier(0.4, 0.0, 0.2, 1)',
        boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
      }} />
    </button>
  </div>
);



