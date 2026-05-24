/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\RecCard.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { T } from '../../utils/helpers';
import { cleanBrokenText } from '../../utils/textClean';
import { PRIORITY_STYLE } from './constants';

// JURY-FUNC: Orchestre la logique metier pour: rec card.
export default function RecCard({ rec }) {
  const style = PRIORITY_STYLE[rec.priority];
  const priorityIcon = rec.priority === 'critique' ? '!' : rec.priority === 'attention' ? '~' : rec.priority === 'ok' ? '+' : 'i';
  const zone = cleanBrokenText(rec.zone);
  const alertText = cleanBrokenText(rec.alertText);
  const recommendationText = cleanBrokenText(rec.recommendationText);
  const title = cleanBrokenText(rec.title);
  const action = cleanBrokenText(rec.action || recommendationText || title);
  // JURY-FUNC: Orchestre la logique metier pour: split timing action.
  const splitTimingAction = (text) => {
    const t = String(text || '');
    const hasMorningEvening = /matin|journee|soir/i.test(t);
    const hasHeat = /chaleur|pleine chaleur/i.test(t);
    if (hasMorningEvening && hasHeat) {
      return {
        now: "Reduire ou arreter l'arrosage en pleine chaleur.",
        next: "Faire l'arrosage tot le matin ou en fin de journee.",
      };
    }
    return { now: t, next: null };
  };
  const timed = splitTimingAction(action);
  const valueText = cleanBrokenText(rec.valueText || '');
  const thresholdText = cleanBrokenText(rec.thresholdText || '');
  const urgency = cleanBrokenText(rec.deadline || '');
  const confidenceText = typeof rec.confidence === 'number' ? `${rec.confidence}%` : null;

  return (
    <div style={{ background: style.bg, border: `1px solid ${style.border}`, borderRadius: 14, padding: '16px 18px', transition: 'all .2s', flex: 1, minWidth: 280 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <span style={{ padding: '3px 10px', borderRadius: 20, background: style.badge, color: style.badgeText, fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>
          {priorityIcon} {style.label}
        </span>
        <span style={{ fontSize: 12, color: T.muted }}>{zone}</span>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: T.muted }}>{rec.timestamp}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div style={{ border: `1px solid ${style.border}`, background: 'rgba(248,113,113,0.08)', borderRadius: 10, padding: '12px 12px' }}>
          <div style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', fontWeight: 700, marginBottom: 6 }}>Alerte</div>
          <div style={{ fontSize: 14, color: T.text, fontWeight: 800 }}>{alertText || title || 'Alerte detectee'}</div>
        </div>
        <div style={{ border: '1px solid rgba(74,222,128,0.25)', background: 'rgba(74,222,128,0.08)', borderRadius: 10, padding: '12px 12px' }}>
          <div style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', fontWeight: 700, marginBottom: 6 }}>Recommandation</div>
          <div style={{ fontSize: 14, color: style.badgeText, fontWeight: 800 }}>{timed.now || recommendationText || action || 'Verifier la zone'}</div>
          {timed.next ? (
            <div style={{ fontSize: 12, color: T.textSub, fontWeight: 600, marginTop: 6 }}>
              Prochaine action: {timed.next}
            </div>
          ) : null}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        {(valueText || thresholdText) ? (
          <div style={{ fontSize: 12, color: T.textSub }}>
            Valeur: <span style={{ fontWeight: 800, color: T.text }}>{valueText || '--'}</span>
            {thresholdText ? <> | Seuil: <span style={{ fontWeight: 800, color: T.text }}>{thresholdText}</span></> : null}
          </div>
        ) : null}
        {urgency ? (
          <div style={{ fontSize: 12, color: T.textSub }}>
            Urgence: <span style={{ fontWeight: 800, color: style.badgeText }}>{urgency}</span>
          </div>
        ) : null}
        {confidenceText ? (
          <div style={{ fontSize: 12, color: T.textSub }}>
            Confiance IA: <span style={{ fontWeight: 800, color: T.text }}>{confidenceText}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}


