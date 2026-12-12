// "Stone & Ink": Setu Santhe's own map look, painted over OpenFreeMap vector tiles.
// Warm stone land (not white), olive fields and groves, slate-teal lakes with a shoreline, crisp white roads,
// stronger warm hill relief, quiet ink labels. Place names and landmarks are drawn as HTML labels in Labels.js,
// because map symbol layers can't shape Kannada text.
export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export const PALETTE = {
  day: {
    // Monsoon Sky (2026-12-11): cool, washed land like the light after rain; sky-blue water; ocean-night labels
    bg: '#E9EEF1', residential: '#E2E8EC', farmland: '#DFE6E2', grass: '#D8E2DC', park: '#D3DED7', wood: '#C9D6CF',
    wetland: '#D4E0E2', sand: '#EEEBE3', rock: '#DDE1E3', orchard: '#D2DDD5',
    water: '#9AC5E6', waterLine: '#7DB0D9', waterway: '#8CBCE1',
    path: '#DCE3E8', minor: '#FFFFFF', majorCase: '#C3D0DA', major: '#FFFFFF', motorCase: '#9DB2C4', motor: '#FFFFFF',
    rail: '#AEBBC6', boundary: '#B7C4CF', label: '#0B1F3A', halo: 'rgba(241,246,251,.92)', waterLabel: '#2E5F8A',
    building: '#D9E1E7', buildingLine: '#C2CED8', spot: '#F1F5F8', buildingOpacity: 1,
    shadow: '#55697D', highlight: '#FFFFFF', accent: '#6F8197', hill: 0.5,
    sky: '#C6DEF1', horizon: '#E7F1FA', fog: '#DCEAF5',
    ring: '#5E7488', sweep: '#3D7CB8',
    heat: ['rgba(11,31,58,0)', 'rgba(11,31,58,.10)', 'rgba(11,31,58,.2)', 'rgba(61,124,184,.5)', 'rgba(61,124,184,.8)'],
  },
};
PALETTE.night = PALETTE.day;

const LATIN = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
// place names are HTML labels (Labels.js); these map layers would only duplicate them
const HTML_LABELLED = ['label_other', 'label_village', 'label_town', 'label_city', 'label_city_capital', 'label_state', 'water_name_point_label', 'airport'];

/** Recolour the positron layers in place. Safe to call repeatedly. */
export function applyTheme(map, mode = 'day') {
  const P = PALETTE[mode] || PALETTE.day;
  const set = (id, prop, val) => { if (map.getLayer(id)) try { map.setPaintProperty(id, prop, val); } catch {} };
  const hide = (id) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none'); };
  for (const l of map.getStyle().layers) {
    const id = l.id;
    if (id.startsWith('ss-')) continue;
    if (id === 'background') set(id, 'background-color', P.bg);
    else if (id === 'park') { set(id, 'fill-color', P.park); set(id, 'fill-opacity', 0.9); }
    else if (id === 'water') set(id, 'fill-color', P.water);
    else if (id === 'landcover_wood') { set(id, 'fill-color', P.wood); set(id, 'fill-opacity', 0.95); }
    else if (id.startsWith('landcover')) set(id, 'fill-color', P.wood);
    else if (id === 'landuse_residential') { set(id, 'fill-color', P.residential); set(id, 'fill-opacity', 0.9); }
    else if (id === 'waterway') set(id, 'line-color', P.waterway);
    else if (id === 'building') hide(id);
    else if (id.includes('path') || id.includes('pier')) set(id, 'line-color', P.path);
    else if (id.includes('minor')) set(id, 'line-color', P.minor);
    else if (id.includes('major') && id.includes('casing')) set(id, 'line-color', P.majorCase);
    else if (id.includes('major')) set(id, 'line-color', P.major);
    else if (id.includes('motorway') && id.includes('casing')) set(id, 'line-color', P.motorCase);
    else if (id.includes('motorway')) set(id, 'line-color', P.motor);
    else if (id.includes('railway')) set(id, 'line-color', P.rail);
    else if (id.startsWith('boundary')) set(id, 'line-color', P.boundary);
    else if (id.startsWith('aeroway')) set(id, l.type === 'fill' ? 'fill-color' : 'line-color', P.path);
    if (l.type === 'symbol') {
      if (id.includes('shield') || HTML_LABELLED.includes(id)) { hide(id); continue; }
      // road names are English-only and add clutter; villagers go by landmarks, so they appear only up close
      if (id.startsWith('highway-name') || id.startsWith('waterway')) try { map.setLayerZoomRange(id, 16, 24); } catch {}
      set(id, 'text-color', id.startsWith('water') ? P.waterLabel : P.label);
      set(id, 'text-halo-color', P.halo);
      set(id, 'text-halo-width', 1.4);
      try { map.setLayoutProperty(id, 'text-field', LATIN); } catch {}
    }
  }
  set('ss-landcover', 'fill-color', ['match', ['get', 'class'], 'farmland', P.farmland, 'grass', P.grass, 'wood', P.wood, 'wetland', P.wetland, 'sand', P.sand, 'rock', P.rock, P.grass]);
  set('ss-landuse', 'fill-color', ['match', ['get', 'class'], 'orchard', P.orchard, 'cemetery', P.grass, P.farmland]);
  set('ss-water-line', 'line-color', P.waterLine);
  set('ss-buildings', 'fill-extrusion-color', P.spot || P.building);
  set('ss-footprints', 'fill-color', P.building);
  set('ss-footprints', 'fill-outline-color', P.buildingLine);
  set('ss-footprint-shadow', 'fill-color', P.buildingLine);
  set('ss-hillshade', 'hillshade-shadow-color', P.shadow);
  set('ss-hillshade', 'hillshade-highlight-color', P.highlight);
  set('ss-hillshade', 'hillshade-accent-color', P.accent);
  set('ss-hillshade', 'hillshade-exaggeration', P.hill);
  set('ss-rings', 'line-color', P.ring);
  set('ss-heat', 'heatmap-color', ['interpolate', ['linear'], ['heatmap-density'], 0, P.heat[0], 0.25, P.heat[1], 0.5, P.heat[2], 0.75, P.heat[3], 1, P.heat[4]]);
  try { map.setSky({ 'sky-color': P.sky, 'horizon-color': P.horizon, 'fog-color': P.fog, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.55, 'atmosphere-blend': 0 }); } catch {}
}

export const autoMode = () => 'day';
