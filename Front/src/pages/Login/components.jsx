/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Login\components.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

//  Login Shared Components 

/** Leaf SVG logo  gold, used for background decoration and branding */
export const LeafLogo = ({ size = 40, color = '#C9A84C', opacity = 1, style = {} }) => (
  <svg
    width={size} height={size} viewBox="0 0 100 100"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    style={{ display: 'block', opacity, ...style }}
  >
    <path d="M50 85 C50 85 12 68 10 35 C10 35 28 28 42 42 C48 48 50 58 50 85Z"  fill={color} opacity="0.95" />
    <path d="M50 85 C44 65 28 50 18 38"  stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
    <path d="M50 85 C50 85 88 68 90 35 C90 35 72 28 58 42 C52 48 50 58 50 85Z"  fill={color} opacity="0.7"  />
    <path d="M50 85 C56 65 72 50 82 38"  stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.35" />
    <path d="M50 85 L50 92"              stroke={color}   strokeWidth="3.5"  strokeLinecap="round" />
    <path d="M50 40 C50 40 38 28 42 15 C42 15 55 18 56 32 C57 38 50 40 50 40Z" fill={color} opacity="0.88" />
    <path d="M36 92 Q50 88 64 92"        stroke={color}   strokeWidth="2.5"  strokeLinecap="round" opacity="0.45" />
  </svg>
);

/** Eye-open SVG icon for password toggle */
export const EyeOpen = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Eye-off SVG icon for password toggle */
export const EyeOff = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

/** Inline CSS shared between Login and Signup pages */
export const LOGIN_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700;800;900&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }

  @keyframes float      { 0%,100%{transform:translateY(0px) rotate(0deg)} 33%{transform:translateY(-18px) rotate(1.5deg)} 66%{transform:translateY(-8px) rotate(-1deg)} }
  @keyframes pulse-ring { 0%{transform:scale(0.85);opacity:0.6} 100%{transform:scale(1.4);opacity:0} }
  @keyframes slideUp    { from{opacity:0;transform:translateY(28px)} to{opacity:1;transform:translateY(0)} }
  @keyframes fadeIn     { from{opacity:0} to{opacity:1} }
  @keyframes shimmer    { 0%{background-position:-200% center} 100%{background-position:200% center} }
  @keyframes scan       { 0%{top:-2px} 100%{top:100%} }
  @keyframes spin       { to{transform:rotate(360deg)} }
  @keyframes bgFloat    { 0%,100%{transform:translateY(0px) scale(1)} 50%{transform:translateY(-20px) scale(1.02)} }

  .lp-left-content { animation: slideUp 0.9s cubic-bezier(.16,1,.3,1) .2s both; }
  .lp-left  { animation: fadeIn 1.2s ease; }
  .lp-form  { animation: slideUp 0.9s cubic-bezier(.16,1,.3,1) .5s both; }

  .bg-logo { animation: bgFloat 12s ease-in-out infinite; }
  .bg-logo:nth-child(2) { animation-delay:-3s; }
  .bg-logo:nth-child(3) { animation-delay:-6s; }
  .bg-logo:nth-child(4) { animation-delay:-9s; }
  .bg-logo:nth-child(5) { animation-delay:-4.5s; }

  .lp-input {
    width:100%; padding:0 18px 0 50px; height:56px;
    background:rgba(255,255,255,0.04);
    border:1px solid rgba(52,211,153,0.18);
    border-radius:14px; color:#e2ede7; font-size:15px;
    font-family:inherit; transition:border-color .2s,box-shadow .2s,background .2s; outline:none;
  }
  .lp-input::placeholder { color:#4a6358; }
  .lp-input:focus { border-color:rgba(201,168,76,0.55); box-shadow:0 0 0 4px rgba(201,168,76,0.09); background:rgba(255,255,255,0.06); }

  .lp-btn {
    width:100%; height:58px; border:none; border-radius:14px; cursor:pointer;
    font-family:'Inter',sans-serif; font-size:16px; font-weight:800;
    letter-spacing:.02em; position:relative; overflow:hidden;
    background:linear-gradient(135deg,#C9A84C 0%,#a8832a 50%,#8a6a1e 100%);
    color:#0a1f0f; transition:transform .15s,box-shadow .2s;
    box-shadow:0 4px 24px rgba(201,168,76,0.3);
  }
  .lp-btn::before {
    content:''; position:absolute; inset:0;
    background:linear-gradient(90deg,transparent,rgba(255,255,255,0.2),transparent);
    background-size:200% auto; animation:shimmer 2.2s linear infinite; border-radius:inherit;
  }
  .lp-btn:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 36px rgba(201,168,76,0.45); }
  .lp-btn:active:not(:disabled) { transform:translateY(0); }
  .lp-btn:disabled { opacity:.6; cursor:not-allowed; }

  .lp-toggle-pass {
    position:absolute; right:14px; top:50%; transform:translateY(-50%);
    background:none; border:none; cursor:pointer; color:#4a6358;
    padding:4px; transition:color .2s; display:flex; align-items:center;
  }
  .lp-toggle-pass:hover { color:#C9A84C; }

  .orb { position:absolute; border-radius:50%; filter:blur(90px); pointer-events:none; }
  .scan-line {
    position:absolute; left:0; right:0; height:1px;
    background:linear-gradient(90deg,transparent,rgba(201,168,76,0.25),transparent);
    animation:scan 5s linear infinite; opacity:.3;
  }
  .feature-row { display:flex; align-items:center; gap:14px; animation:slideUp .6s cubic-bezier(.22,.68,0,1.2) both; }
  .logo-box {
    position:relative; width:48px; height:48px; border-radius:14px;
    background:linear-gradient(135deg,rgba(201,168,76,0.18),rgba(201,168,76,0.08));
    border:1px solid rgba(201,168,76,0.35);
    display:flex; align-items:center; justify-content:center;
    box-shadow:0 8px 24px rgba(201,168,76,0.2); flex-shrink:0;
  }
  .logo-box-sm {
    width:38px; height:38px; border-radius:11px;
    background:linear-gradient(135deg,rgba(201,168,76,0.18),rgba(201,168,76,0.08));
    border:1px solid rgba(201,168,76,0.3);
    display:flex; align-items:center; justify-content:center;
  }
  @media (max-width:900px) {
    .lp-left { display:none; }
    .lp-right { width:100%!important; max-width:100%; padding:40px 28px; }
  }
`;



