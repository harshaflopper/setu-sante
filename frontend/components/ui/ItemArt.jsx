'use client';
// Pictures of the catalogue items, drawn in one style (flat, two tones, a soft ground shadow) so a villager
// recognises the thing itself: sugar is a white heap in a steel bowl, not a candy; a PVC elbow looks like the elbow.
// Each item's `icon` in ss_items is "art:<key>". Static strings only (no user data), cached per key.
import { memo } from 'react';

// ---- colour helpers
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const dk = (c, t = 0.18) => mix(c, '#000000', t);
const lt = (c, t = 0.35) => mix(c, '#ffffff', t);

// ---- primitives (SVG strings)
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
const S = (d, s, w = 1.4, x = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const E = (cx, cy, rx, ry, f, x = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}" ${x}/>`;
const C = (cx, cy, r, f, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" ${x}/>`;
const R = (x, y, w, h, r, f, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${a}/>`;
const G = (t, body) => `<g transform="${t}">${body}</g>`;
const shadow = (rx = 15, cy = 42.6, cx = 24) => E(cx, cy, rx, 2.4, '#1C1A16', 'opacity=".1"');
const INK = '#2B2A27', STEEL = '#C5CACA', STEEL_D = '#9EA5A6', WHITE = '#F6F4EE', WHITE_D = '#DEDAD0';

// an upright box seen a little from above and the right: front face, top, right side
function box(x, y, w, h, d, c, { top = lt(c, 0.28), side = dk(c, 0.16) } = {}) {
  return P(`M${x} ${y}h${w}v${h}h${-w}Z`, c)
    + P(`M${x} ${y}l${d} ${-d * 0.6}h${w}l${-d} ${d * 0.6}Z`, top)
    + P(`M${x + w} ${y}l${d} ${-d * 0.6}v${h}l${-d} ${d * 0.6}Z`, side);
}
// an upright cylinder: body, bottom curve, top ellipse
function cyl(cx, top, bot, rx, c, { ry = rx * 0.32, topC = lt(c, 0.25), shade = dk(c, 0.14) } = {}) {
  return P(`M${cx - rx} ${top}V${bot}A${rx} ${ry} 0 0 0 ${cx + rx} ${bot}V${top}Z`, c)
    + P(`M${cx + rx * 0.35} ${top}V${bot + ry * 0.94}A${rx} ${ry} 0 0 0 ${cx + rx} ${bot}V${top}Z`, shade, 'opacity=".55"')
    + E(cx, top, rx, ry, topC);
}

// ---- heaps in a steel bowl (grains, dals, powders, spices)
const SPOTS = [[17, 28], [21, 23.5], [25, 20], [29, 24], [32.5, 28.5], [20.5, 31], [25.5, 27], [29.5, 31.5], [14.5, 31.5], [35, 32], [23, 33.5], [18, 26], [31, 26.5], [26, 23.5], [22, 28.5], [27.5, 33.6]];
function texture(kind, c, tc) {
  const t = tc || dk(c, 0.22);
  return SPOTS.map(([x, y], i) => {
    const r = (i * 37) % 180;
    switch (kind) {
      case 'crystal': return i % 3 ? R(x - 0.7, y - 0.7, 1.4, 1.4, 0.2, '#FFFFFF', `opacity=".95" transform="rotate(45 ${x} ${y})"`) : R(x - 0.6, y - 0.6, 1.2, 1.2, 0.2, dk(c, 0.1), `transform="rotate(45 ${x} ${y})"`);
      case 'grain': return E(x, y, 1.5, 0.62, i % 2 ? t : lt(c, 0.55), `transform="rotate(${r} ${x} ${y})"`);
      case 'split': return E(x, y, 1.45, 1.15, i % 2 ? t : lt(c, 0.3), `transform="rotate(${r} ${x} ${y})"`);
      case 'seed': return E(x, y, 1.35, 0.45, t, `transform="rotate(${r} ${x} ${y})"`);
      case 'round': return C(x, y, 0.85, i % 2 ? t : lt(c, 0.2));
      case 'flake': return P(`M${x - 1.6} ${y}l1.1 -1.1l1.9 0.4l0.4 1.3l-1.6 0.8z`, i % 2 ? t : lt(c, 0.4));
      case 'pellet': return C(x, y, 1.3, i % 2 ? t : lt(c, 0.18));
      case 'speck': return C(x, y, 0.5, t, 'opacity=".7"');
      case 'kernel': return E(x, y, 1.9, 1.3, i % 2 ? t : lt(c, 0.18), `transform="rotate(${r} ${x} ${y})"`);
      default: return '';
    }
  }).join('');
}
function heap(c, tex, tc) {
  return shadow(17)
    + E(24, 31, 17.4, 4.6, STEEL_D)
    + P('M8.6 31.4C10 21 16 15.4 24 15C32 15.4 38 21 39.4 31.4C35 34.6 30 35.6 24 35.6C18 35.6 13 34.6 8.6 31.4Z', c)
    + P('M24 15C32 15.4 38 21 39.4 31.4C37 33 34.5 34.2 31.5 34.9C31.8 26 29 19 24 15Z', dk(c, 0.07))
    + E(18.6, 21.6, 3.4, 1.7, lt(c, 0.5), 'opacity=".6" transform="rotate(-32 18.6 21.6)"')
    + texture(tex, c, tc)
    + P('M6.6 31C7.4 39.4 14 41.2 24 41.2C34 41.2 40.6 39.4 41.4 31C38 34.8 31.5 36.2 24 36.2C16.5 36.2 10 34.8 6.6 31Z', STEEL)
    + S('M6.8 31.2C10 35 16.5 36.4 24 36.4C31.5 36.4 38 35 41.2 31.2', '#EEF0F0', 1.1)
    + S('M11 37.4C15 39.4 19.5 39.9 24 39.9', '#FFFFFF', 0.9, 'opacity=".55"');
}
// a solid lump (jaggery, tamarind) or pieces (paneer, camphor)
function lump(c, shape) {
  if (shape === 'jaggery') return shadow(14) + P('M11 36l4-15 9-5 10 4 3 15-12 5z', c) + P('M24 16l10 4 3 15-12 5z', dk(c, 0.15)) + P('M11 36l4-15 9-5 0 24z', lt(c, 0.06))
    + S('M16 24l4 2M27 22l3 4M19 32l3-1M29 31l3 1', dk(c, 0.3), 0.9, 'opacity=".5"');
  if (shape === 'tamarind') return shadow(15) + P('M9 35c-1-7 4-12 9-13 2-6 9-8 13-4 6 0 9 6 8 11 2 4 0 8-5 8H14c-3 0-5-1-5-2z', c)
    + S('M14 32c3-2 7-1 9 1M22 24c3-1 6 0 8 3M28 33c2-1 5-1 7 1', dk(c, 0.35), 1, 'opacity=".6"') + C(33, 22, 1.2, lt(c, 0.25)) + C(17, 27, 1, lt(c, 0.25));
  return '';
}

// ---- containers
// 1 L plastic bottle with liquid, cap and a label band
function bottle(liquid, cap, { label = WHITE, band = INK, slim = 0, tall = 0, clear = true } = {}) {
  const w = 20 - slim * 2, x = 24 - w / 2, top = 15 - tall;
  const body = `M${x + 3} ${top}C${x + 3} ${top - 2.5} ${x + 4.6} ${top - 3.6} ${x + 6.5} ${top - 3.6}H${x + w - 6.5}C${x + w - 4.6} ${top - 3.6} ${x + w - 3} ${top - 2.5} ${x + w - 3} ${top}L${x + w - 1} ${top + 4.5}C${x + w} ${top + 6.5} ${x + w} ${top + 8} ${x + w} ${top + 10}V38.5C${x + w} 40.4 ${x + w - 1.5} 41.6 ${x + w - 3.4} 41.6H${x + 3.4}C${x + 1.5} 41.6 ${x} 40.4 ${x} 38.5V${top + 10}C${x} ${top + 8} ${x} ${top + 6.5} ${x + 1} ${top + 4.5}Z`;
  return shadow(w / 2 + 3)
    + P(body, clear ? lt(liquid, 0.55) : liquid)
    + (clear ? P(`M${x} ${top + 9}H${x + w}V38.5C${x + w} 40.4 ${x + w - 1.5} 41.6 ${x + w - 3.4} 41.6H${x + 3.4}C${x + 1.5} 41.6 ${x} 40.4 ${x} 38.5Z`, liquid) : '')
    + P(`M${x + w * 0.62} ${top + 9}H${x + w}V38.5C${x + w} 40.4 ${x + w - 1.5} 41.6 ${x + w - 3.4} 41.6H${x + w * 0.62}Z`, dk(liquid, 0.12), 'opacity=".7"')
    + R(x + 5, top - 8.2, w - 10, 5, 1.2, cap) + R(x + 5, top - 4.4, w - 10, 1.1, 0.4, dk(cap, 0.25))
    + R(x, 26, w, 9.5, 0.6, label) + R(x, 32.6, w, 2.9, 0.4, band)
    + R(x + 3, 28.2, w * 0.45, 1.3, 0.6, dk(label, 0.35), 'opacity=".55"')
    + S(`M${x + 2.6} ${top + 7}V${24}`, '#FFFFFF', 1.3, 'opacity=".55"');
}
// small glass/medicine bottle with a screw cap
function vial(liquid, cap, { label = WHITE } = {}) {
  return shadow(10)
    + P('M17 19c0-2 1.5-3 3-3h8c1.5 0 3 1 3 3v19.5c0 1.7-1.3 3-3 3h-8c-1.7 0-3-1.3-3-3z', liquid)
    + P('M26 16h2c1.5 0 3 1 3 3v19.5c0 1.7-1.3 3-3 3h-2z', dk(liquid, 0.18), 'opacity=".7"')
    + R(19.5, 9, 9, 7.4, 1.3, cap) + S('M21.5 10.5v4.4M24 10.5v4.4M26.5 10.5v4.4', dk(cap, 0.25), 0.8)
    + R(17, 24, 14, 10.5, 0.8, label) + R(19, 27, 7, 1.3, 0.6, dk(label, 0.35), 'opacity=".5"') + R(19, 30, 9.5, 1.3, 0.6, dk(label, 0.35), 'opacity=".35"')
    + S('M19 18.5v4', '#FFFFFF', 1.2, 'opacity=".5"');
}
// wide jar with a lid (ghee, balm)
function jar(fill, lid, { low = false } = {}) {
  const top = low ? 27 : 17;
  return shadow(14)
    + cyl(24, top + 3, 38.5, 12, fill, { ry: 3.6, topC: dk(fill, 0.05) })
    + cyl(24, top - 1, top + 3, 12.8, lid, { ry: 3.8 })
    + (low ? '' : R(12, 27, 24, 7, 0, WHITE, 'opacity=".85"') + R(15, 29.4, 10, 1.4, 0.7, dk(fill, 0.25), 'opacity=".6"'));
}
// pillow packet with crimped ends: wide = biscuit "family pack"
function packet(c, inner = '', { wide = false, band, window = false, winC = '#F2E6CC' } = {}) {
  if (wide) return shadow(19)
    + P('M7 15.5h34c1.2 0 2 .8 2 2v17c0 1.2-.8 2-2 2H7c-1.2 0-2-.8-2-2v-17c0-1.2.8-2 2-2z', c)
    + P('M5 17.5v17c0 1.2.8 2 2 2h2.6v-21H7c-1.2 0-2 .8-2 2zM43 17.5v17c0 1.2-.8 2-2 2h-2.6v-21H41c1.2 0 2 .8 2 2z', dk(c, 0.12))
    + S('M7 16.5v19M41 16.5v19', lt(c, 0.3), 0.6, 'stroke-dasharray="1 1.1"')
    + P('M9.6 31.5h28.8v5H9.6z', dk(c, 0.07)) + (band ? R(9.6, 15.5, 28.8, 3.6, 0, band) : '')
    + inner;
  return shadow(13)
    + P('M13 9h22l1.4 3v26L35 41H13l-1.4-3V12z', c)
    + P('M28 9h7l1.4 3v26L35 41h-7z', dk(c, 0.1))
    + S('M12.4 11.2h23.2M12.4 38.8h23.2', lt(c, 0.35), 0.8, 'stroke-dasharray="1.2 1.1"')
    + (band ? R(11.6, 14, 24.8, 4.6, 0, band) : '')
    + (window ? R(15.5, 21, 17, 13, 5, winC) : '')
    + inner;
}
// woven fertiliser sack / paper cement bag
function sack(c, band, mark = '') {
  return shadow(16)
    + P('M10.5 13.5c4-2.2 23-2.2 27 0l1.8 25.3c-5 2.6-25.6 2.6-30.6 0z', c)
    + P('M32 12.2c2.3.3 4.3.7 5.5 1.3l1.8 25.3c-1.6.8-4.3 1.4-7.3 1.8z', dk(c, 0.1))
    + S('M10.5 13.5c4 1.5 23 1.5 27 0', dk(c, 0.22), 1.1) + S('M11.2 15.6c4 1.2 21.6 1.2 25.6 0', dk(c, 0.18), 0.6, 'stroke-dasharray="1.4 1.2"')
    + P('M10.9 24.5c5 1.1 21.2 1.1 26.2 0l.55 7.8c-5.4 1.2-21.9 1.2-27.3 0z', band)
    + mark;
}
// a bundle of wire / rope / hose: loops seen at an angle (back halves darker), with a loose end
function coil(c, { w = 1.9, dots = false, n = 6 } = {}) {
  let s = shadow(16);
  const loops = Array.from({ length: n }, (_, i) => ({ dx: (i - (n - 1) / 2) * 1.15, rx: 13.6 - Math.abs(i - (n - 1) / 2) * 0.35 }));
  for (const { dx, rx } of loops) s += `<path d="M${24 + dx - rx} 28A${rx} 8.6 0 0 1 ${24 + dx + rx} 28" fill="none" stroke="${dk(c, 0.3)}" stroke-width="${w}"/>`;
  loops.forEach(({ dx, rx }, i) => { s += `<path d="M${24 + dx - rx} 28A${rx} 8.6 0 0 0 ${24 + dx + rx} 28" fill="none" stroke="${i % 2 ? c : lt(c, 0.14)}" stroke-width="${w}"/>`; });
  s += S('M10.6 29.5c-3 2.5-3 6.5 0 9.5', c, w);
  if (dots) for (const [x, y] of [[14, 33.6], [24, 36.8], [34, 33.6]]) s += C(x, y, 0.9, '#9A978F');
  return s;
}
// roll of tape seen at an angle
function roll(c, { core = '#E2DED6', thin = false } = {}) {
  const t = thin ? 4 : 7;
  return shadow(14)
    + P(`M10 ${27 - t / 2}v${t}a14 7 0 0 0 28 0v${-t}z`, dk(c, 0.12))
    + E(24, 27 - t / 2, 14, 7, c)
    + E(24, 27 - t / 2, 7.4, 3.7, core) + E(24, 27 - t / 2 + 0.6, 5.6, 2.6, lt(core, 0.4))
    + E(24, 27 - t / 2, 11, 5.4, 'none', `stroke="${lt(c, 0.15)}" stroke-width=".6" opacity=".7"`);
}
// tablet blister strip
function strip(tab, { foil = '#D3D6D6' } = {}) {
  let s = shadow(16) + G('rotate(-12 24 26)', R(9, 13, 30, 22, 2.4, foil) + R(9, 13, 30, 22, 2.4, 'none', `stroke="${dk(foil, 0.15)}" stroke-width=".8"`)
    + [0, 1, 2, 3].flatMap((i) => [0, 1].map((j) => C(14.5 + i * 6.4, 19.5 + j * 9, 2.6, dk(foil, 0.08)) + C(14.5 + i * 6.4, 19.2 + j * 9, 2.1, tab) + E(13.8 + i * 6.4, 18.4 + j * 9, 0.9, 0.5, '#FFFFFF', 'opacity=".8"'))).join('')
    + S('M10.5 24h27', dk(foil, 0.18), 0.6, 'stroke-dasharray="1 1"'));
  return s;
}
// short wide pipe segment lying across (PVC)
function pipe(c, d) {
  const r = d / 2;
  return shadow(18)
    + G('rotate(-24 24 26)', P(`M8 ${26 - r}h30v${d}H8z`, c) + P(`M8 ${26 + r * 0.25}h30v${r * 0.75}H8z`, dk(c, 0.1))
      + E(38, 26, r * 0.42, r, dk(c, 0.12)) + E(38, 26, r * 0.42, r, 'none', `stroke="${lt(c, 0.25)}" stroke-width=".7"`)
      + E(8, 26, r * 0.42, r, lt(c, 0.12)) + E(8, 26, r * 0.25, r * 0.66, dk(c, 0.42))
      + S(`M12 ${26 - r * 0.55}h22`, '#FFFFFF', 1, 'opacity=".6"'));
}

const egg = (x, y, a, c) => G(`rotate(${a} ${x} ${y})`, E(x, y, 6.3, 8.2, c) + P(`M${x + 1} ${y - 8.1}a6.3 8.2 0 0 1 0 16.3c3.4-2.6 4.6-5.6 4.6-8.2s-1.2-5.6-4.6-8.1z`, dk(c, 0.1), 'opacity=".8"')
  + E(x - 2.2, y - 3.6, 1.6, 2.5, '#FFFFFF', 'opacity=".85"') + E(x, y, 6.3, 8.2, 'none', `stroke="${dk(c, 0.2)}" stroke-width=".6"`));

// ---- the catalogue
const A = {
  // grocery: heaps
  'sugar': () => heap('#F6F3EC', 'crystal'),
  'salt': () => heap('#F8F8F6', 'crystal'),
  'rice-sona-masoori': () => heap('#F3EFE5', 'grain', '#D8CFBC'),
  'rice-dosa': () => heap('#EDE4CF', 'grain', '#D2C3A2'),
  'atta-wheat': () => heap('#E4D2AE', 'speck', '#BFA67A'),
  'maida': () => heap('#F4F1EA', 'speck', '#DCD5C6'),
  'rava': () => heap('#E9D8AA', 'grain', '#CDB37C'),
  'ragi': () => heap('#8E5C47', 'round', '#6C4334'),
  'poha': () => heap('#EFE3C3', 'flake', '#D5C192'),
  'toor-dal': () => heap('#D5A243', 'split', '#B9862C'),
  'moong-dal': () => heap('#D6BF5C', 'split', '#B9A23F'),
  'urad-dal': () => heap('#EEE8D9', 'speck', '#2B2A27'),
  'chana-dal': () => heap('#D8A84D', 'split', '#BC8C33'),
  'chilli-powder': () => heap('#B2432E', 'speck', '#8A2F1F'),
  'turmeric': () => heap('#CF9A2E', 'speck', '#A9791C'),
  'jeera': () => heap('#8E6C48', 'seed', '#5F4630'),
  'mustard': () => heap('#4A3427', 'round', '#2A1D16'),
  'coffee-powder': () => heap('#5C3B2B', 'speck', '#3E271C'),
  'tea-powder': () => heap('#4C3427', 'pellet', '#33221A'),
  'groundnut': () => heap('#DDBA90', 'kernel', '#B98C5F'),
  'neem-cake': () => heap('#6B543D', 'pellet', '#4C3A29'),
  'ragi-seeds': () => heap('#93604A', 'round', '#6C4334'),
  'jaggery': () => lump('#B97D3B', 'jaggery'),
  'tamarind': () => lump('#6E3F2A', 'tamarind'),
  // grocery: bottles and packets
  'groundnut-oil': () => bottle('#D1A23F', INK, { band: '#7A5C2E' }),
  'sunflower-oil': () => bottle('#E2BC4C', '#6B7A3A', { band: '#6B7A3A' }),
  'cold-drink': () => bottle('#3B2620', INK, { slim: 2, tall: 2, label: '#E9E4DA', band: INK }),
  'sambar-powder': () => packet('#A9472F', R(15.5, 22, 17, 11, 5.5, '#F2E6CC') + C(24, 27.5, 3.6, '#B2432E') + C(24, 27.5, 3.6, 'none', 'stroke="#8A2F1F" stroke-width=".6"'), { band: '#6F2C1D' }),
  'vermicelli': () => packet('#C99A4A', S('M17 25c3-2 4 2 7 0s4 2 7 0M17 28.5c3-2 4 2 7 0s4 2 7 0M17 32c3-2 4 2 7 0s4 2 7 0', '#E8D3A2', 1.1), { band: '#7A5A2E', window: true, winC: '#F4EAD2' }),
  'bread': () => shadow(17) + P('M8 26c0-7 5-11 10-11 2-2 10-2 12 0 5 0 10 4 10 11v10.5c0 1.4-1 2.5-2.5 2.5h-27c-1.5 0-2.5-1.1-2.5-2.5z', '#C98B4E')
    + P('M8 26c0-7 5-11 10-11 2-2 10-2 12 0 5 0 10 4 10 11-2-3-6-5-9-5H17c-3 0-7 2-9 5z', '#B4723A') + S('M15 18.5c1 2 1 4 0 5M22 16.5c1 2 1 4 0 5M29 16.5c1 2 1 4 0 5M35 18.5c1 2 1 4 0 5', '#E6B883', 1.1, 'opacity=".7"'),
  'eggs': () => shadow(17) + egg(16.4, 31, -14, '#EFE8DC') + egg(31.6, 31, 14, '#E3CBAE') + egg(24, 26, 0, '#F7F3EC'),
  // dairy
  'milk': () => shadow(14) + P('M13 13c0-2 1-3 3-3h16c2 0 3 1 3 3l1 24c0 2-2 4-4 4H16c-2 0-4-2-4-4z', WHITE) + P('M29 10h3c2 0 3 1 3 3l1 24c0 2-2 4-4 4h-3z', WHITE_D, 'opacity=".7"')
    + P('M12.5 24h23.3l.4 9H12.1z', '#476E78') + E(24, 28.5, 3.6, 2.5, '#FFFFFF') + S('M14 10.5l2-2h16l2 2', WHITE_D, 1),
  'curd': () => shadow(13) + P('M12 17h24l-2.4 21.5c-.2 1.6-1.4 2.6-3 2.6H17.4c-1.6 0-2.8-1-3-2.6z', WHITE) + P('M28 17h8l-2.4 21.5c-.2 1.6-1.4 2.6-3 2.6H28z', WHITE_D, 'opacity=".7"')
    + R(11, 13.6, 26, 4, 1.4, '#546A73') + P('M13.4 25h21.2l-.8 7.5H14.2z', '#546A73', 'opacity=".9"') + E(24, 28.7, 3.4, 2, '#FFFFFF'),
  'butter': () => shadow(16) + box(9, 21, 24, 15, 7, '#F0E5C2') + R(9, 25, 24, 6, 0, '#7A5C3E') + P('M33 25l7-4.2v6l-7 4.2z', dk('#7A5C3E', 0.18)) + R(12, 27.2, 10, 1.6, 0.8, '#F0E5C2', 'opacity=".8"'),
  'ghee': () => jar('#D8AE4E', INK),
  'paneer': () => shadow(15) + box(10, 22, 20, 14, 8, '#F7F3E8', { top: '#FFFFFF', side: '#E1DACB' }) + S('M13 26l3 2M20 31l3-1M25 25l2 2', '#E1DACB', 1),
  // agri
  'urea': () => sack('#F1EFE8', '#5E7E5A', C(24, 20, 2.6, '#5E7E5A', 'opacity=".55"')),
  'dap': () => sack('#EEEBE3', '#3E4A55', C(24, 20, 2.6, '#3E4A55', 'opacity=".5"')),
  'potash': () => sack('#F0ECE4', '#A2533A', C(24, 20, 2.6, '#A2533A', 'opacity=".55"')),
  'cement': () => sack('#B9B4AA', '#4B4A46', R(18, 17.5, 12, 3, 1.5, '#8E8A82')),
  'pesticide': () => vial('#4E5A33', INK, { label: '#EEEADF' }),
  'tomato-seeds': () => packet('#E8E2D4', C(24, 26.5, 5.4, '#B5432F') + P('M21.5 21.6l2.5 1.6 2.5-1.6-1 2.6 2 1h-7l2-1z', '#4F7A4A') + E(22, 24.8, 1.4, 0.9, '#FFFFFF', 'opacity=".55"'), { band: '#4F7A4A' }),
  'sickle': () => shadow(14) + P('M14 38c-1-1-1-2 0-3l3-3 3 3-3 3c-1 1-2 1-3 0z', '#8A5A36') + P('M17 32l2.6-2.6 3 3L20 35z', STEEL_D)
    + P('M21 30C17 24 18 13 28 9c7-2.8 12 1 13 6-3-3-8-4.5-13-2.5-7 3-7.5 11.5-5 15.5z', '#C3C8C8') + S('M22.5 27.5C20 22 22 15 28 12', '#EEF0F0', 1, 'opacity=".8"'),
  'sprayer': () => shadow(15) + R(13, 13, 16, 26, 5, '#E5E2D9') + R(13, 13, 16, 26, 5, 'none', 'stroke="#C9C5BB" stroke-width=".8"') + R(18, 9.4, 6, 4, 1.2, INK)
    + P('M13 30h16v4a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5z', '#C9D3C2', 'opacity=".9"') + S('M29 33c5 0 6-4 7-8l3-14', INK, 1.4) + S('M38.4 9.8l2.4.8', INK, 2.2),
  'tarpaulin': () => shadow(17) + P('M8 24l16-8 16 8-16 8z', '#7A8657') + P('M8 24v9l16 8v-9z', '#66714A') + P('M40 24v9l-16 8v-9z', '#56603F') + S('M12 28l8 4M28 32l8-4', '#C9B98E', 1) + C(10.5, 27, 1, '#D9D3C2') + C(37.5, 27, 1, '#D9D3C2'),
  'drip-pipe': () => coil(INK, { w: 2.2, dots: true }),
  // electrical
  'battery-aa': () => shadow(9) + G('rotate(-14 24 26)', R(18.5, 12, 11, 27, 2.2, INK) + R(18.5, 12, 11, 8.5, 2.2, '#B87333') + R(18.5, 17, 11, 3.5, 0, '#B87333') + R(21.8, 9.6, 4.4, 2.8, 1, STEEL) + R(26, 14, 1.6, 23, 0.8, '#FFFFFF', 'opacity=".25"')),
  'ceiling-fan': () => shadow(18, 41) + R(23, 5, 2, 11, 1, '#8E8B83') + E(24, 6, 3, 1, '#8E8B83')
    + P('M27 21.5l14.5 3.6c1.6.4 1.4 2.6-.3 2.6L27.4 25z', '#D3CEC4') + P('M21 21.5L6.5 25.1c-1.6.4-1.4 2.6.3 2.6L20.6 25z', '#C9C4B9') + P('M22.6 24.2l-2.2 13c-.3 1.6 2 2 2.4.4l3-13z', '#BDB8AD')
    + E(24, 22.4, 6, 3.4, '#A9A49A') + E(24, 21, 6, 3.4, '#DCD8CF') + E(22.4, 20.2, 2.2, 0.8, '#FFFFFF', 'opacity=".7"'),
  'fan-regulator': () => shadow(14) + R(12, 11, 24, 27, 3, WHITE) + R(31, 11, 5, 27, 0, WHITE_D, 'opacity=".55"') + C(24, 24.5, 7, '#DAD6CD') + C(24, 24, 6.2, '#F2F0EA') + R(23.2, 18.6, 1.6, 5, 0.8, INK)
    + [0, 1, 2, 3, 4].map((i) => C(24 + 9.2 * Math.cos((-200 + i * 55) * Math.PI / 180), 24 + 9.2 * Math.sin((-200 + i * 55) * Math.PI / 180), 0.8, INK, 'opacity=".5"')).join(''),
  'extension-board': () => shadow(18) + G('rotate(-8 24 26)', R(7, 19, 34, 12, 3, WHITE) + R(7, 27, 34, 4, 2, WHITE_D, 'opacity=".7"') + [13, 22, 31].map((x) => C(x, 24.6, 2.6, '#E2DED5') + C(x - 0.9, 24, 0.55, INK) + C(x + 0.9, 24, 0.55, INK) + C(x, 25.8, 0.55, INK)).join('') + R(36, 23, 3, 3, 0.8, INK)) + S('M8 31c-3 3-1 8 4 9', INK, 1.6),
  'fuse-wire': () => shadow(12) + R(14, 11, 20, 28, 2, '#E8E0CF') + R(14, 11, 20, 6, 2, '#7A5C3E') + S('M17 22h14M17 26h14M17 30h14M17 34h14', '#B87333', 1.3),
  'holder': () => shadow(14) + E(24, 36.4, 12.5, 4, '#CFCBC2') + E(24, 35.2, 12.5, 4, '#EDEAE3') + cyl(24, 19, 33.6, 7.8, WHITE, { topC: '#E4E0D8', shade: '#CFCBC2' })
    + E(24, 19, 5, 1.7, '#3A3835') + C(21.8, 19, 0.7, '#C9A24A') + C(26.2, 19, 0.7, '#C9A24A') + S('M16.6 24.5h14.8', WHITE_D, 0.9) + C(15.5, 35, 0.9, '#B9B4AA') + C(32.5, 35, 0.9, '#B9B4AA'),
  'insulation-tape': () => roll('#262523', { core: '#E2DED6' }),
  'led-bulb-9w': () => shadow(10) + C(24, 17, 10, '#FBFAF6') + P('M18 24h12l-1.4 6h-9.2z', '#FBFAF6') + C(27.5, 15, 7, '#ECE9E1', 'opacity=".55"')
    + R(18.8, 29.6, 10.4, 6.2, 1.4, STEEL) + S('M19 31.6h10M19 33.6h10', STEEL_D, 0.8) + P('M21 35.8h6l-1.4 3.2h-3.2z', INK) + E(20, 13, 2.2, 3.2, '#FFFFFF', 'opacity=".95"'),
  'mcb': () => shadow(10) + box(16, 12, 13, 27, 4, WHITE, { top: '#FFFFFF', side: WHITE_D }) + R(19, 21, 7, 9, 1, '#E2DED5') + R(20.5, 20, 4, 6, 1, INK) + R(18, 33, 9, 2, 1, '#E2DED5'),
  'plug-top': () => shadow(11) + R(15, 20, 18, 17, 4, WHITE) + R(27, 20, 6, 17, 0, WHITE_D, 'opacity=".55"') + R(16.8, 12, 2.4, 8, 1, '#B8963E') + R(28.8, 12, 2.4, 8, 1, '#B8963E') + R(22.6, 9, 2.8, 11, 1.2, '#B8963E')
    + S('M24 37v5', INK, 2.4),
  'socket': () => shadow(14) + R(11, 10, 26, 28, 4, WHITE) + R(31, 10, 6, 28, 0, WHITE_D, 'opacity=".5"') + C(24, 24, 8.4, '#EDEAE3') + C(20.5, 26.5, 1.4, INK) + C(27.5, 26.5, 1.4, INK) + C(24, 20.2, 1.7, INK),
  'switch': () => shadow(14) + R(11, 10, 26, 28, 4, WHITE) + R(31, 10, 6, 28, 0, WHITE_D, 'opacity=".5"') + R(18.5, 16, 11, 16, 2.2, '#E9E6DF') + P('M19.6 17.2h8.8v7.2h-8.8z', '#FFFFFF') + C(24, 29, 1.1, INK, 'opacity=".5"'),
  'torch': () => shadow(15) + G('rotate(-30 24 26)', R(10, 21, 20, 10, 2.4, INK) + P('M30 19h6c1 0 1.6.8 1.6 1.8v10.4c0 1-.6 1.8-1.6 1.8h-6z', STEEL) + E(37.4, 26, 1.6, 6.4, '#F4E3A8') + R(17, 18.6, 4, 2.6, 1, '#4A4844') + S('M12 23.4h15', '#FFFFFF', 1, 'opacity=".25"')),
  'tube-light': () => shadow(19) + G('rotate(-18 24 26)', R(6, 22, 36, 7, 3.5, '#FBFAF6') + R(6, 25.5, 36, 3.5, 1.7, '#E9E6DF') + R(4.5, 21.4, 4, 8.2, 1.4, STEEL) + R(39.5, 21.4, 4, 8.2, 1.4, STEEL) + S('M10 24h28', '#FFFFFF', 1.2)),
  'wire-1sqmm': () => coil('#B5432F'),
  'wire-1-5sqmm': () => coil('#33312D'),
  // hardware
  'hacksaw-blade': () => shadow(18) + G('rotate(-20 24 26)', R(6, 22.5, 36, 5, 1, '#B9BDBD') + P(Array.from({ length: 17 }, (_, i) => `M${7 + i * 2} 27.5l1 1.6 1-1.6`).join(''), '#9EA5A6') + C(8.4, 25, 1.1, '#6F7676') + C(39.6, 25, 1.1, '#6F7676') + S('M12 24h22', '#FFFFFF', 0.8, 'opacity=".6"')),
  'hinges': () => shadow(15) + R(9, 14, 13, 24, 1.6, '#C3C8C8') + R(26, 14, 13, 24, 1.6, '#B3B9B9') + R(21, 13, 6, 26, 3, '#9EA5A6') + S('M21.6 17.5h4.8M21.6 22h4.8M21.6 26.5h4.8M21.6 31h4.8M21.6 35.5h4.8', '#7C8484', 0.7)
    + [[15.5, 18.5], [15.5, 33.5], [32.5, 18.5], [32.5, 33.5]].map(([x, y]) => C(x, y, 1.5, '#7C8484')).join(''),
  'hose-pipe': () => coil('#58804E', { w: 3 }),
  'nails-2in': () => shadow(16) + [[-30, 15, 30], [-10, 22, 32], [12, 28, 30], [30, 33, 29]].map(([a, x, y]) => G(`rotate(${a} ${x} ${y})`, R(x - 0.9, y - 17, 1.8, 17, 0.6, '#A9AFB0') + E(x, y - 17, 2.6, 0.9, '#8C9394') + P(`M${x - 0.9} ${y}l.9 2.4.9-2.4z`, '#8C9394'))).join(''),
  'padlock': () => shadow(13) + S('M17 22v-6a7 7 0 0 1 14 0v6', '#AEB4B5', 3.2) + R(12, 21, 24, 19, 4, '#B9924A') + R(27, 21, 9, 19, 0, '#A07C38', 'opacity=".55"') + C(24, 29, 2.2, '#5A4720') + R(23.1, 29.5, 1.8, 5, 0.9, '#5A4720')
    + S('M14 24v12', '#D9B972', 1, 'opacity=".6"'),
  'paint-1l': () => shadow(14) + cyl(24, 16, 37, 12, '#F2F0EA', { topC: '#D9D5CB' }) + R(12, 22, 24, 9, 0, '#B85F43') + E(24, 16, 9.5, 2.6, '#B85F43') + P('M18 16v4.5a1.2 1.2 0 0 0 2.4 0V17z', '#B85F43'),
  'paint-brush': () => shadow(15) + G('rotate(32 24 26)', R(21.5, 5, 5, 17, 2.5, '#B9874F') + R(20.5, 21, 7, 6, 1, '#AEB4B5') + P('M20.5 27h7l1 12c-2.5 1.6-6.5 1.6-9 0z', '#3B2B22') + S('M22 9v9', '#D9AE7A', 1, 'opacity=".7"')),
  'pvc-elbow': () => shadow(15) + S('M14 40V27c0-7 5-12 12-12h14', '#D9D8D3', 11, 'stroke-linecap="butt"') + S('M18 40V27c0-4.6 3.4-8 8-8h14', '#C3C1BA', 3, 'stroke-linecap="butt" opacity=".8"')
    + E(40, 15, 2.4, 6, '#E7E6E1') + E(40, 15, 1.4, 3.8, '#8E8C85') + E(14, 40, 6, 2.2, '#C9C7C0'),
  'pvc-pipe-half': () => pipe('#D9D8D3', 7),
  'pvc-pipe-one': () => pipe('#D3D2CC', 11),
  'pvc-tee': () => shadow(18) + S('M6 22h36', '#D9D8D3', 10, 'stroke-linecap="butt"') + S('M24 22v19', '#D9D8D3', 10, 'stroke-linecap="butt"') + S('M6 25h36', '#C3C1BA', 2.6, 'opacity=".7" stroke-linecap="butt"')
    + E(6, 22, 2, 5, '#E7E6E1') + E(6, 22, 1.2, 3.2, '#8E8C85') + E(42, 22, 2, 5, '#C9C7C0') + E(24, 41, 5, 1.8, '#C9C7C0'),
  'rope': () => coil('#C7A678', { w: 3 }) + S('M11 31c1-1 2 1 3 0M19 36c1-1 2 1 3 0M30 36c1-1 2 1 3 0', '#9C7D52', 0.7),
  'screws': () => shadow(15) + [[-25, 17, 34], [5, 25, 36], [28, 32, 33]].map(([a, x, y]) => G(`rotate(${a} ${x} ${y})`, P(`M${x - 1.5} ${y - 14}h3v11l-1.5 4-1.5-4z`, '#B3B9B9') + S(Array.from({ length: 5 }, (_, i) => `M${x - 1.6} ${y - 12 + i * 2.2}l3.2 1`).join(''), '#8C9394', 0.7) + E(x, y - 14.6, 3.6, 1.6, '#C3C8C8') + S(`M${x - 1.8} ${y - 14.8}h3.6`, '#7C8484', 0.8))).join(''),
  'solvent-cement': () => shadow(11) + cyl(24, 20, 37, 9, '#3C3A36', { topC: '#55524C' }) + R(15, 25, 18, 7, 0, '#E9E4DA') + R(17.5, 27.3, 8, 1.3, 0.6, '#3C3A36', 'opacity=".5"') + cyl(24, 13, 20, 4, '#C9532F', { topC: '#D9704F' }),
  'teflon-tape': () => roll('#F7F6F2', { core: '#E0C77E', thin: true }),
  'water-tap': () => shadow(15) + R(8, 17, 7, 10, 1.4, '#AEB4B5') + P('M15 18h14c5 0 8 3 8 8v7h-6v-6c0-1-1-2-2-2H15z', '#C8CDD0') + P('M15 22h14c1.6 0 2 .4 2 2v9h-0z', '#9EA6AA', 'opacity=".5"')
    + R(18, 11, 9, 3, 1.5, '#AEB4B5') + R(21.6, 13, 1.8, 5, 0.8, '#AEB4B5') + R(30.6, 33, 6.8, 2, 0.8, '#9EA6AA') + S('M17 19.6h11', '#FFFFFF', 1, 'opacity=".7"') + C(34, 39, 1.1, '#9FB7B3'),
  // household
  'agarbatti': () => shadow(14) + R(14, 21, 20, 19, 1.4, '#8A5A3C') + R(28, 21, 6, 19, 0, dk('#8A5A3C', 0.2), 'opacity=".7"') + R(16.5, 26, 11, 7, 3.5, '#E9D9B5')
    + S('M18 21V8M21 21V6M24 21V9M27 21V7', '#5A3A28', 0.9) + S('M21 6c-2-2 2-3 0-5', '#B9B4AA', 0.8, 'opacity=".8"'),
  'broom': () => shadow(15) + G('rotate(28 24 26)', R(22, 3, 4, 19, 1.8, '#9C4E33') + S('M22 7h4M22 10h4M22 13h4M22 16h4', '#C77A55', 0.7) + P('M21 21h6l9 19H12z', '#CDB27A') + S('M22 23l-6 16M24 23l-3 16M24 23v16M24 23l3 16M26 23l6 16', '#B39556', 0.7)),
  'bucket': () => shadow(15) + P('M11 16h26l-2.6 21.5c-.2 1.8-1.6 3-3.4 3H17c-1.8 0-3.2-1.2-3.4-3z', '#7D9172') + P('M29 16h8l-2.6 21.5c-.2 1.8-1.6 3-3.4 3h-2.5z', '#66795C', 'opacity=".8"')
    + E(24, 16, 13, 3.4, '#5D7053') + E(24, 16.3, 11.6, 2.6, '#4C5D44') + S('M11.5 17C11 8 37 8 36.5 17', INK, 1.3) + R(13, 22, 22, 1.4, 0.7, '#97AA8B', 'opacity=".8"'),
  'camphor': () => shadow(15) + E(24, 34.4, 15.5, 4.8, '#9EA5A6') + E(24, 33.6, 14.6, 4.2, '#C5CACA') + box(12, 27, 8, 5, 3, '#F1EFE9', { top: '#FFFFFF', side: '#CFCBC1' }) + box(21, 25, 8, 5, 3, '#F1EFE9', { top: '#FFFFFF', side: '#CFCBC1' })
    + box(17, 30.5, 8, 4.6, 3, '#F1EFE9', { top: '#FFFFFF', side: '#CFCBC1' }) + box(27, 29.4, 7.6, 4.6, 3, '#F1EFE9', { top: '#FFFFFF', side: '#CFCBC1' }),
  'candle': () => shadow(9) + cyl(24, 18, 39, 5.4, '#F6F3EA', { topC: '#E6E1D5' }) + S('M24 18v-3', INK, 0.9) + P('M24 6c3 4 3 7 0 8.6-3-1.6-3-4.6 0-8.6z', '#D9A040') + P('M24 9.5c1.4 2 1.4 3.4 0 4.4-1.4-1-1.4-2.4 0-4.4z', '#F3E3B0')
    + P('M21 18.6c0 3 1 4 1 6', 'none', 'stroke="#E6E1D5" stroke-width="1.6" stroke-linecap="round"'),
  'detergent-bar': () => shadow(15) + box(10, 22, 22, 12, 7, '#E4E9DE', { top: '#F2F5EE', side: '#CDD4C5' }) + R(10, 25, 22, 6, 0, '#4F7A4A') + P('M32 25l7-4.2v6L32 31z', '#3F6239') + R(13, 27.2, 9, 1.4, 0.7, '#E4E9DE', 'opacity=".8"'),
  'detergent-powder': () => packet('#F0EEE8', C(20.5, 28, 3.2, '#FFFFFF', 'stroke="#C9D3C2" stroke-width=".8"') + C(26, 25.5, 2.4, '#FFFFFF', 'stroke="#C9D3C2" stroke-width=".8"') + C(26.5, 31, 2, '#FFFFFF', 'stroke="#C9D3C2" stroke-width=".8"'), { band: '#4F7A4A' }),
  'dishwash-bar': () => shadow(15) + box(10, 23, 22, 11, 7, '#7E9C67', { top: '#98B383', side: '#66824F' }) + S('M12.5 28.5h17', '#66824F', 1.4) + E(16, 25.5, 2, 0.8, '#B6CBA6', 'opacity=".7"'),
  'matchbox': () => shadow(15) + box(9, 24, 24, 12, 7, '#E9E1CC', { top: '#C9A35A', side: '#8E6E3A' }) + P('M9 24h24v4H9z', '#B5523B') + R(12, 29.6, 11, 1.4, 0.7, '#8E6E3A', 'opacity=".6"')
    + [[15, -20], [20, -8], [25, 6]].map(([x, a]) => G(`rotate(${a} ${x} 22)`, R(x - 0.7, 8, 1.4, 14, 0.6, '#E2C49A') + E(x, 8, 1.4, 2, '#9C3A2A'))).join(''),
  'mosquito-coil': () => shadow(17) + G('scale(1 .62) translate(0 15)', S('M24 26m-14 0a14 14 0 1 1 28 0a11 11 0 1 1-22 0a8 8 0 1 1 16 0a5 5 0 1 1-10 0a2 2 0 1 1 4 0', '#55704A', 3.2) + S('M24 26m-14 0a14 14 0 1 1 28 0', '#6E8A62', 1, 'opacity=".6"'))
    + S('M37 31c1-3 3-4 2-7', '#B9B4AA', 0.8, 'opacity=".9"') + C(37.6, 31.4, 1.1, '#C9532F'),
  'mosquito-refill': () => shadow(11) + R(15, 12, 18, 14, 3, WHITE) + R(28, 12, 5, 14, 0, WHITE_D, 'opacity=".6"') + R(19.6, 26, 8.8, 13, 2.4, '#CFE0E3', 'opacity=".9"') + R(19.6, 31, 8.8, 8, 2, '#8FB3B8') + R(23.2, 7, 1.6, 5, 0.6, '#B8963E') + R(19, 7.6, 1.6, 4.4, 0.6, '#B8963E') + R(27.4, 7.6, 1.6, 4.4, 0.6, '#B8963E'),
  'phenyl': () => bottle('#F2F0EA', '#4F7A4A', { clear: false, band: '#4F7A4A', label: '#FFFFFF' }),
  // medical
  'antacid': () => strip('#CFE3D6'),
  'paracetamol-650': () => strip('#FFFFFF'),
  'antiseptic': () => vial('#6B4A2A', '#F2F0EA', { label: '#F2F0EA' }),
  'cough-syrup': () => vial('#8A4B22', '#F2F0EA'),
  'band-aid': () => shadow(16) + G('rotate(-28 24 26)', R(7, 21, 34, 10, 5, '#D9B48F') + R(18, 21, 12, 10, 1, '#F1E3CF') + [10, 13, 35, 38].map((x) => C(x, 26, 0.5, '#B9916B')).join('')),
  'bandage': () => shadow(14) + cyl(24, 17, 34, 11, '#F7F5F0', { topC: '#ECE9E2' }) + E(24, 17, 4.4, 1.5, '#D9D5CB') + S('M14 22h20M14 26h20M14 30h20', '#E2DED5', 0.6) + P('M35 30l6 4v5l-6-3z', '#F7F5F0') + S('M35.6 31.6l4.8 3', '#E2DED5', 0.6),
  'glucose': () => packet('#EFE6CC', E(24, 27.5, 6.5, 4.6, '#FFFFFF') + S('M20 28h8M24 24v8', '#9A6A3A', 1.6), { band: '#9A6A3A' }),
  'ors': () => packet('#E8EDEA', S('M24 23c3 3.5 4.4 6 4.4 7.6a4.4 4.4 0 0 1-8.8 0c0-1.6 1.4-4.1 4.4-7.6z', '#4F6E78', 1.4, 'fill="#DCE7EA"'), { band: '#4F6E78' }),
  'pain-balm': () => jar('#C69238', '#5A3A28', { low: true }) + E(24, 25.6, 9, 2.6, '#E7C77C', 'opacity=".55"'),
  'thermometer': () => shadow(15) + G('rotate(-35 24 26)', R(20, 4, 8, 34, 4, WHITE) + R(25, 4, 3, 34, 0, WHITE_D, 'opacity=".6"') + R(21.6, 12, 4.8, 8, 1, '#8E8B83') + R(22.4, 13, 3.2, 6, 0.6, '#C9D3C2') + R(22.8, 36, 2.4, 7, 1.2, STEEL) + C(24, 25, 1.4, INK, 'opacity=".5"')),
  // personal
  'bath-soap': () => shadow(16) + E(24, 31, 15, 6.6, '#C99F72') + E(24, 28.6, 15, 6.6, '#DDB68B') + E(24, 28.4, 9.5, 3.6, 'none', 'stroke="#C99F72" stroke-width="1"') + E(20, 26.6, 3, 1, '#F0D4B2', 'opacity=".8"'),
  'coconut-oil': () => bottle('#F1EDE2', '#4F7A4A', { slim: 2, band: '#4F7A4A' }),
  'hair-oil': () => bottle('#C7A24A', '#7A4E3A', { slim: 3, tall: 1, band: '#7A4E3A' }),
  'razor': () => shadow(14) + G('rotate(-35 24 26)', R(22.6, 16, 2.8, 26, 1.4, INK) + R(16, 7, 16, 9, 2, '#4A4844') + R(17, 9.6, 14, 2.4, 0.6, STEEL) + R(17, 12.2, 14, 1, 0.4, '#E9E6DF')),
  'sanitary-pads': () => packet('#EEE9DE', P('M20 22c2-1.5 6-1.5 8 0 1 2.5 1 8.5 0 11-2 1.5-6 1.5-8 0-1-2.5-1-8.5 0-11z', '#FFFFFF', 'stroke="#C9C1B0" stroke-width=".7"'), { band: '#7D8F6E' }),
  'shampoo-sachet': () => shadow(10) + G('rotate(-10 24 26)', P('M16 10h16l1 3v24l-1 3H16l-1-3V13z', '#4E5E52') + P('M27 10h5l1 3v24l-1 3h-5z', '#3E4B42') + S('M15.4 12h17.2M15.4 38h17.2', '#6E8070', 0.7, 'stroke-dasharray="1 1"') + E(24, 25, 4.4, 6.6, '#E9E4DA', 'opacity=".9"') + E(22.4, 22.4, 1.2, 2, '#FFFFFF', 'opacity=".9"')),
  'toothbrush': () => shadow(15) + G('rotate(-35 24 26)', R(21.8, 16, 4.4, 26, 2.2, '#6B7A4F') + R(22.4, 17, 1.2, 22, 0.6, '#FFFFFF', 'opacity=".3"') + P('M21.8 17l.6-11c0-1 .8-1.6 1.6-1.6s1.6.6 1.6 1.6l.6 11z', '#6B7A4F')
    + R(16.2, 5.4, 6.4, 10.6, 1.4, '#F6F4EE') + R(16.2, 5.4, 6.4, 10.6, 1.4, 'none', 'stroke="#C9C4B9" stroke-width=".6"') + S('M16.6 7.6h5.6M16.6 9.8h5.6M16.6 12h5.6M16.6 14.2h5.6', '#C9C4B9', 0.6)),
  'toothpaste': () => shadow(17) + G('rotate(-16 24 26)', P('M9 20l4-4h19l2 2v16l-2 2H13l-4-4z', '#F6F4EE') + R(13, 16, 13, 20, 0, '#8A3B2F') + P('M32 18v16l3.2-1.6V19.6z', '#D9D5CB') + R(35, 22, 6, 8, 1.4, INK) + S('M14 26h10', '#F6F4EE', 1.3, 'opacity=".8"')),
  // snacks
  'chocolate': () => shadow(16) + G('rotate(-18 24 26)', R(8, 18, 32, 14, 1.6, '#4A2E25') + R(26, 18, 14, 14, 1, '#C9CDCD') + [10, 16.5].flatMap((x) => [19.6, 25.4].map((y) => R(x + 4, y, 5, 4.6, 0.8, '#6B4232') + R(x + 4, y, 5, 1.4, 0.5, '#7E5240'))).join('') + S('M26 18v14', '#A9AEAE', 0.8)),
  'good-day': () => packet('#B5603E', [15, 24, 33].map((x) => C(x, 27, 4.4, '#D9A766') + C(x - 1.4, 26, 0.7, '#8A5A30') + C(x + 1.2, 28.2, 0.7, '#8A5A30') + C(x + 1, 25.4, 0.5, '#8A5A30')).join(''), { wide: true, band: '#7A3A24' }),
  'parle-g': () => packet('#D9B868', [13, 21, 29].map((x) => R(x, 22, 6.6, 9, 1.2, '#E7C98A') + C(x + 1.8, 24.5, 0.4, '#B8903E') + C(x + 4.6, 24.5, 0.4, '#B8903E') + C(x + 1.8, 28.5, 0.4, '#B8903E') + C(x + 4.6, 28.5, 0.4, '#B8903E')).join('') + R(36.5, 20, 3, 13, 1.4, '#B5432F', 'opacity=".9"'), { wide: true, band: '#8A6A2E' }),
  'maggi': () => packet('#C9A23E', R(15.5, 21, 17, 13, 3, '#F0DCA6') + S('M17 24c2.5-2 3.5 2 6 0s3.5 2 6 0M17 27.5c2.5-2 3.5 2 6 0s3.5 2 6 0M17 31c2.5-2 3.5 2 6 0s3.5 2 6 0', '#D9B45E', 1.2), { band: '#8A3B2F' }),
  'mixture': () => packet('#B98A4A', R(15.5, 21, 17, 13, 5, '#F3E7CC') + [[19, 25, '#D9A84A'], [23, 24, '#C98A3A'], [27, 26, '#D9A84A'], [21, 29, '#B97D3B'], [26, 30, '#E0B862'], [29, 28.5, '#5E7E4A'], [18.6, 31, '#C98A3A']].map(([x, y, c]) => E(x, y, 1.6, 0.9, c, `transform="rotate(${x * 13} ${x} ${y})"`)).join(''), { band: '#6F4A2A' }),
  // stationery
  'eraser': () => shadow(14) + box(12, 24, 18, 10, 6, '#F4F1EA', { top: '#FFFFFF', side: '#DDD8CC' }) + R(21, 24, 9, 10, 0, '#7A5C3E') + P('M30 24l6-3.6v10L30 34z', '#5E462F'),
  'notebook': () => shadow(15) + G('rotate(-8 24 26)', R(12, 9, 24, 31, 2, '#B98A5A') + R(12, 9, 4, 31, 1, '#9C7146') + R(19, 15, 13, 7, 1, '#F2EDE2') + S('M21 18h9', '#B9B4AA', 0.8) + R(36, 10, 1.6, 29, 0.6, '#EFEBE2')),
  'pen': () => shadow(15) + G('rotate(38 24 26)', R(21.4, 8, 5.2, 28, 2.6, '#E4E0D8') + R(22.2, 18, 1.4, 16, 0.7, '#FFFFFF', 'opacity=".7"') + R(21.4, 7, 5.2, 11, 2.4, INK) + R(26, 8, 1.4, 10, 0.7, '#8E9494') + P('M21.6 36h4.8l-1.6 4.4h-1.6z', '#D3CEC4') + R(23.4, 40, 1.2, 1.8, 0.5, INK)),
  'pencil': () => shadow(15) + G('rotate(38 24 26)', R(21.4, 6, 5.2, 29, 0.6, INK) + [9, 15.5, 22, 28.5].map((y) => R(21.4, y, 5.2, 3.2, 0, '#9C3A2A')).join('') + R(24.8, 6, 1.8, 29, 0, '#000000', 'opacity=".18"') + P('M21.4 35h5.2l-2.6 6.6z', '#E2C49A') + P('M23.1 39.4l.9 2.2.9-2.2z', INK) + R(21.4, 3.4, 5.2, 3, 0.8, '#E4E0D8')),
};

/** Keys that have a picture: "art:<key>" in ss_items.icon. */
export const ART_KEYS = Object.keys(A);
const cache = new Map();
const svgOf = (k) => { if (!cache.has(k)) cache.set(k, A[k] ? A[k]() : ''); return cache.get(k); };
export const hasArt = (icon) => typeof icon === 'string' && icon.startsWith('art:') && !!A[icon.slice(4)];

/** <ItemArt icon="art:sugar" size={40} /> — a drawn picture of the item. */
export const ItemArt = memo(function ItemArt({ icon, size = 40, className = '' }) {
  const k = typeof icon === 'string' && icon.startsWith('art:') ? icon.slice(4) : icon;
  const body = svgOf(k);
  if (!body) return null;
  return <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
});
