/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\utils\helpers.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

export const T = {
  bg:         '#040b06',
  sidebar:    '#0a170f',
  card:       '#0a170f',
  inputBg:    '#060e08',
  border:     '#15321f',
  accent:     '#C9A84C',
  accentLight:'#E8D080',
  accentL:    '#E8D080',
  accentMuted:'rgba(201, 168, 76, 0.16)',
  text:       '#f3f4f6',
  textSub:    '#9ca3af',
  textMuted:  '#4b5563',
  muted:      '#4b5563',
  danger:     '#ef4444',
  warning:    '#fbbf24',
  info:       '#38bdf8',
  gradient:   'linear-gradient(135deg, #10b981, #059669)'
}

export const BENTO_STYLE = {
  background: 'rgba(10, 23, 15, 0.65)',
  backdropFilter: 'blur(20px)',
  WebkitBackdropFilter: 'blur(20px)',
  borderRadius: 24,
  border: `1px solid rgba(201, 168, 76, 0.3)`,
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
  padding: '26px',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  position: 'relative',
  transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease',
  willChange: 'transform', /* Optimize for rendering (prevents jitter) */
  backfaceVisibility: 'hidden',
  minHeight: 120,
};

export const BENTO_HOVER = {
  transform: 'translateY(-2px)',
  boxShadow: '0 15px 42px rgba(0, 0, 0, 0.55)',
};

export const statusColor = (val, lo, hi) =>
  val < lo ? "#f97316" : val > hi ? "#ef4444" : "#4ade80";

export const airLabel = (v) =>
  v < 300 ? { label: "Excellent", color: "#4ade80" } :
  v < 500 ? { label: "Bon",       color: "#a3e635" } :
  v < 700 ? { label: "Moyen",     color: "#facc15" } :
             { label: "Mauvais",  color: "#f87171" };

export const GLOBAL_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800;900&family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { font-size: 16px; min-height: 100%; }
  body {
    min-height: 100%;
    font-family: 'DM Sans', 'Segoe UI', sans-serif;
    font-size: 1rem;
    background: radial-gradient(circle at top left, #0d2012 0%, #030805 55%, #020505 100%);
    color: #e2ede7;
    overflow-y: scroll; /* Force scrollbar to prevent page width jumping (vibration) */
    line-height: 1.5;
  }
  a { color: #c9a84c; text-decoration: none; }
  a:hover { color: #e8d5a0; }
  h1,h2,h3,h4,h5,h6 {
    font-family: 'Inter', 'DM Sans', sans-serif;
    color: #e2ede7;
    letter-spacing: -0.02em;
  }
  p, span, button, input, label, select, textarea {
    font-family: 'DM Sans', 'Segoe UI', sans-serif;
  }
  button, input, select, textarea {
    font-size: 1rem;
  }
  ::-webkit-scrollbar { width: 7px; height: 7px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: #15321f; border-radius: 4px; }
  ::-webkit-scrollbar-thumb:hover { background: #10b981; }

  .page-transition {
    animation: contentFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  @keyframes contentFade {
    from { opacity: 0; transform: translateY(12px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes fadeIn  { from { opacity:0; transform:translateY(-6px) } to { opacity:1; transform:none } }
  @keyframes slideIn { from { opacity:0; transform:translateX(-8px) } to { opacity:1; transform:none } }
  @keyframes pulse   { 0%,100% { opacity:1 } 50% { opacity:.4 } }
  @keyframes spin    { from { transform:rotate(0deg) } to { transform:rotate(360deg) } }
`;

// Shared form styles used by Login / Signup pages
export const SHARED_FORM_STYLES = `
  .lp-input {
    width: 100%; padding: 0 18px; height: 54px;
    background: rgba(10, 20, 13, 0.5);
    border: 1px solid rgba(201,168,76,0.15);
    border-radius: 14px; color: #e2ede7; font-size: 15px;
    font-family: inherit; transition: border-color .2s, box-shadow .2s, background .2s; outline: none;
  }
  .lp-input::placeholder { color: #6B8978; }
  .lp-input:hover { border-color: rgba(201,168,76,0.3); background: rgba(10, 20, 13, 0.7); }
  .lp-input:focus { border-color: rgba(201,168,76,0.7); box-shadow: 0 0 0 4px rgba(201,168,76,0.12); background: rgba(10, 20, 13, 0.8); }

  .lp-select { width: 100%; padding: 0 18px; height: 52px; background: rgba(255,255,255,0.04); border: 1px solid rgba(52,211,153,0.18); border-radius: 14px; color: #e2ede7; font-size: 14.5px; font-family: inherit; cursor: pointer; }
  .lp-select option { background-color: #060E08; color: #e2ede7; }
  .lp-select:focus { border-color: rgba(201,168,76,0.55); box-shadow: 0 0 0 4px rgba(201,168,76,0.09); background: rgba(255,255,255,0.06); }

  .lp-textarea { width: 100%; padding: 14px 18px; min-height: 88px; resize: vertical; background: rgba(255,255,255,0.04); border: 1px solid rgba(52,211,153,0.18); border-radius: 14px; color: #e2ede7; font-size: 14px; font-family: inherit; line-height: 1.6; outline: none; transition: border-color .2s, box-shadow .2s; }
  .lp-textarea::placeholder { color: #4a6358; }
  .lp-textarea:focus { border-color: rgba(201,168,76,0.55); box-shadow: 0 0 0 4px rgba(201,168,76,0.09); background: rgba(255,255,255,0.06); }

  .lp-btn { width: 100%; height: 54px; border: none; border-radius: 14px; cursor: pointer; font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 800; letter-spacing: .02em; position: relative; overflow: hidden; background: linear-gradient(135deg, #C9A84C 0%, #E8D080 50%, #a8832a 100%); color: #0a1f0f; transition: transform .15s, box-shadow .2s; box-shadow: 0 4px 20px rgba(201,168,76,0.25); }
  .lp-btn::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent); background-size: 200% auto; border-radius: inherit; }
  .lp-btn:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 8px 30px rgba(201,168,76,0.4); }
  .lp-btn:active:not(:disabled) { transform: translateY(0); }
  .lp-btn:disabled { opacity: .5; cursor: not-allowed; }

  .lp-btn-secondary { width: 100%; height: 54px; border: 1px solid rgba(201,168,76,0.3); border-radius: 14px; cursor: pointer; font-family: 'Inter', sans-serif; font-size: 14.5px; font-weight: 600; background: rgba(201,168,76,0.06); color: #C9A84C; transition: background .2s, border-color .2s, transform .2s, box-shadow .2s; }
  .lp-btn-secondary:hover { background: rgba(201,168,76,0.15); border-color: rgba(201,168,76,0.6); transform: translateY(-1px); box-shadow: 0 4px 15px rgba(201,168,76,0.1); }

  .lp-toggle-pass { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: #4a6358; padding: 4px; transition: color .2s; display: flex; align-items: center; }
  .lp-toggle-pass:hover { color: #C9A84C; }

  .chip-group { display: flex; flex-wrap: wrap; gap: 9px; }

  /* Hide arrows on number inputs */
  input::-webkit-outer-spin-button,
  input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  input[type=number] {
    -moz-appearance: textfield;
  }
`;


