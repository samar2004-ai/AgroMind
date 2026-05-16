/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\Dashboard\components.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { COLORS } from './constants'

// Card wrapper component
export const Card = ({ style = {}, children }) => (
  <div style={{
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 14,
    backdropFilter: "blur(14px)",
    WebkitBackdropFilter: "blur(14px)",
    overflow: "hidden",
    ...style,
  }}>
    {children}
  </div>
)

// Label section component
export const Label = ({ children, style = {} }) => (
  <div style={{
    fontSize: 12, fontWeight: 800, letterSpacing: "0.1em",
    textTransform: "uppercase", color: COLORS.textSub, marginBottom: 12,
    ...style,
  }}>
    {children}
  </div>
)

// Pill badge component
export const Pill = ({ color = "green", children, style = {} }) => {
  const s = {
    green:  { bg: COLORS.greenDim,  bd: COLORS.greenBorder,  tx: COLORS.green  },
    warn:   { bg: COLORS.warnDim,   bd: COLORS.warnBorder,   tx: COLORS.warn   },
    danger: { bg: COLORS.dangerDim, bd: COLORS.dangerBorder, tx: COLORS.danger },
    info:   { bg: "rgba(96,165,250,0.10)", bd: "rgba(96,165,250,0.25)", tx: COLORS.info },
    muted:  { bg: "rgba(255,255,255,0.05)", bd: "rgba(255,255,255,0.10)", tx: COLORS.textSub },
  }[color] ?? {}
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      fontSize: 11, fontWeight: 700, padding: "3px 10px",
      borderRadius: 99, background: s.bg, border: `1px solid ${s.bd}`, color: s.tx,
      ...style,
    }}>
      {children}
    </span>
  )
}

// Score ring - circular health/score indicator
export const ScoreRing = ({ value, size = 48, stroke = 5 }) => {
  const hasValue = Number.isFinite(Number(value))
  const safeValue = hasValue ? Number(value) : 0
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - Math.min(safeValue, 100) / 100)
  const col = !hasValue ? "rgba(156,163,175,0.95)" : safeValue >= 80 ? COLORS.green : safeValue >= 60 ? COLORS.warn : COLORS.danger
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none"
          stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none"
          stroke={col} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div style={{
        position: "absolute", inset: 0,
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
      }}>
        <span style={{ fontSize: size * 0.27, fontWeight: 900, color: col, lineHeight: 1 }}>{hasValue ? Math.round(safeValue) : "--"}</span>
        <span style={{ fontSize: 8, color: COLORS.textMuted }}>{hasValue ? "/100" : ""}</span>
      </div>
    </div>
  )
}

// Mini progress bar
export const Bar = ({ value, color = COLORS.green }) => (
  <div style={{ height: 3, borderRadius: 2, background: "rgba(255,255,255,0.07)", overflow: "hidden", marginTop: 4 }}>
    <div style={{ height: "100%", width: `${Math.min(100, value)}%`, background: color, borderRadius: 2 }} />
  </div>
)

// Gold decorative logo
export const GoldLogo = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
    <path d="M50 85 C50 85 12 68 10 35 C10 35 28 28 42 42 C48 48 50 58 50 85Z" fill={COLORS.gold} opacity="0.95" />
    <path d="M50 85 C44 65 28 50 18 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.5" />
    <path d="M50 85 C50 85 88 68 90 35 C90 35 72 28 58 42 C52 48 50 58 50 85Z" fill={COLORS.gold} opacity="0.75" />
    <path d="M50 85 C56 65 72 50 82 38" stroke="#0a1f0f" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
    <path d="M50 85 L50 92" stroke={COLORS.gold} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M50 40 C50 40 38 28 42 15 C42 15 55 18 56 32 C57 38 50 40 50 40Z" fill={COLORS.gold} opacity="0.9" />
    <path d="M36 92 Q50 88 64 92" stroke={COLORS.gold} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
  </svg>
)


