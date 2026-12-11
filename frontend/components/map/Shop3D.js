'use client';
// Little 3D places on the MapLibre map (three.js custom layer that shares the map's WebGL context).
// Only the chosen shop gets the full diorama: a detailed kirana (shelves, rolled-up shutter, glass jars on the
// counter, open sacks of grain, hanging sachet strips, Kannada signboard) inside a small village that rises
// nearest-first along the real roads: Karnataka houses built in code, plus low-poly trees, coconut palms,
// haystacks and grey-white Hallikar cattle from Quaternius (CC0, public/models/village), lit by a low sun with
// soft shadows. Every object is merged into one vertex-coloured mesh, so the whole village is a few dozen draw calls.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import maplibregl from 'maplibre-gl';

// diorama exaggeration so the scene reads on a phone (the map itself stays true to scale)
const S_MAIN = 2.9;  // the chosen shop
const S_SHOP = 2.2;  // other shops nearby that have the item
const S_VIL = 1.9;   // houses and trees
const S_PROP = 2.4;  // cattle, cart, haystacks
// Cheap phones (4 GB or less, or 4 cores or less) get a smaller village, fewer trees and no shadows, so the map
// never freezes on the phones villagers actually have.
export const LITE = typeof navigator !== 'undefined' && ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4);
const R_VIL = LITE ? 100 : 150;   // metres of village around the chosen shop
const NEEM = '#5E9CCF', INK = '#0B1F3A'; // 'has it' awning: monsoon-sky and white stripes; signboard in ocean night (Monsoon Sky theme)
const SHOP_WALLS = ['#EFE6D3', '#E9DCCB', '#DDE5DD', '#EADFD9', '#F1EEE6', '#E4E1D2'];
const GOODS = ['#C9A66B', '#B5574B', '#5E7F64', '#D8C9A8', '#8C8578', '#A9B8A0', '#C98F5E', '#6F8A9A', '#E3DCCB', '#9A6A5A'];
const HOUSE_WALLS = ['#F4F0E6', '#EFE6D6', '#DCE6EA', '#EADCD6', '#DFE8D9', '#F1E9DA', '#E9E4DA'];
const PLINTH = ['#9A6F5E', '#7E8A84', '#A58D6F', '#8A7466'];
const TILE = ['#A86E5A', '#9E6553', '#B07B66', '#A3725C'];
const DOORS = ['#6B4F3E', '#3F5B57', '#5A4636', '#4D5A6B'];

function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
function rng(seed) { let x = (seed % 2147483646) + 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
const pick = (r, a) => a[Math.floor(r() * a.length)];

// ------------------------------------------------------------------ shared materials + primitives
let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ color: '#E8F0F3', transparent: true, opacity: 0.32, roughness: 0.06, metalness: 0.1, depthWrite: false }),
    ground: new THREE.ShadowMaterial({ color: '#1C2A1E', opacity: 0.26, transparent: true, depthWrite: false }),
  };
  return MATS;
}
const PRIM = {};
const box = () => (PRIM.box ||= new THREE.BoxGeometry(1, 1, 1));
const cyl = (n = 12) => (PRIM[`c${n}`] ||= new THREE.CylinderGeometry(0.5, 0.5, 1, n));
const sph = () => (PRIM.s ||= new THREE.SphereGeometry(0.5, 14, 10));
const hip = () => (PRIM.hip ||= new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
/** Collects coloured primitives (and baked models) and merges them into one mesh: one draw call per object. */
class Parts {
  constructor() { this.list = []; }
  add(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.place(g, x, y, z, sx, sy, sz, rx, ry, rz);
    return this;
  }
  /** an already-coloured model from the kit */
  addGeo(geo, x, y, z, s = 1, ry = 0) { if (geo) this.place(geo.clone(), x, y, z, s, s, s, 0, ry, 0); return this; }
  place(g, x, y, z, sx, sy, sz, rx, ry, rz) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m); this.list.push(g);
  }
  mesh(material) {
    const m = new THREE.Mesh(mergeGeometries(this.list), material || mats().solid);
    m.castShadow = true; m.receiveShadow = true; m.userData.own = true;
    return m;
  }
}

