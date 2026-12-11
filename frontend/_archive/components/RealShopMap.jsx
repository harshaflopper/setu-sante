'use client';

import React, { useState, useEffect } from 'react';
import { Compass, Store, Navigation, Phone, ExternalLink, CheckCircle2, XCircle, Zap } from 'lucide-react';

export default function RealShopMap({ shopResults, selectedShopId, onSelectNavigate }) {
  const [activeShop, setActiveShop] = useState(null);

  useEffect(() => {
    if (selectedShopId && shopResults) {
      const match = shopResults.find(item => item.shop.shop_id === selectedShopId);
      if (match) setActiveShop(match);
    } else if (shopResults && shopResults.length > 0) {
      setActiveShop(shopResults[0]);
    }
  }, [selectedShopId, shopResults]);

  if (!shopResults || shopResults.length === 0) return null;

  const currentShop = activeShop || shopResults[0];
  const { shop, matched_products = [] } = currentShop;
  const firstProd = matched_products[0] || {};
  const isInStock = firstProd.is_in_stock;

  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=77.5800%2C12.9600%2C77.6100%2C12.9800&layer=mapnik&marker=${shop.lat}%2C${shop.lng}`;

  const handleLaunchMaps = (s) => {
    if (onSelectNavigate) {
      onSelectNavigate(s);
    } else {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`, '_blank');
    }
  };

  return (
    <div className="bg-white/70 backdrop-blur-xl rounded-3xl p-4 border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col gap-4 animate-in fade-in relative z-20">
      
      {/* MAP HEADER */}
      <div className="flex items-center justify-between border-b border-slate-100/80 pb-3">
        <div className="flex items-center gap-2 font-heading font-extrabold text-sm text-slate-900">
          <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center">
            <Compass className="w-4 h-4 text-emerald-600" />
          </div>
          <span>OpenStreetMap GIS Radar</span>
        </div>
        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 shadow-sm">
          2.5 km Radius
        </span>
      </div>

      {/* MAP CONTAINER */}
      <div className="relative w-full h-[260px] rounded-2xl overflow-hidden border-2 border-slate-200/60 bg-slate-100 shadow-inner group">
        <iframe
          title="OpenStreetMap Local Market"
          width="100%"
          height="100%"
          frameBorder="0"
          scrolling="no"
          src={osmEmbedUrl}
          className="w-full h-full min-h-[260px] grayscale-[0.2] contrast-125 opacity-90 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700"
        />
        
        {/* SHOP MARKER CHIPS WITH DIRECT NAVIGATION ON CLICK */}
        <div className="absolute top-2 left-2 right-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pointer-events-auto">
          {shopResults.map((item) => {
            const s = item.shop;
            const isSel = s.shop_id === shop.shop_id;
            return (
              <button
                key={s.shop_id}
                type="button"
                onClick={() => {
                  setActiveShop(item);
                  handleLaunchMaps(s);
                }}
                className={`px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 shrink-0 transition-all border shadow-sm backdrop-blur-md ${
                  isSel
                    ? 'bg-slate-950 text-emerald-400 border-emerald-500 ring-2 ring-emerald-500/30'
                    : 'bg-white/95 text-slate-800 border-slate-300'
                }`}
              >
                <Store className="w-3 h-3 text-emerald-600" />
                <span>{s.shop_name}</span>
                <span className="opacity-80">({s.distance_km}km)</span>
              </button>
            );
          })}
        </div>

        {/* BOTTOM DIRECT NAVIGATION BAR OVERLAY */}
        <div className="absolute bottom-2 left-2 right-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => handleLaunchMaps(shop)}
            className="w-full bg-slate-900/90 backdrop-blur-md hover:bg-slate-900 text-white px-4 py-3 rounded-xl text-xs font-extrabold flex items-center justify-between shadow-xl transition-all group/nav"
          >
            <span className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Navigation className="w-3.5 h-3.5 text-emerald-400 group-hover/nav:animate-bounce" />
              </div>
              <span>Navigate to {shop.shop_name}</span>
            </span>
            <span className="text-[10px] bg-emerald-600 px-2.5 py-1 rounded-lg font-black tracking-wide shadow-sm">
              GO →
            </span>
          </button>
        </div>
      </div>

      {/* ACTIVE SHOP SUMMARY CARD */}
      <div className="bg-gradient-to-b from-white to-slate-50/50 rounded-2xl p-4 border border-slate-200/80 flex flex-col gap-3 shadow-sm relative overflow-hidden">
        {shop.is_primary && (
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-400/10 rounded-full blur-xl pointer-events-none" />
        )}
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex flex-col gap-1">
            <h4 className="font-heading font-extrabold text-slate-900 text-sm">
              {shop.shop_name}
            </h4>
            <span className="text-xs text-slate-500 font-semibold">
              {shop.address} <br/> <strong className="text-emerald-600 mt-0.5 inline-block">{shop.distance_km} km away</strong>
            </span>
          </div>
          <span className="font-black text-lg text-emerald-700 bg-emerald-50/50 backdrop-blur-sm px-2.5 py-1 rounded-xl border border-emerald-100/50 shadow-sm shrink-0">
            ₹{firstProd.selling_price}
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleLaunchMaps(shop)}
          className="w-full min-h-[44px] bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-heading font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-all border border-emerald-400/20"
        >
          <Navigation className="w-4 h-4 text-white" />
          <span>Launch In-App Navigation →</span>
        </button>
      </div>

    </div>
  );
}
