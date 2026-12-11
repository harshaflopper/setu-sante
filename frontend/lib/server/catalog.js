import 'server-only';
import { select } from './db';

let cache = { at: 0, items: [] };

export function invalidateCatalog() { cache = { at: 0, items: [] }; }

export async function catalog() {
  if (Date.now() - cache.at < 5 * 60 * 1000 && cache.items.length) return cache.items;
  const items = await select('ss_items?select=id,slug,name,name_kn,aliases,category,unit,hsn,gst_rate,mrp,icon,brand,size&order=name');
  cache = { at: Date.now(), items };
  return items;
}

/** One line per item for AI prompts: slug | English | Kannada | aliases | unit */
export function catalogPrompt(items) {
  return items.map((i) => `${i.slug} | ${i.name} | ${i.name_kn || ''} | ${(i.aliases || []).join(', ')} | ${i.unit}`).join('\n');
}

export async function itemsBySlug() {
  const items = await catalog();
  return Object.fromEntries(items.map((i) => [i.slug, i]));
}
