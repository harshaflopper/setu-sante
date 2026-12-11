import { ownShop } from '@/lib/server/owner';
import { rpc, select } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';
import { catalog } from '@/lib/server/catalog';
import { sellsCategory } from '@/lib/places';

// Everything the shopkeeper's home screen needs in one call
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const [today, demand, flags, reservations, sales] = await Promise.all([
    rpc('ss_shop_today', { p_shop: shop.id }),
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
    rpc('ss_stock_flags', { p_shop: shop.id }),
    select(`ss_reservations?shop_id=eq.${shop.id}&status=in.(pending,accepted)&order=created_at.desc&limit=20&select=id,qty,status,customer_name,created_at,expires_at,item:ss_items(id,name,name_kn,icon,unit)`),
    select(`ss_sales?shop_id=eq.${shop.id}&order=created_at.desc&limit=12&select=id,bill_no,total,payment_mode,source,customer_name,doc_type,created_at`),
  ]);
  // only show demand for things this kind of shop sells (a kirana does not need pipe-elbow searches)
  const cat = Object.fromEntries((await catalog()).map((i) => [i.id, i.category]));
  const relevant = demand.filter((d) => Number(d.have_qty) > 0 || sellsCategory(shop.category, cat[d.item_id]));
  return json({ shop, today, demand: relevant, flags, reservations, sales });
});