// ------------------------------------------------------------------ the model kit (Quaternius, CC0)
const MODELS = {
  palm_1: 11, palm_2: 10, palm_3: 12, palm_4: 9.5,
  tree_umbrella_1: 8, tree_umbrella_2: 7.5, tree_neem_1: 9.5, tree_neem_2: 8.5,
  bush_1: 1.5, bush_2: 1.3, agave: 1.2,
  hay: 3.0, cart: 2.2, bench: 0.55, crate: 0.6, sacks: 0.85, sack_open: 0.8, cow: 1.55, bull: 1.7,
};
const TINT = {
  '*': { Green: '#5A7A46', DarkGreen: '#44623A', LightGreen: '#9CB86B', Wood: '#6C5545' },
  tree_umbrella_1: { Green: '#5E8143', Wood: '#79634A' }, tree_umbrella_2: { Green: '#668A47', Wood: '#79634A' },
  cow: { Main: '#DAD5CA', Main_Light: '#F1EDE5', Muzzle: '#5D4E44', Hooves: '#3C3631', Horns: '#4B4339' },
  bull: { Main: '#8E8B83', Main_Light: '#C6C2B9', Muzzle: '#3F3833', Hooves: '#3C3631', Horns: '#4B4339' },
  sacks: { Bag: '#C2AB80' }, sack_open: { Bag: '#C2AB80', Bag_Inside: '#EEE8DA' },
  hay: { Hay: '#CDB67D' }, cart: { Red: '#8E5442', Beige: '#DCD3BA', Wood: '#7A5C40', DarkWood: '#5A4330' },
  crate: { DarkWood: '#6E5439', Wood: '#8D6D4A' }, bench: { Wood: '#7B5B3D' },
};
const LEAF_VARIANT = { Green: '#668A4F', DarkGreen: '#4E6E40' };

function toFloat(a) {
  const n = a.count, s = a.itemSize, out = new Float32Array(n * s);
  for (let i = 0; i < n; i++) {
    out[i * s] = a.getX(i);
    if (s > 1) out[i * s + 1] = a.getY(i);
    if (s > 2) out[i * s + 2] = a.getZ(i);
    if (s > 3) out[i * s + 3] = a.getW(i);
  }
  return new THREE.BufferAttribute(out, s);
}

class Kit {
  constructor(raw) { this.raw = raw; this.cache = new Map(); }
  /** Model `name` baked into one vertex-coloured geometry, base at y=0, `MODELS[name]` metres tall. */
  geo(name, over = null) {
    const key = over ? `${name}${JSON.stringify(over)}` : name;
    if (this.cache.has(key)) return this.cache.get(key);
    const scene = this.raw.get(name);
    if (!scene) return null;
    const tint = { ...TINT['*'], ...(TINT[name] || {}), ...(over || {}) };
    scene.updateMatrixWorld(true);
    const parts = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', toFloat(src.attributes.position)); // quantized ints -> metres
      if (src.attributes.normal) g.setAttribute('normal', toFloat(src.attributes.normal));
      g.applyMatrix4(o.matrixWorld);
      if (!src.attributes.normal) g.computeVertexNormals();
      const name2 = o.material?.name || '';
      const c = tint[name2] ? new THREE.Color(tint[name2]) : (o.material?.color?.clone() || new THREE.Color('#888888'));
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    });
    const geo = mergeGeometries(parts);
    geo.computeBoundingBox();
    const b = geo.boundingBox, k = MODELS[name] / Math.max(0.001, b.max.y - b.min.y);
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geo.scale(k, k, k);
    geo.computeBoundingSphere();
    this.cache.set(key, geo);
    return geo;
  }
}
let kitPromise = null;
/** Starts loading the village models in the background (about 0.9 MB, once per session). */
export function loadKit() {
  if (kitPromise) return kitPromise;
  const loader = new GLTFLoader();
  kitPromise = Promise.all(Object.keys(MODELS).map((name) => loader.loadAsync(`/models/village/${name}.glb`).then((g) => [name, g.scene]).catch(() => [name, null])))
    .then((pairs) => new Kit(new Map(pairs.filter(([, s]) => s))));
  return kitPromise;
}

