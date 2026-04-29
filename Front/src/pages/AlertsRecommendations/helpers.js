const DEFAULT_PARAMS = [
  { label: 'Source', val: 'Capteurs temps reel', alert: false },
  { label: 'Etat', val: 'A verifier', alert: false },
];

function detectPriority(type, text) {
  if (type === 'danger') return 'critique';
  if (type === 'warning') return 'attention';
  if (text.includes('degradee') || text.includes('critique')) return 'attention';
  return 'info';
}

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
    description: 'Une alerte a été détectée. Vérifiez la zone et confirmez la mesure.',
    action: 'Verifier zone',
    params: DEFAULT_PARAMS,
  };
}

export function buildRecommendationFromAlert(alert) {
  // Backend alert format (from /api/alerts/recent)
  if (alert?.action && alert?.criticality) {
    const crit = String(alert.criticality || '').toLowerCase();
    const priority = crit === 'high' ? 'critique' : crit === 'medium' ? 'attention' : 'info';
    const zone = alert.zone || (alert.zone_id ? `Zone ${alert.zone_id}` : 'Zone inconnue');
    const timestamp = alert.created_at
      ? new Date(alert.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : 'Recent';

    return {
      id: `rec-${alert.id}`,
      priority,
      zone,
      title: alert.action,
      description: `${alert.parameter || 'parametre'} - ${alert.issue || 'alerte'}`,
      alertText: alert.issue || 'Alerte detectee',
      recommendationText: alert.action || 'Verifier la zone',
      action: alert.action,
      deadline: priority === 'critique' ? 'Maintenant' : priority === 'attention' ? 'Aujourd hui' : 'Cette semaine',
      confidence: priority === 'critique' ? 94 : priority === 'attention' ? 86 : 78,
      model: 'AI Rules Engine',
      timestamp,
      params: [
        { label: 'Capteur', val: alert.parameter || 'n/a', alert: true },
        { label: 'Etat', val: alert.issue || 'n/a', alert: true },
      ],
    };
  }

  const text = (alert.message || alert.msg || '').toLowerCase();
  if (!text) return null;

  const zone = alert.zone || (alert.zoneId ? `Zone ${alert.zoneId}` : 'Zone inconnue');
  const priority = detectPriority(alert.type, text);
  const detail = detectAction(text);

  return {
    id: `rec-${alert.id}`,
    priority,
    zone,
    title: detail.title,
    description: detail.description,
    action: detail.action,
    deadline: priority === 'critique' ? 'Maintenant' : priority === 'attention' ? 'Aujourd hui' : 'Cette semaine',
    confidence: priority === 'critique' ? 92 : priority === 'attention' ? 84 : 75,
    model: 'Rule Engine',
    timestamp: alert.time || 'Recent',
    params: detail.params,
  };
}

