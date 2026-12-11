'use client';

import React, { useState, useEffect } from 'react';
import { 
  Navigation, 
  MapPin, 
  ArrowUp, 
  ArrowUpRight, 
  ArrowUpLeft, 
  X,
  Phone,
  Clock,
  ShieldCheck,
  MoreVertical,
  Store
} from 'lucide-react';

export default function SimulatedNavigation({ targetShop, onExit }) {
  // Use realistic starting distance based on DB shop distance (default 1.2km)
  const dist = targetShop?.distance_km || 1.2;
  const etaMins = Math.ceil(dist * 5); // Rough city estimate: 5 mins per km
  
  const [progress, setProgress] = useState(15);
  const [eta, setEta] = useState(etaMins);
  const [distanceLeft, setDistanceLeft] = useState(dist);
  const [instruction, setInstruction] = useState('Head towards the shop');
  const [icon, setIcon] = useState(<ArrowUp className="w-8 h-8 text-white" />);

  // Calculate fake user start location based on distance
  const shopLat = targetShop?.lat || 12.9716;
  const shopLng = targetShop?.lng || 77.5946;
  // approx 0.009 degrees per km
  const startLat = shopLat - (0.007 * dist);
  const startLng = shopLng - (0.007 * dist);

  // Use Google Maps classic embed which supports routing (blue line) without API key
  const mapEmbedUrl = `https://maps.google.com/maps?saddr=${startLat},${startLng}&daddr=${shopLat},${shopLng}&output=embed&z=15&t=m`;

  // Static view (Timer stopped as requested)
  useEffect(() => {
    setDistanceLeft(dist);
    setEta(etaMins);
    setInstruction(`Head towards ${targetShop?.shop_name || 'Store'}`);
  }, [targetShop, dist, etaMins]);

  const CheckCircleIcon = (props) => (
    <svg {...props} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );

  return (
    <div className="absolute inset-0 z-[100] bg-slate-900 flex flex-col animate-in slide-in-from-bottom duration-300 overflow-hidden font-sans">
      
      {/* REAL MAPS BACKGROUND WITH ROUTE PATH */}
      <div className="absolute inset-0 overflow-hidden pointer-events-auto bg-emerald-50">
        <iframe
          title="Navigation Map"
          width="100%"
          height="100%"
          frameBorder="0"
          scrolling="no"
          src={mapEmbedUrl}
          className="w-full h-full border-0"
        />
      </div>

      {/* TOP INSTRUCTION HUD */}
      <div className="relative z-20 m-3 bg-emerald-700/95 backdrop-blur-xl border border-emerald-500/50 rounded-3xl p-3.5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-emerald-800 rounded-2xl flex items-center justify-center shrink-0 shadow-inner">
            {icon}
          </div>
          <div className="flex flex-col flex-1 truncate">
            <span className="text-emerald-100 text-[9px] font-black tracking-widest uppercase mb-0.5">Next Turn</span>
            <span className="text-white font-extrabold text-lg leading-tight truncate">
              {instruction}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1" />

      {/* BOTTOM HUD (ETA, Store Info) */}
      <div className="relative z-20 bg-white rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.1)] p-4 border-t border-slate-200">
        
        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-slate-100 rounded-full mb-4 overflow-hidden">
          <div 
            className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-end justify-between mb-4">
          <div className="flex flex-col">
            <span className="text-emerald-600 text-3xl font-black tracking-tighter">
              {eta} <span className="text-lg">min</span>
            </span>
            <span className="text-slate-500 font-bold text-xs">
              {distanceLeft} km • {new Date(Date.now() + eta * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          
          <button 
            onClick={onExit}
            className="w-10 h-10 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center hover:bg-rose-200 transition-colors shadow-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Store Card */}
        <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 flex items-center justify-between">
          <div className="flex flex-col gap-1 max-w-[65%]">
            <span className="font-extrabold text-slate-900 text-sm truncate">
              {targetShop?.shop_name || 'Local Store'}
            </span>
            <div className="flex items-center gap-1 text-[10px] text-slate-500 font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Verified DB Shop</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {targetShop?.phone && (
              <a href={`tel:${targetShop.phone}`} className="w-9 h-9 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center border border-emerald-200 shadow-sm">
                <Phone className="w-3.5 h-3.5" />
              </a>
            )}
            <button className="w-9 h-9 bg-white text-slate-400 rounded-full flex items-center justify-center border border-slate-200 shadow-sm">
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
