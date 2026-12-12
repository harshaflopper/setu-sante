'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { Recorder } from '@/components/ui/Recorder';
import { Thinking } from '@/components/ui/Thinking';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, apiOrQueue, rupee, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { fmtQty, UNIT_KN } from '@/lib/units';
import { photoUrl } from '@/lib/inventory';
import { confirmDone } from '@/lib/feedback';
import { SPRING } from '@/components/ui/kit';
import { upiLink } from './gst';
import { QR, Stepper, stepFor } from './bits';
import { Receipt } from './BillFlow';

/**
 * Calculator bill. The shopkeeper types prices the way he already does on the counter calculator
 * (14 + 30 + 52). Each price is matched to the item it most likely is, so the bill still reduces stock
 * and tells nearby customers what the shop has. The best guess is already picked; tapping another
 * picture fixes it. Nothing ever blocks a sale: a price that fits no item is saved as "Other".
 * The − key takes money off, like on a real calculator.
 */

// amounts things are normally sold in when loose
const SEQ = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const NORMAL = {
  kg: [0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 10, 25],
  l: [0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5],
  g: [10, 20, 25, 50, 100, 150, 200, 250, 300, 500, 750, 1000],
  ml: [10, 20, 25, 50, 100, 200, 250, 500, 1000],
  m: [...SEQ(1, 50), 100], ft: [...SEQ(1, 60), 100], inch: SEQ(1, 48),
};
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const key = () => Math.random().toString(36).slice(2);
const EMPTY = { d: '', mult: null, minus: false };
const CAT = {
  grocery: ['ದಿನಸಿ', 'Grocery'], dairy: ['ಹಾಲು, ಮೊಸರು', 'Dairy'], snacks: ['ತಿಂಡಿ', 'Snacks'], household: ['ಮನೆ ಬಳಕೆ', 'Household'], utensils: ['ಪಾತ್ರೆ, ಪೂಜೆ', 'Vessels, puja'],
  personal: ['ಸ್ನಾನ, ಆರೈಕೆ', 'Personal care'], medical: ['ಔಷಧಿ', 'Medicine'], stationery: ['ಸ್ಟೇಷನರಿ', 'Stationery'],
  hardware: ['ಹಾರ್ಡ್‌ವೇರ್', 'Hardware'], electrical: ['ಎಲೆಕ್ಟ್ರಿಕಲ್', 'Electrical'], agri: ['ಕೃಷಿ', 'Farming'],
};

/** Every item whose price fits the typed amount, with the quantity it would be. */
function fits(items, amount, mult) {
  const out = [];
  for (const it of items) {
    const p = it.price;
    if (it.per_kg) {
      // sold by weight (copper, aluminium vessels): the piece is weighed and billed at rate per kg x weight.
      // Typed as the amount (8772), or as weight x rate (6.05 x 1450) either way round.
      const near = (a, b) => Math.abs(a - b) <= b * 0.01;
      const kg = mult && near(amount, it.per_kg) ? mult : mult && near(mult, it.per_kg) ? amount : (amount * (mult || 1)) / it.per_kg;
      const lo = it.piece_kg ? it.piece_kg * 0.4 : 0.05, hi = it.piece_kg ? it.piece_kg * 2.5 : 60;
      if (kg >= lo && kg <= hi) out.push({ it, qty: 1, kg: r3(kg), rate: r2(kg * it.per_kg), fit: mult ? 9.5 : 8 });
      continue;
    }
    if (NORMAL[it.unit]) {
      for (const q of NORMAL[it.unit]) {
        const v = q * p, d = Math.abs(v - amount);
        // typed amounts are rounded: 250 g sugar at ₹46/kg is ₹11.50 and gets typed as 12
        if (d <= Math.max(1, v * 0.03)) {
          const exact = d < 0.01;
          out.push({ it, qty: q, rate: exact ? p : r2(amount / q), fit: exact ? (q === 1 ? 9.6 : 9) : 6.5 });
          break;
        }
      }
    } else {
      const n = amount / p;
      if (Math.abs(n - Math.round(n)) < 0.001 && n > 0.999 && n < 24.001) {
        const k = Math.round(n);
        out.push({ it, qty: k, rate: p, fit: k === 1 ? 10 : k <= 5 ? 7 : 5 });
      } else if (!mult && Math.abs(p - amount) <= Math.max(5, amount * 0.15)) {
        // typed 150, the plate is 160: still offer it, at its own price (the shopkeeper may have rounded or misremembered)
        out.push({ it, qty: 1, rate: p, near: true, fit: 4 - Math.abs(p - amount) / Math.max(1, amount) * 10 });
      }
    }
  }
  if (mult) for (const c of out) if (!c.kg) c.qty = r3(c.qty * mult);
  return out;
}

