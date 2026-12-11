'use client';
// Live directions maths: where on the route am I, how far to the next turn, am I off the route.
const M_LAT = 110540;
const mx = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

/** Cumulative metres along a [lng, lat] line. */
export function lengths(coords) {
  const out = [0];
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [coords[i - 1], coords[i]], k = mx(a[1]);
    out.push(out[i - 1] + Math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * M_LAT));
  }
  return out;
}

/** Snap a point to the route: { along: metres from the start, off: metres from the line, heading: road direction }. */
export function project(pt, coords, cum = lengths(coords)) {
  let best = { along: 0, off: Infinity, heading: 0 };
  const k = mx(pt.lat);
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    const ax = (a[0] - pt.lng) * k, ay = (a[1] - pt.lat) * M_LAT, bx = (b[0] - pt.lng) * k, by = (b[1] - pt.lat) * M_LAT;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2));
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.off) best = { along: cum[i - 1] + t * Math.sqrt(L2), off: d, heading: (Math.atan2(dx, dy) * 180) / Math.PI };
  }
  return best;
}

/** Compass bearing between two {lat,lng}. */
export function bearing(a, b) {
  const k = mx(a.lat);
  return (Math.atan2((b.lng - a.lng) * k, (b.lat - a.lat) * M_LAT) * 180) / Math.PI;
}

/** The step to show now: the first turn still ahead of me. */
export function nextStep(steps, along) {
  for (let i = 0; i < steps.length; i++) if (steps[i].type !== 'depart' && steps[i].along > along + 4) return i;
  return steps.length - 1;
}

/** "Turn left near the temple" / "ದೇವಸ್ಥಾನದ ಹತ್ತಿರ ಎಡಕ್ಕೆ ತಿರುಗಿ" */
export function stepText(st, t, pick) {
  if (!st) return '';
  const dir = st.type === 'arrive' ? t('nv_arrive') : st.type === 'roundabout' || st.type === 'rotary' ? t('nv_round')
    : st.type === 'depart' ? t('nv_depart') : t(`nv_${String(st.mod).replace(' ', '_')}`);
  const where = st.mark ? t('nv_at', { x: pick(st.mark.name, st.mark.name_kn) }) : st.name && st.type !== 'arrive' ? t('nv_onto', { x: st.name }) : '';
  return where ? `${where} ${dir}`.trim() : dir;
}

export const TURN_ICON = {
  left: 'CornerUpLeft', right: 'CornerUpRight', 'slight left': 'ArrowUpLeft', 'slight right': 'ArrowUpRight',
  'sharp left': 'CornerLeftUp', 'sharp right': 'CornerRightUp', uturn: 'Undo2', straight: 'ArrowUp',
};
export const turnIcon = (st) => (!st ? 'ArrowUp' : st.type === 'arrive' ? 'Store' : st.type === 'roundabout' || st.type === 'rotary' ? 'RotateCw' : TURN_ICON[st.mod] || 'ArrowUp');
