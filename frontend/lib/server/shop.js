import 'server-only';
import { select, uuidRe } from './db';
import { BadRequest } from './http';

const COLS = 'id,slug,name,name_kn,category,owner_name,phone,landmark,landmark_kn,village,village_kn,lat,lng,opens,closes,upi_id,gst_mode,gstin,is_demo,show_prices,reminder_days,created_at';

export async function getShop(key) {
  const k = String(key || '');
  const filter = uuidRe.test(k) ? `id=eq.${k}` : `slug=eq.${encodeURIComponent(k)}`;
  const [shop] = await select(`ss_shops?${filter}&select=${COLS}`);
  if (!shop) throw new BadRequest('Shop not found');
  return shop;
}
