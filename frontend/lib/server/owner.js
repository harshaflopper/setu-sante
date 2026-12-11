import 'server-only';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { select, insert, update, uuidRe } from './db';
import { getShop } from './shop';
import { BadRequest } from './http';

// Who may run a shop. Every phone that runs a shop holds a secret key (sent as the x-shop-key header); the server keeps
// only its hash. The first phone to open a shop that nobody runs yet gets the key and a 4-digit shop code; another phone
// joins by typing that code (5 wrong tries lock it for 15 minutes). The owner can make a new code from Shop details.

const PEPPER = process.env.SS_SERVER_KEY || '';
export const sha = (s) => createHash('sha256').update(`${PEPPER}:${s}`).digest('hex');

export class NotOwner extends Error {
  constructor(msg = 'This phone is not linked to this shop', code = 'need_code') { super(msg); this.status = 401; this.code = code; }
}

async function shopRow(key) {
  const k = String(key || '');
  const f = uuidRe.test(k) ? `id=eq.${k}` : `slug=eq.${encodeURIComponent(k)}`;
  const [s] = await select(`ss_shops?${f}&select=id,slug,name,name_kn,code_hash,code_fails,code_locked_until`);
  if (!s) throw new BadRequest('Shop not found');
  return s;
}

/** Throws NotOwner unless the request carries a key for this shop. Returns the shop id. */
export async function owns(req, shopKey) {
  const key = req.headers.get('x-shop-key') || '';
  if (key.length < 20) throw new NotOwner();
  const s = await shopRow(shopKey);
  const [row] = await select(`ss_shop_keys?key_hash=eq.${sha(key)}&shop_id=eq.${s.id}&select=id`);
  if (!row) throw new NotOwner();
  return s.id;
}

/** getShop() for the shop's own screens: the full record, only for a phone linked to it. */
export async function ownShop(req, shopKey) {
  const id = await owns(req, shopKey);
  return getShop(id);
}

export const newCode = () => String(randomInt(0, 10000)).padStart(4, '0');
export async function addKey(shopId, device) {
  const key = randomBytes(24).toString('base64url');
  await insert('ss_shop_keys', [{ shop_id: shopId, key_hash: sha(key), device: device ? String(device).slice(0, 80) : null }], { returning: false });
  return key;
}

/** Link this phone to a shop. Nobody runs it yet: it is yours, with a fresh code. Otherwise the 4-digit code is needed. */
export async function claim(shopKey, { code, device } = {}) {
  const s = await shopRow(shopKey);
  const keys = await select(`ss_shop_keys?shop_id=eq.${s.id}&select=id&limit=1`);
  if (!keys.length && !s.code_hash) {
    const c = newCode();
    await update(`ss_shops?id=eq.${s.id}`, { code_hash: sha(`${s.id}:${c}`), code_fails: 0, code_locked_until: null });
    return { shop_id: s.id, slug: s.slug, key: await addKey(s.id, device), code: c, first: true };
  }
  if (s.code_locked_until && new Date(s.code_locked_until) > new Date()) throw new NotOwner('Too many wrong codes. Try again in 15 minutes.', 'locked');
  const given = String(code || '').replace(/\D/g, '');
  if (given.length !== 4) throw new NotOwner('Type the 4-digit shop code', 'need_code');
  const a = Buffer.from(sha(`${s.id}:${given}`)), b = Buffer.from(s.code_hash || '');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    const fails = (s.code_fails || 0) + 1;
    await update(`ss_shops?id=eq.${s.id}`, fails >= 5 ? { code_fails: 0, code_locked_until: new Date(Date.now() + 15 * 60e3).toISOString() } : { code_fails: fails });
    throw new NotOwner(fails >= 5 ? 'Too many wrong codes. Try again in 15 minutes.' : 'Wrong code', fails >= 5 ? 'locked' : 'wrong_code');
  }
  await update(`ss_shops?id=eq.${s.id}`, { code_fails: 0, code_locked_until: null });
  return { shop_id: s.id, slug: s.slug, key: await addKey(s.id, device) };
}

/** A new 4-digit code for adding another phone (the old one stops working). */
export async function rotateCode(shopId) {
  const c = newCode();
  await update(`ss_shops?id=eq.${shopId}`, { code_hash: sha(`${shopId}:${c}`), code_fails: 0, code_locked_until: null });
  return c;
}

/** For seeding: set a known code on a shop without linking any phone. */
export async function setCode(shopId, c) {
  await update(`ss_shops?id=eq.${shopId}`, { code_hash: sha(`${shopId}:${c}`), code_fails: 0, code_locked_until: null });
}
