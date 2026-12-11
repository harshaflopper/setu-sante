import 'server-only';
import { select } from './db';

// Items a shop sells by weight (per_kg set on ss_stock): item_id -> { per_kg, piece_kg }.
export async function weighed(shopId) {
  const rows = await select(`ss_stock?shop_id=eq.${shopId}&per_kg=not.is.null&select=item_id,per_kg,piece_kg`);
  return Object.fromEntries(rows.map((r) => [r.item_id, { per_kg: Number(r.per_kg), piece_kg: r.piece_kg == null ? null : Number(r.piece_kg) }]));
}

/** For one item across shops: shop_id -> { per_kg, piece_kg }. */
export async function weighedAcross(itemId) {
  const rows = await select(`ss_stock?item_id=eq.${itemId}&per_kg=not.is.null&select=shop_id,per_kg,piece_kg`);
  return Object.fromEntries(rows.map((r) => [r.shop_id, { per_kg: Number(r.per_kg), piece_kg: r.piece_kg == null ? null : Number(r.piece_kg) }]));
}