// ------------------------------------------------------------------ textures
function stripes(color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(255,255,255,.94)';
  for (let x = 0; x < 256; x += 64) g.fillRect(x + 32, 0, 32, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function board(title, sub, bg) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 220;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 220);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 5; g.strokeRect(14, 14, 996, 192);
  const kn = (typeof window !== 'undefined' && getComputedStyle(document.body).getPropertyValue('--font-kn').trim()) || 'sans-serif';
  g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 96;
  do { g.font = `700 ${size}px ${kn}, sans-serif`; size -= 4; } while (g.measureText(title).width > 930 && size > 40);
  g.fillText(title, 512, sub ? 92 : 112);
  if (sub) { g.font = `600 42px ${kn}, sans-serif`; g.fillStyle = 'rgba(255,255,255,.78)'; g.fillText(sub, 512, 168); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let SACHETS = null;
/** strips of shampoo / snack sachets that hang at the front of every kirana */
function sachets() {
  if (SACHETS) return SACHETS;
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const cols = [['#B8574E', '#F1E6D6'], ['#4F7A8A', '#E3ECEF'], ['#8C6A4F', '#F0E6D3'], ['#3F6F55', '#E1ECE4']];
  cols.forEach(([a, b], i) => {
    for (let y = 4, k = 0; y < 500; y += 62, k++) {
      g.fillStyle = k % 2 ? b : a;
      g.beginPath(); if (g.roundRect) g.roundRect(i * 64 + 6, y, 52, 56, 7); else g.rect(i * 64 + 6, y, 52, 56); g.fill();
      g.fillStyle = k % 2 ? a : 'rgba(255,255,255,.88)'; g.fillRect(i * 64 + 14, y + 22, 36, 9);
    }
  });
  SACHETS = new THREE.CanvasTexture(c); SACHETS.colorSpace = THREE.SRGBColorSpace;
  return SACHETS;
}

// ------------------------------------------------------------------ the kirana shop
/** One shop: stone plinth and steps, lime-washed walls, open front with stocked shelves, rolled-up shutter, a counter
 *  with glass jars and a weighing scale, striped awning on poles with sachet strips, Kannada signboard, a black water
 *  tank on the roof; for the chosen shop also open sacks of grain, a sack pile, a vegetable crate and a bench outside. */
function buildShop(shop, kit, props) {
  const h = hash(shop.id), r = rng(h);
  const W = 6.4, D = 5.4, H = 4.0, PL = 0.45, fw = W - 1.0, fh = 2.6;
  const fz = D / 2;
  const P = new Parts();
  const wall = SHOP_WALLS[h % SHOP_WALLS.length];
  // apron, plinth, steps
  P.add(box(), '#D3CEC4', 0, 0.06, fz + 2.2, W + 3.2, 0.12, 4.4);
  P.add(box(), '#B7B0A2', 0, PL / 2, 0, W + 0.6, PL, D + 0.6);
  P.add(box(), '#C3BCAF', 0, 0.15, fz + 0.55, fw, 0.3, 0.5);
  // walls with a painted lower band, roof slab, parapet, water tank
  P.add(box(), wall, 0, PL + H / 2, 0, W, H, D);
  P.add(box(), PLINTH[h % PLINTH.length], 0, PL + 0.3, 0, W + 0.02, 0.6, D + 0.02);
  P.add(box(), '#CFC7B9', 0, PL + H + 0.12, 0, W + 0.5, 0.25, D + 0.5);
  for (const [x, z, ww, dd] of [[0, -D / 2 - 0.12, W + 0.5, 0.16], [W / 2 + 0.17, 0, 0.16, D + 0.5], [-W / 2 - 0.17, 0, 0.16, D + 0.5]])
    P.add(box(), '#CFC7B9', x, PL + H + 0.5, z, ww, 0.55, dd);
  P.add(cyl(16), '#2E2E2C', W / 4, PL + H + 0.25 + 0.55, -D / 4, 1.1, 1.1, 1.1);
  P.add(cyl(16), '#3A3A38', W / 4, PL + H + 0.25 + 1.12, -D / 4, 1.16, 0.06, 1.16);
  // open front: dark recess, shelves full of goods, a tube light
  P.add(box(), '#2E2A26', 0, PL + fh / 2, fz + 0.01, fw, fh, 0.05);
  for (let row = 0; row < 3; row++) {
    const y = PL + 0.55 + row * 0.7;
    P.add(box(), '#7A6450', 0, y, fz + 0.1, fw - 0.15, 0.06, 0.36);
    let x = -fw / 2 + 0.22;
    while (x < fw / 2 - 0.3) {
      const bottle = r() < 0.3, w = bottle ? 0.18 : 0.22 + r() * 0.2, hh = bottle ? 0.36 + r() * 0.1 : 0.24 + r() * 0.26;
      const c = pick(r, GOODS);
      if (bottle) P.add(cyl(8), c, x + w / 2, y + 0.03 + hh / 2, fz + 0.12, w, hh, w);
      else P.add(box(), c, x + w / 2, y + 0.03 + hh / 2, fz + 0.13, w, hh, 0.24);
      x += w + 0.05;
    }
  }
  P.add(box(), '#FFFFFF', 0, PL + fh - 0.12, fz + 0.06, 1.5, 0.05, 0.05);
  // rolled-up shutter and its side guides
  P.add(cyl(12), '#8F8A80', 0, PL + fh + 0.2, fz + 0.12, 0.42, fw + 0.2, 0.42, 0, 0, Math.PI / 2);
  for (const x of [-fw / 2 - 0.06, fw / 2 + 0.06]) P.add(box(), '#77736B', x, PL + fh / 2, fz + 0.05, 0.1, fh, 0.12);
  // counter with a laminate top, glass jars of sweets and a weighing scale
  const cw = fw - 0.5, cz = fz + 0.42;
  P.add(box(), '#7A6450', 0, PL + 0.47, cz, cw, 0.94, 0.56);
  P.add(box(), '#ECE6DA', 0, PL + 0.97, cz, cw + 0.1, 0.06, 0.66);
  const jarX = [-cw / 2 + 0.35, -cw / 2 + 0.72, -cw / 2 + 1.09, -cw / 2 + 1.46, -cw / 2 + 1.83];
  const fills = ['#C9784F', '#D9B45A', '#7FA36A', '#B05A5A', '#E8DCC4'];
  jarX.forEach((x, i) => {
    P.add(cyl(10), fills[i], x, PL + 1.1, cz, 0.24, 0.2, 0.24);
    P.add(cyl(10), '#B9473F', x, PL + 1.32, cz, 0.3, 0.05, 0.3);
  });
  P.add(box(), '#E2DED6', cw / 2 - 0.45, PL + 1.06, cz, 0.38, 0.12, 0.32);
  P.add(cyl(14), '#B9B5AD', cw / 2 - 0.45, PL + 1.14, cz, 0.36, 0.02, 0.36);
  // awning poles
  const ya = PL + fh + 0.45, drop = 0.62, out = 1.85;
  for (const x of [-W / 2 - 0.05, W / 2 + 0.05]) P.add(cyl(6), '#6F6A62', x, (ya - drop) / 2, fz + out, 0.08, ya - drop, 0.08);
  // outside the chosen shop: sacks of rice, toor dal and ragi, a sack pile, a crate of onions and tomatoes, a bench
  if (props && kit) {
    ['#EFEADF', '#D4A94C', '#8E5644'].forEach((fill, i) => P.addGeo(kit.geo('sack_open', { Bag_Inside: fill }), -W / 2 + 0.55 + i * 0.78, 0.12, fz + 1.25, 1, r() * 0.6));
    P.addGeo(kit.geo('sacks'), -W / 2 - 1.05, PL, fz - 0.6, 1.15, 0.5);
    P.addGeo(kit.geo('crate'), W / 2 - 0.65, 0.12, fz + 1.25, 1, 0.1);
    for (let i = 0; i < 7; i++) P.add(sph(), i % 2 ? '#B5654F' : '#C8463E', W / 2 - 0.85 + (i % 4) * 0.13, 0.12 + 0.58, fz + 1.18 + Math.floor(i / 4) * 0.14, 0.16, 0.14, 0.16);
    P.addGeo(kit.geo('bench'), W / 2 + 1.1, 0.12, fz + 0.6, 1.1, Math.PI / 2);
  }
  const g = new THREE.Group();
  g.add(P.mesh());
  // glass of the jars
  const jars = new Parts();
  for (const x of jarX) jars.add(cyl(12), '#FFFFFF', x, PL + 1.16, cz, 0.3, 0.32, 0.3);
  const glass = jars.mesh(mats().glass); glass.castShadow = false; glass.receiveShadow = false; g.add(glass);
  // striped awning + front flap, sloping out over the step
  const tex = stripes(shop.has ? NEEM : '#6E6A62');
  const plain = new THREE.MeshStandardMaterial({ color: '#C9C2B4', roughness: 0.9 });
  const cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  const tilt = Math.atan2(drop, out);
  const aw = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.05, Math.hypot(out, drop) + 0.1), [plain, plain, cloth, cloth, plain, plain]);
  aw.position.set(0, ya - drop / 2, fz + out / 2); aw.rotation.x = tilt; aw.castShadow = true; g.add(aw);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.34, 0.03), [plain, plain, plain, plain, cloth, cloth]);
  flap.position.set(0, ya - drop - 0.17, fz + out + 0.02); flap.castShadow = true; g.add(flap);
  // sachet strips hanging from the awning
  const strips = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const p = new THREE.PlaneGeometry(0.26, 1.25);
    const col = i % 4, uv = p.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (col + uv.getX(k)) / 4);
    p.rotateY((r() - 0.5) * 0.5);
    p.translate(-W / 2 + 0.35 + i * ((W - 0.7) / (n - 1)), ya - drop - 0.34 - 0.62, fz + out - 0.12);
    strips.push(p);
  }
  const sm = new THREE.Mesh(mergeGeometries(strips), new THREE.MeshStandardMaterial({ map: sachets(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 }));
  sm.castShadow = true; g.add(sm);
  // signboard on the facade above the awning
  const btex = board(shop.title, shop.sub, INK);
  const inkM = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.7 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 1.0, 0.14), [inkM, inkM, inkM, inkM, new THREE.MeshStandardMaterial({ map: btex, roughness: 0.6 }), inkM]);
  sign.position.set(0, PL + H - 0.42, fz + 0.1); sign.castShadow = true; g.add(sign);
  g.userData.height = PL + H + 1.7;
  g.userData.dispose = [tex, btex, plain, cloth, inkM, sign.material[4], sm.material, aw.geometry, flap.geometry, sign.geometry, sm.geometry];
  return g;
}

