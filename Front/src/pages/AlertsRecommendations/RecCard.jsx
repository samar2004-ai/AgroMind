import { T } from '../../utils/helpers';
import { cleanBrokenText } from '../../utils/textClean';
import { PRIORITY_STYLE } from './constants';

export default function RecCard({ rec }) {
  const style = PRIORITY_STYLE[rec.priority];
  const priorityIcon = rec.priority === 'critique' ? '!' : rec.priority === 'attention' ? '~' : rec.priority === 'ok' ? '+' : 'i';
  const zone = cleanBrokenText(rec.zone);
  const title = cleanBrokenText(rec.title);
  const description = cleanBrokenText(rec.description);
  const alertText = cleanBrokenText(rec.alertText);
  const recommendationText = cleanBrokenText(rec.recommendationText);
  const action = cleanBrokenText(rec.action);
  const deadline = cleanBrokenText(rec.deadline || 'Prochainement');

  return (
    <div style={{ background: style.bg, border: `1px solid ${style.border}`, borderRadius: 14, padding: '20px 22px', transition: 'all .2s', flex: 1, minWidth: 280 }}>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
          <span style={{ padding: '3px 10px', borderRadius: 20, background: style.badge, color: style.badgeText, fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>
            {priorityIcon} {style.label}
          </span>
          <span style={{ fontSize: 12, color: T.muted }}>{zone}</span>
          <span style={{ marginLeft: 'auto', fontSize: 11, color: T.muted }}>{rec.timestamp}</span>
        </div>

        <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 6 }}>{title}</div>
        <div style={{ fontSize: 13, color: T.textSub, lineHeight: 1.6 }}>{description}</div>
        {alertText ? (
          <div style={{ marginTop: 12, fontSize: 13, color: T.muted, padding: '8px 10px', borderRadius: 8, background: 'rgba(248,113,113,0.08)', border: `1px solid ${style.border}` }}>
            Alerte detectee: <span style={{ color: T.text, fontWeight: 800 }}>{alertText}</span>
          </div>
        ) : null}
        {recommendationText ? (
          <div style={{ marginTop: 8, fontSize: 13, color: T.muted, padding: '8px 10px', borderRadius: 8, background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.25)' }}>
            Action recommandee maintenant: <span style={{ color: style.badgeText, fontWeight: 800 }}>{recommendationText}</span>
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          {rec.params.map((param) => (
            <div key={param.label} style={{ padding: '6px 12px', borderRadius: 8, background: T.card, border: `1px solid ${param.alert ? style.border : T.border}` }}>
              <div style={{ fontSize: 10, color: T.muted, marginBottom: 2 }}>{param.label}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: param.alert ? style.badgeText : T.text }}>{cleanBrokenText(param.val)}</div>
            </div>
          ))}
        </div>

        {action ? (
          <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 10, background: style.badge, border: `1px solid ${style.border}`, color: style.badgeText, fontSize: 13, fontWeight: 800 }}>
            A faire ({deadline}): {action}
          </div>
        ) : null}
      </div>
    </div>
  );
}
