/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\AlertsRecommendations\helpers.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { cleanBrokenText } from '../../utils/textClean';

const DEFAULT_PARAMS = [
  { label: 'Source', val: 'Capteurs temps reel', alert: false },
  { label: 'Etat', val: 'A verifier', alert: false },
];

const ISSUE_LABELS_FR = {
  'too high': 'Trop eleve',
  'too low': 'Trop bas',
  'poor quality': 'Qualite degradee',
  high: 'Trop eleve',
  low: 'Trop bas',
};

// JURY-FUNC: Transforme/formate les donnees pour: issue label.
function issueLabelFr(value) {
  const raw = cleanBrokenText(value || '').trim();
  const key = raw.toLowerCase();
  return ISSUE_LABELS_FR[key] || raw || 'A verifier';
}

// JURY-FUNC: Transforme/formate les donnees pour: parameter label.
function parameterLabelFr(value) {
  const parameter = cleanBrokenText(value || 'Parametre');
  const p = String(parameter || '').toLowerCase();
  if (p.includes('temperature') && (p.includes('soil') || p.includes('sol'))) return 'Temperature du sol';
  if (p.includes('temperature')) return 'Temperature';
  if ((p.includes('humidity') || p.includes('humidite')) && (p.includes('soil') || p.includes('sol'))) return 'Humidite du sol';
  if (p.includes('humidity') || p.includes('humidite')) return 'Humidite de l air';
  if (p.includes('soil ec') || p.includes('soilec') || p.includes('ec')) return 'Salinite (EC)';
  if (p.includes('light')) return 'Lumiere';
  if (p.includes('ppm') || p.includes('airquality')) return 'Qualite de l air';
  return parameter || 'Parametre';
}

// JURY-FUNC: Orchestre la logique metier pour: detect priority.
function detectPriority(type, text) {
  if (type === 'danger') return 'critique';
  if (type === 'warning') return 'attention';
  if (text.includes('degradee') || text.includes('critique')) return 'attention';
  return 'info';
}

// JURY-FUNC: Orchestre la logique metier pour: detect action.
function detectAction(text) {
  if (text.includes('sol trop sec') || text.includes('humidite')) {
    return {
      title: 'Irrigation recommandee',
      description: 'Le sol semble sec. Lancez une irrigation courte puis verifiez la mesure suivante.',
      action: 'Demarrer irrigation 12 min',
      params: [
        { label: 'Capteur', val: 'Humidite sol', alert: true },
        { label: 'Objectif', val: 'Retour zone normale', alert: false },
      ],
    };
  }

  if (text.includes('temp')) {
    return {
      title: 'Refroidissement de la zone',
      description: 'Temperature elevee detectee. Activez ventilation/ombrage pour limiter le stress.',
      action: 'Activer ventilation',
      params: [
        { label: 'Capteur', val: 'Temperature', alert: true },
        { label: 'Objectif', val: 'Stabiliser < seuil critique', alert: false },
      ],
    };
  }

  if (text.includes('air') || text.includes('ppm')) {
    return {
      title: 'Qualite air a corriger',
      description: 'Augmentez le renouvellement d air pour ramener les gaz dans la plage normale.',
      action: 'Renouveler air',
      params: [
        { label: 'Capteur', val: 'Air / PPM', alert: true },
        { label: 'Objectif', val: 'Ameliorer qualite air', alert: false },
      ],
    };
  }

  return {
    title: 'Verification recommandee',
    description: 'Une alerte a ete detectee. Verifiez la zone et confirmez la mesure.',
    action: 'Verifier zone',
    params: DEFAULT_PARAMS,
  };
}

// JURY-FUNC: Transforme/formate les donnees pour: build recommendation from alert.
export function buildRecommendationFromAlert(alert) {
  // Backend alert format (from /api/alerts/recent)
  if (alert?.action && alert?.criticality) {
    const crit = String(alert.criticality || '').toLowerCase();
    const priority = crit === 'high' ? 'critique' : crit === 'medium' ? 'attention' : 'info';
    const zone = cleanBrokenText(alert.zone || (alert.zone_id ? `Zone ${alert.zone_id}` : 'Zone inconnue'));
    const timestamp = alert.created_at
      ? new Date(alert.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : 'Recent';
    const action = cleanBrokenText(alert.action || 'Verifier la zone');
    const parameter = parameterLabelFr(alert.parameter || 'parametre');
    const issue = issueLabelFr(alert.issue || 'alerte');

    // JURY-FUNC: Orchestre la logique metier pour: alert sentence.
    const alertSentence = (() => {
      const i = String(issue || '').toLowerCase();
      if (i.includes('trop eleve')) return `${parameter} au-dessus du seuil recommande.`;
      if (i.includes('trop bas')) return `${parameter} en dessous du seuil recommande.`;
      if (i.includes('qualite degradee')) return `${parameter} hors plage acceptable.`;
      return `${parameter}: ${issue || 'valeur a verifier'}.`;
    })();

    return {
      id: `rec-${alert.id}`,
      priority,
      zone,
      title: action,
      description: `${parameter} - ${issue}`,
      alertText: alertSentence,
      recommendationText: action,
      action,
      deadline: alert.urgency || (priority === 'critique' ? 'A faire maintenant' : priority === 'attention' ? "A faire aujourd'hui" : 'Surveiller'),
      confidence: typeof alert.aiConfidence === 'number' ? Math.round(alert.aiConfidence * 100) : null,
      valueText: alert.liveValue != null ? String(alert.liveValue) : null,
      thresholdText: alert.liveThreshold || null,
      model: 'Moteur de regles IA',
      timestamp,
      params: [
        { label: 'Capteur', val: parameter || 'n/a', alert: true },
        { label: 'Etat', val: issue || 'n/a', alert: true },
      ],
    };
  }

  const text = cleanBrokenText(alert.message || alert.msg || '').toLowerCase();
  if (!text) return null;

  const zone = cleanBrokenText(alert.zone || (alert.zoneId ? `Zone ${alert.zoneId}` : 'Zone inconnue'));
  const priority = detectPriority(alert.type, text);
  const detail = detectAction(text);

  return {
    id: `rec-${alert.id}`,
    priority,
    zone,
    title: detail.title,
    description: detail.description,
    action: detail.action,
    deadline: priority === 'critique' ? 'A faire maintenant' : priority === 'attention' ? "A faire aujourd'hui" : 'Surveiller',
    confidence: null,
    model: 'Rule Engine',
    timestamp: alert.time || 'Recent',
    params: detail.params,
  };
}


