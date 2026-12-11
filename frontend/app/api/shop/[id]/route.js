import { ownShop } from '@/lib/server/owner';
import { update } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route, need } from '@/lib/server/http';

export const GET = route(async (req, { params }) => json(await ownShop(req, params.id)));

// PATCH /api/shop/:id -> profile settings (GST mode, GSTIN, UPI, landmark, hours)
const EDITABLE = ['name', 'name_kn', 'owner_name', 'phone', 'landmark', 'landmark_kn', 'opens', 'closes', 'upi_id', 'gst_mode', 'gstin', 'show_prices', 'reminder_days'];
export const PATCH = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const b = await req.json();
  const patch = Object.fromEntries(Object.entries(b).filter(([k]) => EDITABLE.includes(k)));
  if (patch.gst_mode) need(['none', 'composition', 'regular'].includes(patch.gst_mode), 'bad GST mode');
  if (patch.gstin) need(/^[0-9]{2}[A-Z0-9]{13}$/.test(patch.gstin.toUpperCase()), 'GSTIN must be 15 characters');
  if (patch.gst_mode === 'regular') need(patch.gstin || shop.gstin, 'A GST-registered shop needs its GSTIN');
  if ('show_prices' in patch) patch.show_prices = Boolean(patch.show_prices);
  if ('reminder_days' in patch) need([3, 7, 15, 30].includes(Number(patch.reminder_days)), 'Reminder gap must be 3, 7, 15 or 30 days');
  if (patch.upi_id) need(/^[\w.\-]{2,}@[\w]{2,}$/.test(patch.upi_id), 'UPI ID looks wrong (name@bank)');
  const [row] = await update(`ss_shops?id=eq.${shop.id}`, patch);
  return json(row);
});
