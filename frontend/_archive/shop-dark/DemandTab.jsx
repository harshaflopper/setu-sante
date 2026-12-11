'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import SetuMap from '@/components/map/SetuMap';
import { ShopPin } from '@/components/map/ShopPin';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { api } from '@/lib/client';
import { fmtQty } from '@/lib/units';

/** 3D demand radar: hexagon columns of what people searched around the shop. Taller = more searches, amber/red = could not find it. */
export function DemandTab({ shop, version, livePing }) {
  const { t, pick } = useT();
  const mapRef = useRef(null);
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  useEffect(() => { api(`shop/${shop.id}/demand?radius=6000&days=${days}`).then(setData).catch(() => {}); }, [shop.id, days, version]);
  useEffect(() => { if (livePing) mapRef.current?.pulse({ lat: livePing.lat, lng: livePing.lng, color: livePing.found ? '#2DD4BF' : '#FBBF24', label: livePing.q }); }, [livePing]);

  const hex = useMemo(() => data ? { points: data.points.map((p) => ({ lat: p.lat, lng: p.lng, found: p.found, name: p.name })), center: [shop.lng, shop.lat], size: 280, height: 1300 } : null, [data, shop.lat, shop.lng]);
  const pins = useMemo(() => [{ ...shop, pin: { state: 'home' } }], [shop]);

  return (
    <div className="relative h-[calc(100dvh-64px)] overflow-hidden">
      <SetuMap ref={mapRef} center={{ lat: shop.lat + 0.004, lng: shop.lng }} me={null} theme="night" shops={pins} initialZoom={12.6}
        renderPin={(s) => <ShopPin shop={s} night pick={pick} />} hex={hex} padding={{ top: 0, bottom: 260, left: 0, right: 0 }}
        onReady={(m) => setTimeout(() => m.easeTo({ pitch: 58, bearing: -28, duration: 2400 }), 400)} />
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-night via-night/70 to-transparent p-4 pb-10 text-white">
        <div className="text-[20px] font-extrabold">{t('demand_radar')}</div>
        <div className="text-[13px] text-white/60">{t('demand_sub')}</div>
        <div className="pointer-events-auto mt-3 flex items-center gap-2">
          {[7, 30].map((d) => <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1.5 text-[12px] font-bold ${days === d ? 'bg-white text-night' : 'bg-white/10'}`}>{d}d</button>)}
          <span className="ml-auto flex items-center gap-3 text-[11.5px]">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#3BA796]" />{t('found_label')}</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />{t('missed_label')}</span>
          </span>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 max-h-[260px] overflow-y-auto rounded-t-3xl bg-night-800/95 p-4 pb-24 text-white backdrop-blur-xl thin-scroll">
        {(data?.list || []).slice(0, 8).map((d, i) => {
          const miss = Number(d.not_found) / Math.max(1, Number(d.searches));
          return (
            <motion.div key={d.item_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 + i * 0.06 }} className="flex items-center gap-3 py-2">
              <div className="w-5 text-center text-[12px] font-bold text-white/40">{i + 1}</div>
              <div className={`grid h-9 w-9 place-items-center rounded-xl ${miss > 0.5 ? 'bg-amber-500/20 text-amber-300' : 'bg-teal-400/15 text-teal-300'}`}><Icon name={d.icon} size={17} /></div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{pick(d.name, d.name_kn)}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><motion.div initial={{ width: 0 }} animate={{ width: `${(Number(d.searches) / Number(data.list[0].searches)) * 100}%` }} transition={{ delay: 0.8 + i * 0.06 }} className={`h-full rounded-full ${miss > 0.5 ? 'bg-gradient-to-r from-amber-400 to-red-500' : 'bg-teal-400'}`} /></div>
              </div>
              <div className="w-16 text-right text-[12px]"><div className="font-bold tabular">{d.searches}</div><div className="text-white/50">{Number(d.have_qty) > 0 ? fmtQty(d.have_qty, d.unit) : t('you_dont')}</div></div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
