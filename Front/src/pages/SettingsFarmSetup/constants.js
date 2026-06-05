/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\pages\SettingsFarmSetup\constants.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { T } from '../../utils/helpers';

export const CULTURES = [
  { value: 'tomate', label: 'Tomate' },
  { value: 'pomme_de_terre', label: 'Pomme de terre' },
  { value: 'poivron', label: 'Poivron' },
  { value: 'olivier', label: 'Olivier' },
  { value: 'olive', label: 'Olive' },
  { value: 'laitue', label: 'Laitue' },
  { value: 'piment', label: 'Piment' },
  { value: 'vigne', label: 'Vigne' },
  { value: 'pommier', label: 'Pommier' },
];

export const DEFAULT_THRESHOLDS = [
  { key: 'temperature', label: 'Temp max', value: '40', unit: 'C', color: '#F97316' },
  { key: 'humidity', label: 'Humidite min', value: '30', unit: '%', color: '#38BDF8' },
  { key: 'soilHum', label: 'Hum sol min', value: '25', unit: '%', color: '#4ADE80' },
  { key: 'airQuality', label: 'QA max', value: '700', unit: 'ppm', color: '#A78BFA' },
  { key: 'luminosity', label: 'Lumiere min', value: '1000', unit: 'lux', color: '#FBBF24' },
  { key: 'soilEc', label: 'EC sol min', value: '1.0', unit: 'mS', color: '#E8D080' },
];

export const AI_THRESHOLDS = [
  { key: 'temperature', label: 'Temp max', value: '28', unit: 'C', color: '#F97316' },
  { key: 'humidity', label: 'Humidite min', value: '45', unit: '%', color: '#38BDF8' },
  { key: 'soilHum', label: 'Hum sol min', value: '35', unit: '%', color: '#4ADE80' },
  { key: 'airQuality', label: 'QA max', value: '500', unit: 'ppm', color: '#A78BFA' },
  { key: 'luminosity', label: 'Lumiere min', value: '1500', unit: 'lux', color: '#FBBF24' },
  { key: 'soilEc', label: 'EC sol min', value: '1.2', unit: 'mS', color: '#E8D080' },
];

export const CROP_OPTIONS = ['Tomates', 'Poivrons', 'Salades', 'Concombres', 'Fraises', 'Vignes', 'Pommiers'];

export const defaultZone = () => ({
  id: Date.now() + Math.random(),
  name: '',
  cultureType: 'tomate',
  surface: '',
  nodeIds: '',
});

export const SF_CSS = `
  @keyframes sfSlideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: none; } }
  @keyframes sfFadeIn { from { opacity: 0; } to { opacity: 1; } }
  .sf-card { padding: 22px; background: linear-gradient(180deg, rgba(9,22,15,0.9), rgba(5,12,9,0.95)); border: 1px solid rgba(201,168,76,0.16); border-radius: 18px; box-shadow: 0 10px 22px rgba(0,0,0,0.22); }
  .sf-label { display: block; font-size: 12px; color: ${T.textSub}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px; }
  .sf-field { display: flex; flex-direction: column; }
  .sf-input-wrap { position: relative; display: flex; align-items: center; }
  .sf-input { width: 100%; padding: 12px 14px; background: rgba(0,0,0,0.3); border: 1px solid rgba(201,168,76,0.15); border-radius: 10px; color: #fff; font-size: 15px; outline: none; transition: border-color 0.2s, background 0.2s, box-shadow 0.2s; font-weight: 600; }
  .sf-input:focus { border-color: #C9A84C; background: rgba(0,0,0,0.5); box-shadow: 0 0 0 3px rgba(201,168,76,0.1); }
  .sf-select { appearance: none; padding-right: 32px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath fill='%239ca3af' d='M1 1l5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; }
  .sf-zone-card { padding: 16px; background: rgba(20,40,25,0.44); border: 1px solid rgba(201,168,76,0.14); border-radius: 14px; transition: transform 0.25s ease, background 0.25s ease, border-color 0.25s ease; transform: translateZ(0); }
  .sf-zone-card:hover { border-color: rgba(201,168,76,0.32); background: rgba(22,44,28,0.52); }
  .sf-remove-btn { padding: 6px 12px; background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.2); border-radius: 8px; color: #F87171; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; }
  .sf-remove-btn:hover { background: rgba(248,113,113,0.2); border-color: rgba(248,113,113,0.4); }
  .sf-edit-btn { padding: 6px 12px; background: rgba(201,168,76,0.1); border: 1px solid rgba(201,168,76,0.2); border-radius: 8px; color: #C9A84C; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; }
  .sf-edit-btn:hover { background: rgba(201,168,76,0.2); border-color: rgba(201,168,76,0.4); }
  .sf-add-zone-btn { margin-top: 16px; width: 100%; padding: 14px; background: rgba(201,168,76,0.1); border: 1px dashed rgba(201,168,76,0.3); border-radius: 10px; color: #C9A84C; font-size: 14px; font-weight: 700; cursor: pointer; }
  .sf-submit-btn { width: 100%; height: 50px; display: flex; align-items: center; justify-content: center; background: #C9A84C; border: none; border-radius: 12px; color: #000; font-size: 15px; font-weight: 800; cursor: pointer; transition: none !important; transform: translateZ(0); }
  .sf-submit-btn:hover:not(:disabled) { background: #E8D080; }
  .sf-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
  @media (max-width: 900px) {
    .sf-card { padding: 16px; border-radius: 14px; }
    .sf-zone-card { padding: 12px; }
  }
`;