// ------------------------------------------------------------------ the village around the chosen shop
/** Karnataka house: lime-washed walls on a painted plinth; either a Mangalore-tile hip roof with a verandah on two
 *  pillars, a jagali and a tulasi katte, or a flat RCC roof with a stair room and the black water tank. */
function house(r) {
  const P = new Parts();
  const w = 6 + r() * 3, d = 6 + r() * 2.5, h = 3 + r() * 0.5;
  const wall = pick(r, HOUSE_WALLS), trim = '#F7F4EC';
  P.add(box(), pick(r, PLINTH), 0, 0.27, 0, w + 0.2, 0.55, d + 0.2);
  P.add(box(), wall, 0, 0.55 + h / 2, 0, w, h, d);
  const top = 0.55 + h;
  let height = top;
  if (r() < 0.62) {
    const tile = pick(r, TILE), rh = 2 + r() * 0.5, vd = 2.2;
    P.add(hip(), tile, 0, top + rh / 2, 0, w + 1.4, rh, d + 1.4);
    height = top + rh;
    P.add(box(), tile, 0, top - 0.5, d / 2 + vd / 2, w + 0.6, 0.12, vd + 0.4, 0.28);
    for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) P.add(cyl(8), trim, x, 0.55 + (h - 0.5) / 2, d / 2 + vd - 0.2, 0.26, h - 0.5, 0.26);
    P.add(box(), '#CFC6B6', 0, 0.15, d / 2 + vd / 2, w + 0.2, 0.3, vd);
    if (r() < 0.6) {
      P.add(box(), '#EDE7DA', w / 2 - 1.4, 0.75, d / 2 + 1.1, 0.7, 0.9, 0.7);
      P.add(sph(), '#5E8A4C', w / 2 - 1.4, 1.35, d / 2 + 1.1, 0.62, 0.5, 0.62);
    }
  } else {
    P.add(box(), '#D7D1C5', 0, top + 0.15, 0, w + 0.3, 0.3, d + 0.3);
    for (const [x, z, ww, dd] of [[0, d / 2, w + 0.3, 0.15], [0, -d / 2, w + 0.3, 0.15], [w / 2, 0, 0.15, d + 0.3], [-w / 2, 0, 0.15, d + 0.3]])
      P.add(box(), wall, x, top + 0.6, z, ww, 0.6, dd);
    if (r() < 0.7) P.add(box(), wall, -w / 4, top + 1.35, -d / 4, 2.2, 2.1, 2.4);
    P.add(cyl(14), '#2F2F2D', w / 4, top + 0.9, -d / 5, 1.24, 1.15, 1.24);
    height = top + 2.4;
  }
  P.add(box(), trim, -w / 5, 0.55 + 1.1, d / 2 + 0.03, 1.2, 2.2, 0.08);
  P.add(box(), pick(r, DOORS), -w / 5, 0.55 + 1.02, d / 2 + 0.07, 0.95, 2, 0.08);
  for (const x of [w / 5 + 0.2, w / 2.6]) if (x < w / 2 - 0.6) {
    P.add(box(), trim, x, 0.55 + 1.75, d / 2 + 0.03, 1.05, 1.05, 0.08);
    P.add(box(), '#41505A', x, 0.55 + 1.75, d / 2 + 0.07, 0.85, 0.85, 0.08);
  }
  if (r() < 0.4) { // walled backyard behind the house
    const wm = '#E6E0D3', by = 4.5;
    P.add(box(), wm, 0, 0.45, -d / 2 - by, w + 0.4, 0.9, 0.22);
    for (const x of [-w / 2 - 0.1, w / 2 + 0.1]) P.add(box(), wm, x, 0.45, -d / 2 - by / 2, 0.22, 0.9, by);
  }
  const m = P.mesh(); m.userData.h = height;
  return m;
}

