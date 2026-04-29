// ══════════════════════════════════════════════════
//  LIGNE D'ALERTE
// ══════════════════════════════════════════════════
const COLORS = { danger: "#ef4444", warning: "#f59e0b", info: "#38bdf8", success: "#4ade80" };
const ICONS  = { danger: "🚨", warning: "⚠️", info: "ℹ️", success: "✅" };

export default function AlertRow({ type, msg, time }) {
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 8,
      padding: "7px 10px", borderRadius: 9,
      background: `${COLORS[type]}0e`,
      border: `1px solid ${COLORS[type]}25`,
      animation: "fadeIn .3s ease",
    }}>
      <span style={{ fontSize: 12, marginTop: 1 }}>{ICONS[type]}</span>
      <span style={{ color: "#cbd5e1", fontSize: 11, flex: 1, lineHeight: 1.4 }}>{msg}</span>
      <span style={{ color: "#4b6b3e", fontSize: 10, whiteSpace: "nowrap", marginTop: 1 }}>{time}</span>
    </div>
  );
}