// Things that go together in any Indian shop. Used only until this shop's own bills show what goes with what.
const PAIRS = [
  [/plate|thali|tatte/, /tumbler|glass|lota|bowl|katori|spoon|chamach/], [/cooker/, /gasket|whistle|kadai|ladle|spoon/],
  [/kadai|pan|tawa/, /ladle|spatula|sautu|spoon/], [/bucket/, /mug|chombu/], [/lamp|deepa|diya|aarti|pancharathi/, /wick|batti|oil|plate|bell|kalasha/],
  [/kalasha|chombu|kalash/, /plate|lamp|tray/], [/pen\b|ball pen/, /notebook|pencil|refill|eraser/], [/notebook|book/, /pen|pencil|eraser|geometry/],
  [/pencil/, /eraser|sharpener|scale/], [/bread/, /butter|jam|milk|egg/], [/puff/, /tea|coffee|juice|cream roll/], [/pastry|cake/, /candle|puff/],
  [/bulb|led|tube/, /holder|switch|wire|tape/], [/switch|plug|socket/, /wire|tape|board|screw/], [/wire/, /tape|switch|plug/],
  [/rice|akki/, /dal|bele|oil|salt/], [/tea|chai|tea powder/, /sugar|milk|biscuit/], [/sugar/, /tea|coffee|milk/], [/atta|wheat/, /oil|salt|ghee/],
  [/noodles|maggi/, /biscuit|chocolate|ketchup/], [/soap/, /paste|shampoo|detergent/], [/paste|toothpaste/, /brush|soap/],
  [/thermometer/, /paracetamol|mask|sanitizer/], [/bandage|band-aid|cotton/, /dettol|antiseptic|savlon/], [/pipe|elbow/, /tee|coupling|solvent|tape/],
];
function seedTogether(items) {
  const out = {};
  const nm = (i) => `${i.name} ${i.name_kn || ''}`.toLowerCase();
  for (const a of items) for (const [x, y] of PAIRS) {
    const ax = x.test(nm(a)), ay = y.test(nm(a));
    if (!ax && !ay) continue;
    for (const b of items) if (b.item_id !== a.item_id && (ax ? y : x).test(nm(b))) (out[a.item_id] ||= {})[b.item_id] = 0.35;
  }
  return out;
}

/** How likely this item is now: bought with what is already in the bill, by this customer, at this hour, often. */
function likely(id, ctx) {
  let tg = 0;
  for (const a of ctx.inBill) tg = Math.max(tg, ctx.together[a]?.[id] || ctx.seed[a]?.[id] || 0);
  const hrs = ctx.hour[id];
  const hr = hrs ? Math.min(1, (hrs[ctx.h] + 0.5 * (hrs[(ctx.h + 23) % 24] + hrs[(ctx.h + 1) % 24])) / Math.max(1, ...hrs)) : 0;
  const pp = (ctx.pop[id] || 0) / ctx.maxPop;
  const cu = ctx.person?.usual_items?.includes(id) ? 1 : 0;
  return { s: 4 * tg + 2.5 * cu + 1.2 * hr + 1.5 * pp, tg, cu };
}