const TREES = { palm: ['palm_1', 'palm_2', 'palm_3', 'palm_4'], shade: ['tree_umbrella_1', 'tree_umbrella_2'], neem: ['tree_neem_2', 'tree_neem_2', 'tree_neem_1'], bush: ['bush_1', 'bush_2', 'agave'] };
function modelMesh(kit, name, over) {
  const g = kit.geo(name, over);
  if (!g) return null;
  const m = new THREE.Mesh(g, mats().solid);
  m.castShadow = true;
  return m;
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L));
  return [Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz), Math.atan2(dx, dz), t];
};

/** Houses in rows facing the roads, avenue trees along them, coconut groves and shade trees in the open,
 *  haystacks by the houses, cattle on the road edge and a vegetable cart by the shop. Towns (where OSM has the real
 *  buildings, which rise on their own) only get the trees, kept clear of the building footprints. */
function buildVillage(kit, { segs, boxes, seed, bearing, others = [] }) {
  const r = rng(seed);
  const town = boxes.length >= 8;
  const group = new THREE.Group();
  const placed = [{ x: 0, z: 0, rad: 22 }, ...others.map(([x, z]) => ({ x, z, rad: 14 }))]; // the shop, and nearby shops' models
  const free = (x, z, rad, from = 0) => placed.slice(from).every((q) => Math.hypot(q.x - x, q.z - z) >= q.rad + rad);
  const road = (x, z) => { let best = [1e9, 0, 0, null]; for (const s of segs) { const q = segDist([x, z], s[0], s[1]); if (q[0] < best[0]) best = [...q, s]; } return best; };
  const inside = (x, z, pad) => boxes.some((b) => x > b[0] - pad && x < b[2] + pad && z > b[1] - pad && z < b[3] + pad);
  const add = (o, x, z, s, ry, delay) => {
    if (!o) return;
    o.position.set(x, 0, z); o.rotation.y = ry;
    o.userData.s = s; o.userData.delay = delay ?? 220 + Math.hypot(x, z) * 5.5;
    o.scale.set(s, 0.0001, s);
    group.add(o);
  };
  // no road mapped here: assume a lane in front of the shop, across the view
  if (!segs.length) {
    const b = (bearing * Math.PI) / 180, cx = -Math.sin(b) * 16, cz = Math.cos(b) * 16, ux = Math.cos(b), uz = Math.sin(b);
    segs = [[[cx - ux * 400, cz - uz * 400], [cx + ux * 400, cz + uz * 400]]];
  }

  // 1) houses in rows, front door to the road
  if (!town) {
    const cand = [];
    for (const [a, b] of segs) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 4) continue;
      const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
      for (let t = r() * 8; t < L; t += 15 + r() * 7) for (const side of [-1, 1]) {
        const off = 12.5 + r() * 2.5;
        const x = a[0] + ux * t + nx * off * side, z = a[1] + uz * t + nz * off * side, d = Math.hypot(x, z);
        if (d > R_VIL - 8 || d < 27) continue;
        cand.push({ x, z, d, ry: Math.atan2(-nx * side, -nz * side), off });
      }
    }
    cand.sort((p, q) => p.d - q.d);
    let n = 0;
    for (const c of cand) {
      if (n >= 22) break;
      if (r() < 0.2 || road(c.x, c.z)[0] < c.off - 1.2 || !free(c.x, c.z, 10)) continue;
      add(house(r), c.x, c.z, S_VIL, c.ry);
      placed.push({ x: c.x, z: c.z, rad: 10 }); n++;
      // a haystack in some backyards
      if (n % 5 === 2) {
        const bx = c.x - Math.sin(c.ry) * 17, bz = c.z - Math.cos(c.ry) * 17;
        if (free(bx, bz, 4) && road(bx, bz)[0] > 8) { add(modelMesh(kit, 'hay'), bx, bz, S_PROP * (0.9 + r() * 0.2), r() * 6); placed.push({ x: bx, z: bz, rad: 4 }); }
      }
    }
  }

  // 2) trees, nearest first: avenue trees by the roads, coconut groves, neem and shade trees in the open.
  //    Nothing tall stands between the camera and the shop (a 25 m palm 40 m in front would hide its front).
  const bv = (bearing * Math.PI) / 180, vx = -Math.sin(bv), vz = Math.cos(bv); // ground direction toward the camera
  const sight = (x, z, rad) => { const along = x * vx + z * vz; return along > -6 && along < 64 && Math.abs(x * vz - z * vx) < 15 + along * 0.18 + rad; };
  const g0 = (seed % 997) / 97, g1 = (seed % 991) / 89;
  const spots = [];
  for (let gx = -R_VIL; gx <= R_VIL; gx += 9) for (let gz = -R_VIL; gz <= R_VIL; gz += 9) {
    const x = gx + (r() - 0.5) * 6, z = gz + (r() - 0.5) * 6, d = Math.hypot(x, z);
    if (d <= R_VIL && d >= 20) spots.push({ x, z, d });
  }
  spots.sort((p, q) => p.d - q.d);
  let trees = 0, bushes = 0;
  for (const { x, z, d } of spots) {
    if (trees >= (LITE ? 16 : 42)) break;
    const rd = road(x, z)[0];
    if (rd < 6.5 || (town && inside(x, z, 4))) continue;
    const grove = Math.sin(x * 0.045 + g0) * Math.cos(z * 0.04 + g1) > 0.42;
    const keep = grove ? 0.72 : rd < 11 ? 0.4 : Math.max(0.12, 0.28 - (d / R_VIL) * 0.12);
    if (r() > keep) {
      if (bushes < 16 && r() < 0.14 && free(x, z, 2)) { add(modelMesh(kit, pick(r, TREES.bush)), x, z, S_VIL * (0.8 + r() * 0.5), r() * 6); placed.push({ x, z, rad: 2 }); bushes++; }
      continue;
    }
    const kind = grove ? 'palm' : rd < 11 ? 'shade' : pick(r, ['shade', 'neem', 'neem', 'palm']);
    const rad = kind === 'palm' ? 3.4 : 6.2;
    if (!free(x, z, rad) || sight(x, z, rad)) continue;
    add(modelMesh(kit, pick(r, TREES[kind]), r() < 0.5 ? LEAF_VARIANT : null), x, z, S_VIL * (0.82 + r() * 0.36), r() * Math.PI * 2);
    placed.push({ x, z, rad }); trees++;
  }

  // 3) cattle resting on the road edge, and a vegetable cart near the shop
  let cattle = 0;
  for (let i = 0; i < 40 && cattle < (town ? 1 : 3); i++) {
    const a = r() * Math.PI * 2, dd = 34 + r() * 70;
    const [rd, ang, , s] = road(Math.sin(a) * dd, Math.cos(a) * dd);
    if (!s || rd > 40) continue;
    const t = r(), side = r() < 0.5 ? -1 : 1;
    const dx = s[1][0] - s[0][0], dz = s[1][1] - s[0][1], L = Math.hypot(dx, dz) || 1;
    const x = s[0][0] + dx * t + (-dz / L) * 5.5 * side, z = s[0][1] + dz * t + (dx / L) * 5.5 * side;
    const d = Math.hypot(x, z);
    if (d < 26 || d > R_VIL - 10 || !free(x, z, 3.5)) continue;
    add(modelMesh(kit, r() < 0.6 ? 'cow' : 'bull'), x, z, S_PROP, ang + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.5);
    placed.push({ x, z, rad: 3.5 }); cattle++;
  }
  const [rd0, ang0, t0, s0] = road(0, 0);
  if (s0 && rd0 < 45) {
    const dx = s0[1][0] - s0[0][0], dz = s0[1][1] - s0[0][1], L = Math.hypot(dx, dz) || 1;
    const px = s0[0][0] + dx * t0, pz = s0[0][1] + dz * t0;
    const side = Math.sign((-dz / L) * -px + (dx / L) * -pz) || 1; // the shop's side of the road
    const x = px + (dx / L) * 14 + (-dz / L) * 4.5 * side, z = pz + (dz / L) * 14 + (dx / L) * 4.5 * side;
    if (Math.hypot(x, z) > 15 && free(x, z, 3, 1)) { add(modelMesh(kit, 'cart'), x, z, S_PROP, ang0, 520); placed.push({ x, z, rad: 3 }); }
  }
  return group;
}

