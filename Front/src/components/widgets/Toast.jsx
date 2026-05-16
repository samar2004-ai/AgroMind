/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\widgets\Toast.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

const BG = { danger: '#7f1d1d', warning: '#78350f', success: '#14532d', info: '#1e3a5f' };
const BORD = { danger: '#ef4444', warning: '#f59e0b', success: '#4ade80', info: '#38bdf8' };

// JURY-FUNC: Orchestre la logique metier pour: toast.
export default function Toast({ toasts }) {
  if (!toasts.length) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 70,
        right: 16,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        pointerEvents: 'none',
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{
            background: BG[t.type] || BG.info,
            border: `1px solid ${BORD[t.type]}50`,
            borderRadius: 10,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: '0 8px 24px #000b',
            animation: 'slideToast .3s ease',
            minWidth: 260,
            maxWidth: 340,
          }}
        >
          <span style={{ color: '#ecfdf5', fontSize: 12, flex: 1, lineHeight: 1.4 }}>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}


