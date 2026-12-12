import { ownShop } from '@/lib/server/owner';
import { getPaper } from '@/lib/server/paper';
import { json, route } from '@/lib/server/http';
import { AGENTS, shopToken } from '@/lib/server/voice';
export const maxDuration = 60;

// GET /api/shop/:id/voice[?mode=news] -> what the phone needs to start a voice call with the shop's agent:
// the agent id, a 45-minute token that lets the agent read this shop only, and (news) today's bulletin to read out.
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const news = req.nextUrl.searchParams.get('mode') === 'news';
  let bulletin = '', analysis = '';
  if (news) {
    const paper = await getPaper(shop).catch(() => null);
    bulletin = paper?.words?.bulletin_kn || '';
    analysis = paper?.facts ? analysisText(paper.facts) : '';
  }
  return json({
    agent_id: news ? AGENTS.news : AGENTS.helper,
    vars: {
      shop_token: shopToken(shop.id),
      shop_name: shop.name_kn || shop.name,
      owner_name: shop.owner_name || '',
      ...(news ? { bulletin: bulletin || `ನಮಸ್ಕಾರ, ${shop.name_kn || shop.name}. ಇಂದಿನ ಸುದ್ದಿ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ.`, analysis: analysis || 'No analysis yet.' } : {}),
    },
  });
});

// The newspaper's full analysis as plain lines, so the news agent can discuss any part of it on the call.
function analysisText(f) {
  const nm = (x) => x.name_kn ? `${x.name_kn} (${x.name})` : x.name;
  const r = (v) => `Rs ${Math.round(Number(v) || 0)}`;
  const L = [];
  const nh = f.area?.not_here || [];
  if (nh.length) L.push('PREDICTIVE - searched within 5 km this week but NOT in this shop: ' + nh.map((x) => `${nm(x)}: ${x.people} people${x.nowhere ? ', no shop nearby had it' : ', found at another shop'}`).join('; '));
  if (f.running_out?.length) L.push('PREDICTIVE - running out: ' + f.running_out.map((x) => `${nm(x)}: ${x.qty} ${x.unit} left, finishes in ${Math.round(x.days_left)} days, bring ${x.bring} ${x.unit} for one week`).join('; '));
  if (f.season) L.push(`PREDICTIVE - season: ${f.season.en}. Tip: ${f.season.tip_en}`);
  const w = f.week;
  if (w?.bills) {
    L.push(`DESCRIPTIVE - this week: ${r(w.total)} from ${w.bills} bills. Best day ${w.best_day?.day} (${r(w.best_day?.total)}). Cash ${r(w.modes.cash)}, UPI ${r(w.modes.upi)}, udhaar ${r(w.modes.khata)}.`);
    L.push('DESCRIPTIVE - best sellers: ' + w.top.map((x, i) => `${i + 1}. ${nm(x)} ${x.qty} ${x.unit}, ${r(x.amount)}`).join('; '));
    if (w.slow.length) L.push('DESCRIPTIVE - hardly selling: ' + w.slow.map((x) => `${nm(x)} sold ${x.sold}, ${x.qty} left`).join('; '));
  }
  if (f.expiring?.length) L.push('Expiring: ' + f.expiring.map((x) => `${nm(x)} in ${x.days_left} days (${x.qty} left)`).join('; '));
  if (f.udhaar?.outstanding) L.push(`Udhaar: ${r(f.udhaar.outstanding)} from ${f.udhaar.people} people. ` + f.udhaar.top.map((x) => `${x.name} ${r(x.balance)}${x.promise_on ? `, promised to pay on ${x.promise_on}` : ''}`).join('; '));
  if (f.neighbours?.length) L.push('Shops around: ' + f.neighbours.map((x) => `${x.name} ${x.m} m`).join('; '));
  return L.join('\n');
}