/**
 * createShop3D() → { layer, set(list, bearing), heightOf(id), setVillage(center, roads, buildings), clear() }
 * list: [{ id, lat, lng, title, sub, has, main }]
 */
export function createShop3D() {
  let map, renderer, camera, scene, origin, unit, sun, ground, kit = null;
  const items = new Map(); // id -> { group, t0, delay, main, key, lite }
  const villages = new Set(); // { group, t0, leaving }
  let pending = null; // village asked for before the models arrived
  let bearing = 0, shadowDirty = true;
  const focus = new THREE.Vector3();

  const toLocal = (lng, lat) => { const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0); return [(m.x - origin.x) / unit, (m.y - origin.y) / unit]; };

  /** low sun from the viewer's front-left, so shop fronts are lit and shadows fall back and to the right */
  function aimSun() {
    if (!sun) return;
    const b = (bearing * Math.PI) / 180, ox = -80, oz = 70;
    sun.position.set(focus.x + ox * Math.cos(b) - oz * Math.sin(b), 160, focus.z + ox * Math.sin(b) + oz * Math.cos(b));
    sun.target.position.copy(focus); sun.target.updateMatrixWorld();
    ground.position.set(focus.x, 0.04, focus.z);
    shadowDirty = true;
  }
  function dispose(o) {
    o.traverse((x) => { if (x.userData?.own) x.geometry?.dispose(); });
    for (const d of o.userData.dispose || []) d.dispose?.();
  }

  const layer = {
    id: 'ss-shops-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      map = m;
      camera = new THREE.Camera();
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8b8, 1.85));
      sun = new THREE.DirectionalLight(0xfff2de, 2.3);
      sun.castShadow = !LITE;
      sun.shadow.mapSize.set(LITE ? 512 : 1024, LITE ? 512 : 1024);
      Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 20, far: 520 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.35;
      scene.add(sun, sun.target);
      ground = new THREE.Mesh(new THREE.CircleGeometry(R_VIL + 45, 72).rotateX(-Math.PI / 2), mats().ground);
      ground.receiveShadow = true; ground.renderOrder = -1; scene.add(ground);
      const c = map.getCenter();
      origin = maplibregl.MercatorCoordinate.fromLngLat([c.lng, c.lat], 0);
      unit = origin.meterInMercatorCoordinateUnits();
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !LITE;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      loadKit().then((k) => {
        kit = k;
        for (const it of items.values()) if (it.lite && !it.leaving) { const s = it.spec; items.delete(it.id); scene.remove(it.group); dispose(it.group); add(s, 0, performance.now(), bearing); }
        if (pending) { const p = pending; pending = null; makeVillage(p); }
        map?.triggerRepaint();
      });
    },
    render(gl, arg) {
      if (!items.size && !villages.size) return;
      const raw = arg?.defaultProjectionData?.mainMatrix || arg;
      const now = performance.now();
      let moving = false;
      for (const v of villages) {
        if (v.leaving) {
          const k = Math.max(0.0001, 1 - (now - v.t0) / 260);
          for (const o of v.group.children) o.scale.y = (o.userData.s || 1) * k;
          if (now - v.t0 < 260) moving = true; else { scene.remove(v.group); dispose(v.group); villages.delete(v); }
          continue;
        }
        for (const o of v.group.children) {
          const t = Math.max(0, Math.min(1, (now - v.t0 - o.userData.delay) / 560));
          const k = t >= 1 ? 1 : Math.max(0.0001, 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)); // ease-out-back
          o.scale.y = (o.userData.s || 1) * k;
          if (t < 1) moving = true;
        }
      }
      for (const it of items.values()) {
        const t = Math.max(0, (now - it.t0 - it.delay) / 650);
        const k = it.leaving ? Math.max(0, 1 - (now - it.t0) / 300) : t >= 1 ? 1 : 1 - Math.cos(t * Math.PI * 1.5) * Math.exp(-t * 4.2);
        const s = it.main ? S_MAIN : S_SHOP;
        it.group.scale.set(s * Math.min(1, k * 1.4 || 0.0001), s * Math.max(0.0001, k), s * Math.min(1, k * 1.4 || 0.0001));
        if ((!it.leaving && t < 1) || (it.leaving && k > 0)) moving = true;
        if (it.leaving && k <= 0) { scene.remove(it.group); dispose(it.group); items.delete(it.id); }
      }
      ground.visible = villages.size > 0 || items.size > 0;
      const M = new THREE.Matrix4().fromArray(raw);
      const L = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z)
        .scale(new THREE.Vector3(unit, -unit, unit))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      camera.projectionMatrix = M.multiply(L);
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      // shadows are drawn once things stop moving, never every frame while they rise (that froze cheap phones)
      if (moving) shadowDirty = true;
      else if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
      renderer.render(scene, camera);
      if (moving || shadowDirty) map.triggerRepaint();
    },
  };

  function add(s, i, now, b) {
    const lite = !kit && s.main;
    const group = buildShop(s, kit, s.main);
    group.rotation.y = -b * Math.PI / 180; // shop front toward the viewer
    const [x, z] = toLocal(s.lng, s.lat);
    group.position.set(x, 0, z);
    const it = { id: s.id, group, t0: now, delay: s.main ? 0 : 120 + i * 140, main: s.main, key: `${s.title}|${s.has}|${s.main}`, lite, spec: s };
    scene.add(group); items.set(s.id, it);
    if (s.main) { focus.set(x, 0, z); aimSun(); }
  }

  function set(list, b = 0) {
    if (!scene) return;
    bearing = b;
    const want = new Map(list.map((s) => [s.id, s]));
    const now = performance.now();
    for (const it of items.values()) if (!want.has(it.id) && !it.leaving) { it.leaving = true; it.t0 = now; }
    let i = 0;
    for (const s of list) {
      const old = items.get(s.id);
      if (old && !old.leaving && old.key === `${s.title}|${s.has}|${s.main}`) continue;
      if (old) { scene.remove(old.group); dispose(old.group); items.delete(s.id); }
      add(s, i++, now, b);
    }
    shadowDirty = true;
    map?.triggerRepaint();
  }

  function makeVillage({ center, roads, buildings, others = [] }) {
    const [cx, cz] = toLocal(center.lng, center.lat);
    const rel = ([lng, lat]) => { const [x, z] = toLocal(lng, lat); return [x - cx, z - cz]; };
    const segs = [];
    for (const line of roads) { const pts = line.map(rel); for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]); }
    const boxes = buildings.map((ring) => {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of ring) { const [x, z] = rel(p); x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      return [x0, z0, x1, z1];
    });
    const group = buildVillage(kit, { segs, boxes, seed: hash(`${center.lat.toFixed(5)},${center.lng.toFixed(5)}`), bearing, others: others.map(rel) });
    group.position.set(cx, 0, cz);
    scene.add(group);
    villages.add({ group, t0: performance.now(), leaving: false });
    focus.set(cx, 0, cz); aimSun();
    map?.triggerRepaint();
  }

  /** A small village around the shop. roads: [[lng,lat],...][] line strings from the map; buildings: OSM footprint rings. */
  function setVillage(center, roads = [], buildings = [], b = bearing, others = []) {
    if (!scene) return;
    bearing = b;
    const now = performance.now();
    for (const v of villages) if (!v.leaving) { v.leaving = true; v.t0 = now; }
    pending = null;
    if (center) { if (kit) makeVillage({ center, roads, buildings, others }); else pending = { center, roads, buildings, others }; }
    map?.triggerRepaint();
  }

  /** Height (metres, after exaggeration) of the model at a shop, so its label can float above it. */
  const heightOf = (id) => { const it = items.get(id); return it && !it.leaving ? it.group.userData.height * (it.main ? S_MAIN : S_SHOP) : 0; };

  return { layer, set, heightOf, setVillage, clear: () => { set([]); setVillage(null); } };
}
