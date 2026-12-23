/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\components\map\FarmMap.jsx
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { MapContainer, Polygon, TileLayer, Tooltip as MapTooltip } from 'react-leaflet';
import { MAP_CONFIG } from '../../utils/constants';
import { DEMO_MAP_CENTER, isDemo } from '../../demo/demo';

// JURY-FUNC: Orchestre la logique metier pour: farm map.
export default function FarmMap({ zones, selectedId, onZoneClick }) {
  const drawableZones = (zones || []).filter(
    (zone) => Array.isArray(zone?.coords) && zone.coords.length >= 3
  );

  return (
    <div style={{ background: '#0E1A0B', border: '1px solid #0F2040', borderRadius: 14, overflow: 'hidden', position: 'relative' }}>
      <div style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #0F2040' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span></span>
          <span style={{ fontWeight: 600, fontSize: 13 }}>Zones de la ferme</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {[{ c: '#4ADE80', l: 'Normal' }, { c: '#F97316', l: 'Attention' }, { c: '#EF4444', l: 'Critique' }].map((item) => (
            <div key={item.l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: item.c, opacity: 0.9 }} />
              <span style={{ fontSize: 10, color: '#4B6B3E' }}>{item.l}</span>
            </div>
          ))}
          <span style={{ fontSize: 10, color: '#4B6B3E' }}>Cliquez sur une zone</span>
        </div>
      </div>

      <MapContainer center={isDemo() ? DEMO_MAP_CENTER : MAP_CONFIG.center} zoom={MAP_CONFIG.zoom} style={{ height: 280, width: '100%' }} zoomControl>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution=" OpenStreetMap" />
        {drawableZones.map((zone) => (
          <Polygon
            key={zone.id}
            positions={zone.coords}
            pathOptions={{ color: zone.color, fillColor: zone.color, fillOpacity: selectedId === zone.id ? 0.65 : 0.42, weight: selectedId === zone.id ? 3 : 2 }}
            eventHandlers={{ click: () => onZoneClick(zone.id === selectedId ? null : zone.id) }}
          >
            <MapTooltip permanent direction="top" offset={[0, -14]}>
              <span style={{ fontWeight: 700, fontSize: 12, color: '#fff', textShadow: '0 1px 4px #000C' }}>{zone.label}</span>
            </MapTooltip>
          </Polygon>
        ))}
      </MapContainer>

      {drawableZones.length === 0 ? (
        <div
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            bottom: 14,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(0,0,0,0.62)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: '#D1D5DB',
            fontSize: 12,
          }}
        >
          Aucune geometrie reelle de zone disponible pour la carte.
        </div>
      ) : null}
    </div>
  );
}