export function CalcBill({ open, shop, onClose, onDone }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [lines, setLines] = useState([]);
  const [disc, setDisc] = useState(0);
  const [entry, setEntry] = useState(EMPTY);
  const [sel, setSel] = useState(0);
  const [person, setPerson] = useState(null);
  const [sheet, setSheet] = useState(null); // 'all' | 'who' | 'pay' | { edit: _k }
  const [pay, setPay] = useState('cash');
  const [gave, setGave] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [rec, setRec] = useState(false);
  const [sale, setSale] = useState(null);
  const [stockAfter, setStockAfter] = useState([]);
  const [newName, setNewName] = useState('');
  const [upi, setUpi] = useState(shop.upi_id || '');
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(`ss_draft_${shop.id}`) || 'null'); } catch {}
    setLines(draft?.lines || []); setDisc(draft?.disc || 0); setEntry(EMPTY); setPerson(draft?.person || null); setSheet(null); setPay('cash'); setGave(null);
    setSale(null); setStockAfter([]); setNewName(''); setData(null);
    api(`shop/${shop.id}/calc`).then((d) => { const items = d.items.map((i) => ({ ...i, stock: i.qty })); setData({ ...d, items, seed: seedTogether(items) }); })
      .catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const amount = Number(entry.d) || 0;
  const inBill = useMemo(() => new Set(lines.map((l) => l.item_id).filter(Boolean)), [lines]);
  const ctx = useMemo(() => data && ({
    inBill, together: data.together || {}, seed: data.seed || {}, hour: data.hour, pop: data.pop, person,
    maxPop: Math.max(1, ...Object.values(data.pop || {})), h: new Date().getHours(),
  }), [data, inBill, person]);

  const cands = useMemo(() => {
    if (!ctx || entry.minus || !amount) return [];
    return fits(data.items, amount, entry.mult)
      .map((c) => ({ ...c, score: c.fit + likely(c.it.item_id, ctx).s + (c.it.stock > 0 ? 0.6 : -1.5) + (inBill.has(c.it.item_id) ? -3 : 0) }))
      .sort((a, b) => b.score - a.score);
  }, [ctx, data, amount, entry.mult, entry.minus, inBill]);
  useEffect(() => { setSel(0); }, [entry.d, entry.mult]);

  // before anything is typed: what usually comes next (with this bill, for this person, at this hour)
  const next = useMemo(() => {
    if (!ctx) return { list: [], why: '' };
    const list = data.items.filter((i) => !inBill.has(i.item_id) && i.stock > 0)
      .map((i) => ({ it: i, ...likely(i.item_id, ctx) })).sort((a, b) => b.s - a.s).slice(0, 4)
      .map((x) => {
        const q = data.usual_qty?.[x.it.item_id] || (x.it.unit === 'g' || x.it.unit === 'ml' ? 100 : 1);
        if (x.it.per_kg && x.it.piece_kg) return { ...x, qty: 1, kg: x.it.piece_kg, rate: r2(x.it.piece_kg * x.it.per_kg) };
        return { ...x, qty: q, rate: x.it.price };
      });
    const why = inBill.size && list.some((x) => x.tg > 0.1) ? t('ca_usual') : person && list.some((x) => x.cu) ? t('ca_cust_usual', { name: person.name }) : t('ca_now');
    return { list, why };
  }, [ctx, data, inBill, person, t]);

  const sub = lines.reduce((s, l) => s + r2(Number(l.qty) * Number(l.rate)), 0);
  const total = Math.max(0, r2(sub - disc));
  const round = total >= 50 && !disc && total % 10 > 0 && total % 10 <= 5 ? Math.floor(total / 10) * 10 : null;

  useEffect(() => { listRef.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [lines.length, disc]);

  const unitL = (u) => (lang === 'kn' ? UNIT_KN[u] || u : u);
  const qtyL = (q, u) => {
    if (!NORMAL[u]) return String(+q);
    const s = fmtQty(q, u);
    return lang === 'kn' ? s.replace(/ ([a-z]+)$/, (_, x) => ` ${UNIT_KN[x] || x}`) : s;
  };
  const kgL = (kg, perKg) => `${+kg} ${unitL('kg')} × ${rupee(perKg)}/${unitL('kg')}`;
  const priceL = (rate, u) => (u === 'g' || u === 'ml' ? `₹${r2(rate * 100)}/100 ${unitL(u)}` : NORMAL[u] ? `₹${r2(rate)}/${unitL(u)}` : rupee(rate));

  function addLine(it, qty, rate, kg) {
    setLines((ls) => [...ls, { _k: key(), item_id: it.item_id, name: it.name, name_kn: it.name_kn, icon: it.icon, has_photo: it.has_photo, unit: it.unit, qty, rate, in_stock: it.stock,
      ...(kg ? { kg, per_kg: it.per_kg } : {}) }]);
    setEntry(EMPTY); vibrate(10);
  }
  function addOther() {
    setLines((ls) => [...ls, { _k: key(), item_id: null, name: 'Other', name_kn: 'ಇತರೆ', icon: null, unit: 'pc', qty: entry.mult || 1, rate: amount }]);
    setEntry(EMPTY); vibrate(10);
  }
  function plus() {
    if (entry.minus) { if (amount) setDisc((x) => r2(x + amount)); setEntry(EMPTY); return; }
    if (!amount) { vibrate(30); return; }
    const c = cands[sel];
    if (c) addLine(c.it, c.qty, c.rate, c.kg); else addOther();
  }
  function minus() {
    if (entry.minus) return;
    if (!lines.length && !amount) { vibrate(30); return; }
    if (amount) plus();
    setEntry({ d: '', mult: null, minus: true });
  }
  function finish() {
    let n = lines.length;
    if (entry.minus && amount) setDisc((x) => r2(x + amount));
    else if (amount) { plus(); n++; }
    setEntry(EMPTY);
    if (!n) { toast({ title: t('ca_empty'), icon: 'Calculator' }); return; }
    setGave(null); setSheet('pay');
  }
  function press(k) {
    vibrate(6);
    if (k === 'plus') return plus();
    if (k === 'minus') return minus();
    setEntry((e) => {
      if (k === 'back') return e.d ? { ...e, d: e.d.slice(0, -1) } : e.mult ? { ...e, d: String(e.mult), mult: null } : EMPTY;
      if (k === 'x') return e.d && !e.minus && !e.mult ? { d: '', mult: Number(e.d), minus: false } : e;
      if (k === '.') return e.d.includes('.') ? e : { ...e, d: (e.d || '0') + '.' };
      if (k === '00') return e.d && e.d !== '0' && !e.d.includes('.') && e.d.length < 6 ? { ...e, d: e.d + '00' } : e;
      if (e.d.length >= 7 || (e.d.split('.')[1] || '').length >= 2) return e;
      return { ...e, d: e.d === '0' ? k : e.d + k };
    });
  }

  // a laptop keyboard works too (demo on a laptop): digits, + - * . Enter Backspace
  useEffect(() => {
    if (!open || sheet || sale || rec) return;
    const on = (ev) => {
      if (ev.target instanceof HTMLInputElement) return;
      const m = { '+': 'plus', '-': 'minus', '*': 'x', x: 'x', '.': '.', Backspace: 'back' }[ev.key] || (/^[0-9]$/.test(ev.key) ? ev.key : null);
      if (ev.key === 'Enter' || ev.key === '=') { ev.preventDefault(); finish(); return; }
      if (m) { ev.preventDefault(); press(m); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  // keep the unfinished bill; the phone's back button closes the calculator like any screen
  useEffect(() => {
    if (!open || sale) return;
    if (lines.length || disc) localStorage.setItem(`ss_draft_${shop.id}`, JSON.stringify({ lines, disc, person }));
    else localStorage.removeItem(`ss_draft_${shop.id}`);
  }, [open, sale, lines, disc, person, shop.id]);
  const closeRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    history.pushState({ ss: 'calc' }, '');
    const onPop = () => { closeRef.current?.(true); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open]);
  function close(fromBack) {
    if (sheet && fromBack) { setSheet(null); history.pushState({ ss: 'calc' }, ''); return; }
    if (!fromBack && history.state?.ss === 'calc') history.back();
    onClose();
  }
  closeRef.current = close;
  const newBill = () => { setLines([]); setDisc(0); setPerson(null); setEntry(EMPTY); localStorage.removeItem(`ss_draft_${shop.id}`); };

  // chit photo or speech adds its lines to this same bill
  function appendAI(ls, cname) {
    const byId = new Map(data.items.map((i) => [i.item_id, i]));
    const add = (ls || []).filter((l) => Number(l.qty) > 0).map((l) => {
      const it = byId.get(l.item_id);
      return { _k: key(), item_id: l.item_id || null, name: l.name, name_kn: l.name_kn, icon: l.icon || it?.icon, has_photo: it?.has_photo,
        unit: l.unit, qty: Number(l.qty), rate: Number(l.rate) || it?.price || 0, in_stock: it?.stock };
    });
    setLines((x) => [...x, ...add]);
    if (cname && !person) setPerson(data.people.find((p) => p.name.toLowerCase() === cname.toLowerCase()) || { id: null, name: cname });
    toast({ title: t('ca_added_n', { n: add.length }), icon: 'Check' });
  }
  async function fromChit() {
    let img;
    try { img = await pickImage({ capture: true }); } catch { return; }
    setReading(true);
    try { const r = await api('ai/chit', { method: 'POST', body: { shop_id: shop.id, image: img } }); appendAI(r.lines, r.customer_name); }
    catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setReading(false); }
  }
  async function onVoice(url, text) {
    setRec(false); setReading(true);
    try {
      const r = await api('ai/voice', { method: 'POST', body: { shop_id: shop.id, ...(text ? { text } : { audio: url }) } });
      if (r.lines?.length) appendAI(r.lines, r.customer_name);
      else toast({ title: `${t('heard_say')}: “${r.transcript}”`, icon: 'Mic', ms: 3500 });
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setReading(false); }
  }

  async function commit() {
    if (pay === 'khata' && !person?.name) { setSheet('who'); return; }
    setBusy(true);
    try {
      const body = { shop_id: shop.id, payment_mode: pay, customer_name: person?.name || '', customer_id: person?.id || '', discount: disc, source: 'quick',
        lines: lines.map((l) => ({ item_id: l.item_id, name: l.kg ? `${l.name} (${+l.kg} kg @ ${l.per_kg}/kg)` : l.name, qty: Number(l.qty), unit: l.unit, rate: Number(l.rate) })) };
      const { data: res, queued } = await apiOrQueue('sale', body);
      if (queued) { toast({ title: t('will_sync'), icon: 'CloudOff' }); onDone?.(); onClose(); return; }
      setStockAfter(lines.filter((l) => l.item_id).map((l) => {
        const s = res.stock.find((x) => x.item_id === l.item_id);
        return { name: pick(l.name, l.name_kn), icon: l.icon, before: l.in_stock, after: s ? Number(s.qty) : null, unit: l.unit };
      }));
      setSheet(null); setSale(res.sale); localStorage.removeItem(`ss_draft_${shop.id}`);
      confirmDone(t('bl_say_bill', { a: Math.round(Number(res.sale.total)) }), lang);
      onDone?.();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setBusy(false); }
  }

  function bump(l, dir) {
    vibrate(8);
    const q = r3(Number(l.qty) + dir * stepFor(l.unit));
    if (q <= 0) setLines((ls) => ls.filter((x) => x._k !== l._k));
    else setLines((ls) => ls.map((x) => (x._k === l._k ? { ...x, qty: q } : x)));
  }
  // tapping a suggested item that is already in the bill adds one more instead of a second line
  function addOrBump(it, qty, rate, kg) {
    const same = !kg && lines.find((l) => l.item_id === it.item_id && Number(l.rate) === Number(rate));
    if (same) { setLines((ls) => ls.map((x) => (x._k === same._k ? { ...x, qty: r3(Number(x.qty) + Number(qty)) } : x))); setEntry(EMPTY); vibrate(10); }
    else addLine(it, qty, rate, kg);
  }

  async function setupUpi() {
    let img;
    try { img = await pickImage({ capture: true }); } catch { return; }
    try {
      const { readQR } = await import('@/lib/qr');
      const raw = await readQR(img);
      const pa = /[?&]pa=([^&]+)/i.exec(raw || '')?.[1];
      const id = pa ? decodeURIComponent(pa) : /^[\w.\-]{2,}@[\w]{2,}$/.test(raw || '') ? raw : null;
      if (!id) throw new Error(t('ca_upi_bad'));
      await api(`shop/${shop.id}`, { method: 'PATCH', body: { upi_id: id } });
      setUpi(id); vibrate(20);
      toast({ title: t('ca_upi_saved'), body: id, icon: 'QrCode' });
    } catch (e) { toast({ title: t('ca_upi_bad'), body: e.message, tone: 'bad' }); }
  }

  if (!open) return null;
  const editing = sheet?.edit ? lines.find((l) => l._k === sheet.edit) : null;
  const upd = (k, patch) => setLines((ls) => ls.map((l) => (l._k === k ? { ...l, ...patch } : l)));
  const show = entry.minus ? `− ${entry.d}` : entry.mult ? `${entry.mult} × ${entry.d}` : entry.d;

  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-d-3">
      <div className="relative flex h-full w-full max-w-md flex-col bg-d-bg text-fg">
        <Recorder open={rec} onDone={onVoice} onText={(text) => onVoice(null, text)} onCancel={() => setRec(false)} hint={t('speak_hint')} />
        {reading && <div className="absolute inset-0 z-20 grid place-items-center bg-d-bg/95"><Thinking steps={[t('understanding'), t('matching'), t('pricing')]} /></div>}

        {sale ? (
          <Receipt sale={sale} shop={shop} stockAfter={stockAfter} onClose={onClose} />
        ) : (
          <>
            {/* header: close, title, and the two other ways to fill the same bill */}
            <div className="flex items-center gap-2 px-4 pb-2 pt-[max(46px,calc(env(safe-area-inset-top)+40px))]">
              <button onClick={() => close(false)} aria-label={t('back')} className="grid h-11 w-11 place-items-center rounded-full bg-d-2"><Icon name="ArrowLeft" size={20} /></button>
              <h1 className="flex-1 text-[22px] font-bold">{t('ca_title')}</h1>
              {lines.length > 0 && <button onClick={newBill} className="h-11 rounded-full px-3 text-[14px] font-semibold text-fg-2 active:bg-d-2">{t('ca_new')}</button>}
              <button onClick={fromChit} className="flex h-11 items-center gap-1.5 rounded-full bg-d-1 px-3.5 text-[14px] font-semibold ring-1 ring-black/[.08] active:bg-d-2"><Icon name="Camera" size={17} />{t('ca_chit')}</button>
              <button onClick={() => setRec(true)} className="flex h-11 items-center gap-1.5 rounded-full bg-d-1 px-3.5 text-[14px] font-semibold ring-1 ring-black/[.08] active:bg-d-2"><Icon name="Mic" size={17} />{t('ca_speak')}</button>
            </div>

            {/* the bill so far */}
            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
              {!lines.length && !disc ? (
                <div className="grid h-full place-items-center px-10 text-center">
                  <div>
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-[18px] bg-d-2"><Icon name="Calculator" size={26} /></div>
                    <div className="mt-3 text-[19px] font-bold leading-snug">{t('ca_hint')}</div>
                    <div className="num mt-1 text-[14px] text-fg-3">{t('ca_hint_s')}</div>
                  </div>
                </div>
              ) : (
                <div className="mx-4 mb-2 overflow-hidden rounded-[22px] bg-d-1 ring-1 ring-black/[.05]">
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.div layout key={l._k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={SPRING}
                        className="flex w-full items-center gap-2.5 border-b border-black/[.05] px-3 py-2 last:border-0">
                        <button onClick={() => setSheet({ edit: l._k })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left active:opacity-70">
                          <Pic shopId={shop.id} it={l} size={40} box="h-11 w-11 rounded-xl" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold leading-tight">{l.item_id ? pick(l.name, l.name_kn) : t('ca_other')}</span>
                            <span className="num block truncate text-[12.5px] text-fg-3">{l.kg ? kgL(l.kg, l.per_kg) : NORMAL[l.unit] ? priceL(l.rate, l.unit) : rupee(l.rate)} · <b className="text-fg">{rupee(r2(l.qty * l.rate))}</b></span>
                          </span>
                        </button>
                        {l.kg ? null : (
                          <span className="flex shrink-0 items-center rounded-full bg-d-2">
                            <button aria-label={t('bl_less')} onClick={() => bump(l, -1)} className="grid h-10 w-10 place-items-center rounded-full text-[22px] font-bold active:bg-d-3">{Number(l.qty) <= stepFor(l.unit) ? <Icon name="Trash2" size={17} /> : '−'}</button>
                            <span className="num min-w-[34px] text-center text-[15px] font-bold">{NORMAL[l.unit] ? qtyL(l.qty, l.unit) : +l.qty}</span>
                            <button aria-label={t('bl_more')} onClick={() => bump(l, 1)} className="grid h-10 w-10 place-items-center rounded-full text-[22px] font-bold active:bg-d-3">+</button>
                          </span>
                        )}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {disc > 0 && (
                    <div className="flex items-center gap-3 px-3.5 py-2.5">
                      <span className="grid h-11 w-11 place-items-center rounded-xl bg-d-2 text-[20px] font-bold">−</span>
                      <span className="flex-1 text-[15px] font-semibold">{t('ca_off')}</span>
                      <span className="num text-[16px] font-bold">− {rupee(disc)}</span>
                      <button onClick={() => setDisc(0)} aria-label={t('bl_remove')} className="grid h-8 w-8 place-items-center rounded-full bg-d-2"><Icon name="X" size={14} /></button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* calculator display: who + total on top; money-off suggestions and the typed number below */}
            <div className="mx-4 rounded-[24px] bg-d-1 px-4 pb-2.5 pt-2.5 ring-1 ring-black/[.05]">
              <div className="flex items-center justify-between gap-2">
                <button onClick={() => setSheet('who')} className="flex h-9 min-w-0 items-center gap-1.5 rounded-full bg-d-2 px-3 text-[13.5px] font-semibold active:bg-d-3">
                  <Icon name="User" size={15} /><span className="truncate">{person ? person.name : t('ca_who')}</span><Icon name="ChevronDown" size={14} className="text-fg-3" />
                </button>
                <div className="shrink-0 text-right">
                  <span className="text-[12.5px] text-fg-3">{t('ca_total')} </span>
                  <span className="num text-[22px] font-bold">{rupee(total)}</span>
                </div>
              </div>
              <div className="mt-1.5 flex h-[48px] items-end gap-2">
                <div className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto pb-0.5">
                  {!entry.d && person?.usual_off > 0 && !disc && sub > 0 && (
                    <button onClick={() => setDisc(Math.min(person.usual_off, sub))} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-pr px-3 text-[13px] font-semibold text-white">
                      <Icon name="BadgePercent" size={15} />{t('ca_usual_off', { name: person.name, a: person.usual_off })}
                    </button>
                  )}
                  {!entry.d && round && (
                    <button onClick={() => setDisc((x) => r2(x + total - round))} className="flex h-9 shrink-0 items-center rounded-full bg-d-2 px-3 text-[13px] font-semibold active:bg-d-3">
                      {t('ca_round', { a: round })}
                    </button>
                  )}
                </div>
                {(show || !(round || (person?.usual_off > 0 && !disc && sub > 0))) && (
                  <span className={`num shrink-0 text-[44px] font-semibold leading-none tracking-tight ${show ? '' : 'text-fg-3/40'}`}>{show || '0'}</span>
                )}
              </div>
            </div>

            {/* what the typed price is: pictures, the likely one already picked */}
            <div className="h-[104px] px-4 pt-2">
              {entry.minus ? (
                <div className="grid h-full place-items-center text-center text-[14.5px] font-medium text-fg-2">{t('ca_minus_hint')}</div>
              ) : amount ? (
                cands.length ? (
                  <div className="no-scrollbar -mx-4 flex h-full gap-2 overflow-x-auto px-4">
                    {cands.slice(0, 3).map((c, i) => (
                      <Cand key={c.it.item_id} c={c} on={i === sel} shopId={shop.id} name={pick(c.it.name, c.it.name_kn)} sub={c.kg ? `${+c.kg} ${unitL('kg')}` : NORMAL[c.it.unit] ? qtyL(c.qty, c.it.unit) : c.qty > 1 ? `${c.qty} × ${rupee(c.rate)}` : rupee(c.rate)}
                        onClick={() => addOrBump(c.it, c.qty, c.rate, c.kg)} />
                    ))}
                    {cands.length > 3 && (
                      <button onClick={() => setSheet('all')} className="flex w-[84px] shrink-0 flex-col items-center justify-center gap-1 rounded-[18px] bg-d-2 active:bg-d-3">
                        <Icon name="LayoutGrid" size={22} />
                        <span className="text-[12.5px] font-semibold">{t('ca_all_n', { n: cands.length })}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex h-full items-center gap-3 rounded-[18px] bg-d-1 px-3.5 ring-1 ring-black/[.05]">
                    <span className="num grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-d-2 text-[18px] font-bold">₹</span>
                    <span className="text-[13.5px] leading-snug text-fg-2">{t('ca_no_match')}</span>
                  </div>
                )
              ) : next.list.length ? (
                <div className="h-full">
                  <div className="text-[12.5px] font-semibold text-fg-3">{next.why}</div>
                  <div className="no-scrollbar -mx-4 mt-1.5 flex gap-2 overflow-x-auto px-4">
                    {next.list.map((x) => (
                      <button key={x.it.item_id} onClick={() => addOrBump(x.it, x.qty, x.rate, x.kg)} className="flex h-[66px] shrink-0 items-center gap-2.5 rounded-[18px] bg-d-1 pl-2 pr-3.5 ring-1 ring-black/[.06] active:bg-d-2">
                        <Pic shopId={shop.id} it={x.it} size={40} box="h-12 w-12 rounded-xl" />
                        <span className="text-left">
                          <span className="block max-w-[110px] truncate text-[13.5px] font-semibold leading-tight">{pick(x.it.name, x.it.name_kn)}</span>
                          <span className="num block text-[12px] text-fg-3">{x.kg ? `~${+x.kg} ${unitL('kg')}` : NORMAL[x.it.unit] ? qtyL(x.qty, x.it.unit) : ''} {rupee(r2(x.qty * x.rate))}</span>
                        </span>
                        <Icon name="Plus" size={16} className="text-fg-2" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* keypad */}
            <div className="grid grid-cols-4 gap-2 px-4 pt-1">
              {[['7', '8', '9', 'back'], ['4', '5', '6', 'x'], ['1', '2', '3', 'minus'], ['0', '00', '.', 'plus']].flat().map((k) => (
                <button key={k} onClick={() => press(k)} aria-label={k}
                  style={{ height: 'min(56px, 6.4vh)' }}
                  className={`num grid place-items-center rounded-[18px] text-[26px] font-semibold transition active:scale-[.96] ${
                    k === 'plus' ? 'bg-pr text-white' : k === 'minus' ? (entry.minus ? 'bg-pr text-white' : 'bg-sky-light text-pr') : ['back', 'x'].includes(k) ? 'bg-d-2 active:bg-d-3' : 'bg-d-1 shadow-[0_1px_0_rgba(0,0,0,.05)] ring-1 ring-black/[.06] active:bg-d-2'}`}>
                  {k === 'back' ? <Icon name="Delete" size={24} /> : k === 'x' ? '×' : k === 'minus'
                    ? <span className="flex flex-col items-center leading-none"><span className="text-[22px]">−</span><span className="mt-0.5 text-[11.5px] font-bold">{t('ca_disc_key')}</span></span>
                    : k === 'plus' ? <Icon name="Plus" size={30} strokeWidth={2.6} /> : k}
                </button>
              ))}
            </div>
            <div className="px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-2">
              <button onClick={finish} className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[20px] bg-pr text-[17px] font-bold text-white active:scale-[.99]">
                <Icon name="Check" size={20} strokeWidth={2.6} />{t('ca_done')}<span className="num opacity-70">· {rupee(total + (entry.minus ? -amount : amount * (entry.mult || 1)))}</span>
              </button>
            </div>
          </>
        )}

        {/* sheets */}
        <AnimatePresence>
          {sheet === 'all' && (
            <Sheet key="all" onClose={() => setSheet(null)} title={t('ca_which', { a: rupee(amount) })}>
              {Object.entries(cands.reduce((g, c) => { (g[c.it.category] ||= []).push(c); return g; }, {})).map(([cat, cs]) => (
                <div key={cat} className="mt-3 first:mt-0">
                  <div className="text-[12.5px] font-semibold text-fg-3">{CAT[cat] ? pick(CAT[cat][1], CAT[cat][0]) : cat}</div>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {cs.map((c) => (
                      <Cand key={c.it.item_id} c={c} grid shopId={shop.id} name={pick(c.it.name, c.it.name_kn)} sub={c.kg ? `${+c.kg} ${unitL('kg')}` : NORMAL[c.it.unit] ? qtyL(c.qty, c.it.unit) : c.qty > 1 ? `${c.qty} × ${rupee(c.rate)}` : rupee(c.rate)}
                        onClick={() => { addOrBump(c.it, c.qty, c.rate, c.kg); setSheet(null); }} />
                    ))}
                  </div>
                </div>
              ))}
            </Sheet>
          )}

          {editing && (
            <Sheet key="edit" onClose={() => setSheet(null)}>
              <div className="flex items-center gap-3">
                <Pic shopId={shop.id} it={editing} size={52} box="h-16 w-16 rounded-2xl" />
                <div className="min-w-0">
                  <div className="truncate text-[19px] font-bold">{editing.item_id ? pick(editing.name, editing.name_kn) : t('ca_other')}</div>
                  <div className="num text-[14px] text-fg-3">{rupee(r2(editing.qty * editing.rate))}</div>
                </div>
              </div>
              {editing.kg != null ? (
                <div className="mt-5 grid grid-cols-2 gap-2">
                  {[['kg', t('ca_weight'), (v) => ({ kg: v, rate: r2((Number(v) || 0) * Number(editing.per_kg)) })],
                    ['per_kg', t('ca_per_kg'), (v) => ({ per_kg: v, rate: r2(Number(editing.kg) * (Number(v) || 0)) })]].map(([k, label, patch]) => (
                    <label key={k} className="rounded-2xl bg-d-2 px-3.5 py-2.5">
                      <span className="block text-[12.5px] text-fg-3">{label}</span>
                      <input inputMode="decimal" value={editing[k]} onChange={(e) => upd(editing._k, patch(e.target.value.replace(/[^0-9.]/g, '')))}
                        className="num w-full bg-transparent text-[22px] font-semibold outline-none" />
                    </label>
                  ))}
                </div>
              ) : (<>
              <div className="mt-5 flex items-center justify-between">
                <span className="text-[15px] font-semibold">{t('ca_how_many')}</span>
                <Stepper value={editing.qty} onChange={(v) => upd(editing._k, { qty: v })} step={stepFor(editing.unit)} unit={NORMAL[editing.unit] ? unitL(editing.unit) : ''} big />
              </div>
              <label className="mt-4 flex items-center justify-between gap-3">
                <span className="text-[15px] font-semibold">{t('bl_rate')}{NORMAL[editing.unit] ? ` / ${unitL(editing.unit)}` : ''}</span>
                <span className="flex h-12 items-center gap-1 rounded-2xl bg-d-2 px-3.5">
                  <span className="text-fg-3">₹</span>
                  <input inputMode="decimal" value={editing.rate} onChange={(e) => upd(editing._k, { rate: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="num w-24 bg-transparent text-[18px] font-semibold outline-none" />
                </span>
              </label>
              </>)}
              <div className="mt-6 grid grid-cols-2 gap-2">
                <button onClick={() => { setLines((ls) => ls.filter((l) => l._k !== editing._k)); setSheet(null); }} className="flex h-13 items-center justify-center gap-2 rounded-[18px] bg-d-2 py-3.5 text-[15px] font-semibold text-hot">
                  <Icon name="Trash2" size={17} />{t('bl_remove')}
                </button>
                <button onClick={() => setSheet(null)} className="flex items-center justify-center gap-2 rounded-[18px] bg-pr py-3.5 text-[15px] font-bold text-white"><Icon name="Check" size={17} />{t('ok')}</button>
              </div>
            </Sheet>
          )}

          {sheet === 'who' && (
            <Sheet key="who" onClose={() => setSheet(pay === 'khata' && lines.length ? 'pay' : null)} title={t('ca_whose_bill')}>
              <div className="overflow-hidden rounded-[20px] bg-d-1 ring-1 ring-black/[.05]">
                {(data?.people || []).map((p) => (
                  <button key={p.id} onClick={() => { setPerson(p); setSheet(lines.length && pay === 'khata' ? 'pay' : null); }}
                    className="flex w-full items-center gap-3 border-b border-black/[.05] px-3.5 py-3 text-left last:border-0 active:bg-d-2">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-d-2 text-[15px] font-bold">{p.name[0]}</span>
                    <span className="flex-1 text-[16px] font-semibold">{p.name}</span>
                    {p.balance > 0 && <span className="num text-[13px] text-fg-3">{t('ca_owes', { a: rupee(p.balance) })}</span>}
                    {person?.id === p.id && <Icon name="Check" size={18} strokeWidth={2.6} />}
                  </button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); if (!newName.trim()) return; setPerson({ id: null, name: newName.trim() }); setNewName(''); setSheet(lines.length && pay === 'khata' ? 'pay' : null); }}
                className="mt-3 flex gap-2">
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('ca_new_name')} className="h-12 min-w-0 flex-1 rounded-2xl bg-d-2 px-4 text-[16px] outline-none" />
                <button className="h-12 rounded-2xl bg-pr px-5 text-[15px] font-bold text-white">{t('ok')}</button>
              </form>
              {person && <button onClick={() => { setPerson(null); setSheet(null); }} className="mt-3 h-11 w-full rounded-2xl text-[14px] font-semibold text-fg-2">{t('ca_no_one')}</button>}
            </Sheet>
          )}

          {sheet === 'pay' && (
            <Sheet key="pay" onClose={() => setSheet(null)} footer={
              <button onClick={commit} disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-[20px] bg-pr text-[17px] font-bold text-white disabled:opacity-60">
                {busy ? <Icon name="Loader2" size={20} className="animate-spin" /> : <Icon name="Check" size={20} strokeWidth={2.6} />}
                {pay === 'upi' ? t('ca_got_upi') : pay === 'khata' ? t('ca_to_khata') : t('ca_make')}
              </button>
            }>
              <div className="text-center">
                <div className="text-[13px] font-medium text-fg-3">{t('ca_total')}{disc > 0 ? ` · ${t('ca_off')} ${rupee(disc)}` : ''}</div>
                <div className="num text-[42px] font-bold leading-tight tracking-tight">{rupee(total)}</div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[['cash', 'Banknote', t('ca_cash')], ['upi', 'QrCode', t('ca_upi')], ['khata', 'BookOpen', t('ca_khata')]].map(([m, ic, label]) => (
                  <button key={m} onClick={() => { setPay(m); if (m === 'khata' && !person) setSheet('who'); }}
                    className={`flex h-[62px] flex-col items-center justify-center gap-1 rounded-[20px] text-[15px] font-bold transition ${pay === m ? 'bg-pr text-white' : 'bg-d-2 text-fg active:bg-d-3'}`}>
                    <Icon name={ic} size={22} />{label}
                  </button>
                ))}
              </div>

              {pay === 'cash' && (
                <div className="mt-4">
                  <div className="text-[13.5px] font-semibold text-fg-2">{t('ca_gave')}</div>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    <button onClick={() => setGave(gave === total ? null : total)} className={`h-12 rounded-2xl text-[14px] font-bold ${gave === total ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.08] active:bg-d-2'}`}>{t('ca_exact')}</button>
                    {notes(total).map((n) => (
                      <button key={n} onClick={() => setGave(gave === n ? null : n)} className={`num h-12 rounded-2xl text-[16px] font-bold ${gave === n ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.08] active:bg-d-2'}`}>{rupee(n)}</button>
                    ))}
                  </div>
                  <AnimatePresence>
                    {gave && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                        <div className="mt-3 flex items-center justify-between rounded-[20px] bg-d-2 px-4 py-3">
                          <span className="text-[15px] font-semibold">{t('ca_return')}</span>
                          <span className="num text-[34px] font-bold leading-none">{gave === total ? '₹0' : rupee(r2(gave - total))}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {pay === 'upi' && (
                <div className="mt-4 flex items-center gap-4 rounded-[20px] bg-d-1 p-3 ring-1 ring-black/[.05]">
                  {upi ? <QR text={upiLink({ upi, name: shop.name, amount: total, note: 'Bill' })} size={120} /> : (
                    <button onClick={setupUpi} className="grid h-[120px] w-[120px] shrink-0 place-items-center rounded-xl bg-sky-light text-pr active:opacity-80">
                      <span className="flex flex-col items-center gap-1"><Icon name="Camera" size={30} /><span className="px-1 text-center text-[12px] font-bold leading-tight">{t('ca_upi_photo')}</span></span>
                    </button>
                  )}
                  <span className="text-[14px] leading-snug text-fg-2">{upi ? t('ca_scan', { a: rupee(total) }) : t('ca_upi_once')}</span>
                </div>
              )}

              {pay === 'khata' && (
                <button onClick={() => setSheet('who')} className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-d-1 p-3.5 text-left ring-1 ring-black/[.05] active:bg-d-2">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-d-2 text-[16px] font-bold">{person ? person.name[0] : <Icon name="User" size={18} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold">{person ? person.name : t('ca_whose')}</span>
                    {person?.balance > 0 && <span className="num block text-[13px] text-fg-3">{t('ca_khata_after', { a: rupee(person.balance), b: rupee(r2(person.balance + total)) })}</span>}
                  </span>
                  <Icon name="ChevronRight" size={18} className="text-fg-3" />
                </button>
              )}

            </Sheet>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** What a customer really hands over for this total, with the notes India uses today (₹10 to ₹500):
 *  the next ₹10 / ₹50 / ₹100 / ₹200 / ₹500, and for big bills the next few ₹500s. Never ₹1,000 or ₹2,000. */
function notes(total) {
  const s = new Set();
  for (const step of [10, 20, 50, 100, 200, 500]) { const v = Math.ceil(total / step) * step; if (v > total) s.add(v); }
  if (total >= 500) for (let k = 1; k <= 3; k++) s.add((Math.floor(total / 500) + k) * 500);
  return [...s].filter((v) => v - total < Math.max(500, total * 0.5)).sort((a, b) => a - b).slice(0, 3);
}

function Pic({ shopId, it, size, box }) {
  const [err, setErr] = useState(false);
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden bg-d-2 ${box}`}>
      {it.item_id && it.has_photo && !err ? <img src={photoUrl(shopId, it.item_id)} alt="" onError={() => setErr(true)} className="h-full w-full object-cover" />
        : it.icon ? <ItemIcon icon={it.icon} size={size} /> : <span className="num text-[17px] font-bold text-fg-3">₹</span>}
    </span>
  );
}

function Cand({ c, on, grid, shopId, name, sub, onClick }) {
  return (
    <button onClick={onClick} className={`relative flex shrink-0 flex-col items-center rounded-[18px] p-1.5 pb-1 transition active:scale-[.97] ${grid ? 'w-full bg-d-1 ring-1 ring-black/[.06]' : 'w-[88px]'} ${on ? 'bg-d-1 ring-2 ring-fg' : grid ? '' : 'bg-d-1 ring-1 ring-black/[.06]'}`}>
      <Pic shopId={shopId} it={c.it} size={46} box="h-[54px] w-[54px] rounded-[14px]" />
      <span className="mt-1 w-full truncate text-center text-[12.5px] font-semibold leading-tight">{name}</span>
      <span className="num w-full truncate text-center text-[11.5px] text-fg-3">{sub}</span>
      {on && <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-pr text-white ring-2 ring-d-bg"><Icon name="Plus" size={14} strokeWidth={3} /></span>}
    </button>
  );
}

function Sheet({ children, onClose, title, footer }) {
  return (
    <motion.div className="absolute inset-0 z-30 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label="close" onClick={onClose} className="absolute inset-0 bg-black/35" />
      <motion.div initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} transition={SPRING}
        className="relative flex max-h-[88%] flex-col rounded-t-[28px] bg-d-bg">
        <div className="min-h-0 overflow-y-auto px-4 pb-3 pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/10" />
          {title && <div className="mb-3 text-[18px] font-bold">{title}</div>}
          {children}
        </div>
        {footer && <div className="border-t border-black/[.05] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-2.5">{footer}</div>}
        {!footer && <div className="h-[max(14px,env(safe-area-inset-bottom))]" />}
      </motion.div>
    </motion.div>
  );
}
