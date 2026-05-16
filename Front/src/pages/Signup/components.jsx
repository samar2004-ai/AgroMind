/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Signup\components.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

// Reusable components for Signup page

// LeafLogo SVG component used for decorative background logos
export const LeafLogo = ({ size = 24, color = '#C9A84C', opacity = 1, style }) => (
  <svg
    width={size} height={size} viewBox="0 0 100 100"
    fill="none" xmlns="http://www.w3.org/2000/svg"
    style={{ display: 'block', opacity, ...style }}
  >
    <path d="M50 85 C50 85 12 68 10 35 C10 35 28 28 42 42 C48 48 50 58 50 85Z"
      fill={color} opacity="0.95" />
    <path d="M50 85 C44 65 28 50 18 38"
      stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
    <path d="M50 85 C50 85 88 68 90 35 C90 35 72 28 58 42 C52 48 50 58 50 85Z"
      fill={color} opacity="0.7" />
    <path d="M50 85 C56 65 72 50 82 38"
      stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.35" />
    <path d="M50 85 L50 92"
      stroke={color} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M50 40 C50 40 38 28 42 15 C42 15 55 18 56 32 C57 38 50 40 50 40Z"
      fill={color} opacity="0.88" />
    <path d="M36 92 Q50 88 64 92"
      stroke={color} strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
  </svg>
)


