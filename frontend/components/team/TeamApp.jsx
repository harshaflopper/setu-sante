'use client';
// The Setu Santhe team's page: shops asking to join. Call the number, look at the pin and the board photo, then approve.
// Internal, English only. Opened with the team password (SS_TEAM_KEY), kept only for this browser tab.
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';

const CATS = ['kirana', 'medical', 'hardware', 'electrical', 'agri', 'utensils', 'bakery', 'stationery', 'general'];
const TABS = [['waiting', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];

async function call(path, key, body) {
  const res = await fetch(`/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'x-team-key': key },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Error ${res.status}`); e.status = res.status; throw e; }
  return data;
}

const ago = (ts) => {
  const m = Math.round((Date.now() - new Date(ts)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const phoneFmt = (p) => String(p || '').replace(/(\d{5})(\d{5})/, '$1 $2');

export default function TeamApp() {
  const [key, setKey] = useState(null);
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('waiting');
  const [rows, setRows] = useState(null);
  const [done, setDone] = useState(null); // {shop, code} after approving

  useEffect(() => { setKey(sessionStorage.getItem('ss_team') || ''); }, []);

  const load = useCallback(async (k = key, st = tab) => {
    if (!k) return;
    try { setRows(await call(`team/requests?status=${st}`, k)); setErr(null); }
    catch (e) { if (e.status === 401 || e.status === 403) { sessionStorage.removeItem('ss_team'); setKey(''); } setErr(e.message); }
  }, [key, tab]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useEffect(() => { if (!key || tab !== 'waiting') return; const id = setInterval(() => load(), 8000); return () => clearInterval(id); }, [key, tab, load]);

  async function login(e) {
    e.preventDefault();
    try { await call('team/requests?status=waiting', typed); sessionStorage.setItem('ss_team', typed); setKey(typed); setTyped(''); setErr(null); }
    catch (e2) { setErr(e2.message); }
  }

  if (key === null) return null;
  if (!key) return (
    <main className="grid min-h-dvh place-items-center bg-d-bg px-6 text-fg">
      <form onSubmit={login} className="w-full max-w-sm rounded-[28px] bg-d-1 p-7 shadow-e2">
        <img src="/brand/icon-192.png" alt="" className="h-12 w-12 rounded-[14px]" />
        <h1 className="mt-5 text-[22px] font-bold">Setu Santhe team</h1>
        <p className="mt-1 text-[14px] text-fg-2">Shops asking to join. Team password needed.</p>
        <input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus placeholder="Team password"
          className="mt-5 h-12 w-full rounded-2xl bg-d-bg px-4 text-[16px] ring-1 ring-black/[.08] focus:outline-none focus:ring-2 focus:ring-pr" />
        {err && <div className="mt-2 text-[13.5px] font-semibold text-fg-2">{err}</div>}
        <button className="dbtn-white mt-4 h-12 w-full text-[15px]">Open</button>
      </form>
    </main>
  );

  return (
    <main className="min-h-dvh bg-d-bg text-fg">
      <div className="mx-auto max-w-3xl px-5 pb-16 pt-8">
        <header className="flex items-center gap-3">
          <img src="/brand/icon-192.png" alt="" className="h-11 w-11 rounded-[13px]" />
          <div className="flex-1">
            <h1 className="text-[22px] font-bold leading-tight">Shops asking to join</h1>
            <p className="text-[13.5px] text-fg-3">Call the owner, check the pin and the board, then approve.</p>
          </div>
          <button onClick={() => { sessionStorage.removeItem('ss_team'); setKey(''); }} className="dbtn-dark h-10 px-4 text-[13.5px]">Lock</button>
        </header>

        <nav className="mt-6 flex gap-1.5 overflow-x-auto">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold ${tab === k ? 'bg-pr text-white' : 'bg-d-1 text-fg-2 ring-1 ring-black/[.07]'}`}>
              {label}{k === 'waiting' && rows && tab === 'waiting' ? ` · ${rows.length}` : ''}
            </button>
          ))}
        </nav>

        {err && <div className="mt-4 rounded-2xl bg-d-1 p-4 text-[14px]">{err}</div>}
        {!rows ? (
          <div className="mt-16 grid place-items-center"><Icon name="Loader2" size={26} className="animate-spin text-fg-3" /></div>
        ) : !rows.length ? (
          <div className="mt-16 text-center text-[15px] text-fg-3">{tab === 'waiting' ? 'No shop is waiting right now.' : 'Nothing here.'}</div>
        ) : (
          <div className="mt-5 space-y-4">
            {rows.map((r) => <RequestCard key={r.id} r={r} teamKey={key} onDone={(d) => { setDone(d); load(); }} onChange={() => load()} />)}
          </div>
        )}
      </div>

      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-5" onClick={() => setDone(null)}>
            <motion.div initial={{ scale: 0.94, y: 10 }} animate={{ scale: 1, y: 0 }} className="w-full max-w-sm rounded-[28px] bg-d-1 p-7 text-center shadow-e2" onClick={(e) => e.stopPropagation()}>
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={32} strokeWidth={2.6} /></span>
              <h2 className="mt-4 text-[21px] font-bold">{done.shop.name_kn || done.shop.name} is live</h2>
              <p className="mt-2 text-[14px] leading-snug text-fg-2">The phone that asked opens the shop by itself in a few seconds. It now shows on customers' maps.</p>
              <div className="mt-5 rounded-2xl bg-sky-pale p-4">
                <div className="text-[12.5px] font-semibold text-fg-3">Only if the owner uses a different phone</div>
                <div className="num mt-1 text-[34px] font-bold tracking-[.3em]">{done.code}</div>
                <div className="mt-1 text-[12.5px] text-fg-3">Shop code · tell it on the phone, don't write it down</div>
              </div>
              <button onClick={() => setDone(null)} className="dbtn-white mt-5 h-12 w-full text-[15px]">Done</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function RequestCard({ r, teamKey, onDone, onChange }) {
  const [f, setF] = useState({ name: r.name || '', name_kn: r.name_kn || '', category: r.category, village: '', landmark: r.landmark || '' });
  const [called, setCalled] = useState(false);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const waiting = r.status === 'waiting';
  const mapUrl = `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=19/${r.lat}/${r.lng}`;
  const tile = (() => { // the OSM tiles around the pin (3 x 3), as a small picture of the spot
    const z = 17, n = 2 ** z, lr = (r.lat * Math.PI) / 180;
    const px = ((r.lng + 180) / 360) * n, py = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
    const x = Math.floor(px), y = Math.floor(py);
    const tiles = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles.push({ k: `${dx}${dy}`, src: `https://tile.openstreetmap.org/${z}/${x + dx}/${y + dy}.png`, left: (dx + 1) * 256, top: (dy + 1) * 256 });
    return { tiles, ox: (px - x + 1) * 256, oy: (py - y + 1) * 256 };
  })();

  async function act(action) {
    setBusy(action); setErr(null);
    try {
      const out = await call(`team/requests/${r.id}`, teamKey, action === 'approve' ? { action, edits: f } : { action, note });
      if (action === 'approve') onDone(out); else onChange();
    } catch (e) { setErr(e.message); } finally { setBusy(null); }
  }

  const input = 'h-11 w-full rounded-xl bg-d-bg px-3 text-[15px] ring-1 ring-black/[.08] focus:outline-none focus:ring-2 focus:ring-pr disabled:opacity-60';
  return (
    <article className="overflow-hidden rounded-[24px] bg-d-1 ring-1 ring-black/[.07]">
      <div className="grid gap-0 sm:grid-cols-[240px_1fr]">
        <div className="grid grid-cols-2 sm:grid-cols-1">
          {r.photo ? <img src={r.photo} alt="Shop board" className="h-40 w-full object-cover sm:h-44" /> : <div className="grid h-40 place-items-center bg-d-2 text-[13px] text-fg-3 sm:h-44">No board photo</div>}
          <a href={mapUrl} target="_blank" rel="noreferrer" className="relative block h-40 overflow-hidden bg-d-2 sm:h-44" title="Open the map">
            <div className="absolute h-[768px] w-[768px]" style={{ left: `calc(50% - ${tile.ox}px)`, top: `calc(50% - ${tile.oy}px)` }}>
              {tile.tiles.map((x) => <img key={x.k} src={x.src} alt="" className="absolute h-[256px] w-[256px] max-w-none" style={{ left: x.left, top: x.top }} />)}
            </div>
            <span className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-full place-items-center rounded-full bg-pr text-white ring-2 ring-white"><Icon name="Store" size={15} /></span>
            <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[11.5px] font-semibold">{r.accuracy_m ? `±${r.accuracy_m} m` : 'map'} ↗</span>
          </a>
        </div>
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="text-[12.5px] text-fg-3">{ago(r.created_at)} · {r.lat.toFixed(5)}, {r.lng.toFixed(5)}</div>
            {!waiting && <span className="rounded-full bg-d-2 px-2.5 py-1 text-[12px] font-semibold capitalize">{r.status}</span>}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <input className={input} value={f.name} disabled={!waiting} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name (English)" />
            <input className={`${input} font-kn`} value={f.name_kn} disabled={!waiting} onChange={(e) => setF({ ...f, name_kn: e.target.value })} placeholder="Name (Kannada)" />
            <select className={input} value={f.category} disabled={!waiting} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input className={input} value={f.village} disabled={!waiting} onChange={(e) => setF({ ...f, village: e.target.value })} placeholder="Village / area" />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a href={`tel:+91${r.phone}`} className="dbtn h-11 bg-sky px-4 text-[15px] text-fg"><Icon name="Phone" size={17} />{phoneFmt(r.phone)}</a>
            {r.near?.length ? (
              <span className="rounded-full bg-d-2 px-3 py-1.5 text-[12.5px] font-semibold">
                Nearby: {r.near.map((s) => `${s.name} (${s.dist_m} m)`).join(', ')}
              </span>
            ) : <span className="text-[12.5px] text-fg-3">No other shop within 250 m</span>}
          </div>
          {r.note && <div className="mt-2 text-[13px] text-fg-3">Note: {r.note}</div>}

          {waiting && (
            <>
              <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-d-bg p-3 text-[14.5px] ring-1 ring-black/[.06]">
                <input type="checkbox" checked={called} onChange={(e) => setCalled(e.target.checked)} className="h-5 w-5 accent-[#0B1F3A]" />
                I called this number and the owner confirmed the shop and the place
              </label>
              {rejecting ? (
                <div className="mt-3 flex gap-2">
                  <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why (the shopkeeper sees this)" autoFocus />
                  <button onClick={() => act('reject')} disabled={!!busy} className="dbtn-dark h-11 shrink-0 px-4 text-[14px]">{busy === 'reject' ? <Icon name="Loader2" size={16} className="animate-spin" /> : 'Reject'}</button>
                  <button onClick={() => setRejecting(false)} className="h-11 shrink-0 px-2 text-[14px] text-fg-3">Back</button>
                </div>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button onClick={() => act('approve')} disabled={!called || !!busy || !(f.name || f.name_kn)} className="dbtn-white h-12 flex-1 text-[15px]">
                    {busy === 'approve' ? <Icon name="Loader2" size={18} className="animate-spin" /> : <><Icon name="Check" size={18} strokeWidth={2.6} />Approve and open the shop</>}
                  </button>
                  <button onClick={() => setRejecting(true)} className="dbtn-dark h-12 px-5 text-[15px]">Reject</button>
                </div>
              )}
            </>
          )}
          {err && <div className="mt-2 text-[13.5px] font-semibold">{err}</div>}
        </div>
      </div>
    </article>
  );
}
