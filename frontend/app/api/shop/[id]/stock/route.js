import { ownShop } from '@/lib/server/owner';
import { select } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';

export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const rows = await select(`ss_stock?shop_id=eq.${shop.id}&select=qty,price,source,updated_at,item:ss_items(id,slug,name,name_kn,category,unit,icon,mrp,gst_rate,hsn)`);
  rows.sort((a, b) => a.item.category.localeCompare(b.item.category) || a.item.name.localeCompare(b.item.name));
  return json(rows);
});
