'use client';
import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import QRCode from 'qrcode';

export function CountUp({ value, prefix = '₹', className = '' }) {
  const [v, setV] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const c = animate(prev.current, Number(value) || 0, { duration: 1.1, ease: 'easeOut', onUpdate: (x) => setV(x) });
    prev.current = Number(value) || 0;
    return () => c.stop();
  }, [value]);
  return <span className={`tabular ${className}`}>{prefix}{Math.round(v).toLocaleString('en-IN')}</span>;
}

export function QR({ text, size = 180 }) {
  const [src, setSrc] = useState('');
  useEffect(() => { if (text) QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: '#0B1220', light: '#FFFFFF' } }).then(setSrc); }, [text, size]);
  return src ? <img src={src} alt="UPI QR" width={size} height={size} className="rounded-xl" /> : <div style={{ width: size, height: size }} className="skeleton" />;
}

export function Stepper({ value, onChange, step = 1, min = 0, unit, big = false }) {
  const n = Number(value) || 0;
  const s = big ? 'h-12 w-12' : 'h-9 w-9';
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={() => onChange(Math.max(min, Math.round((n - step) * 1000) / 1000))} className={`${s} grid place-items-center rounded-xl bg-d-3 text-lg font-semibold text-fg active:scale-90`}>−</button>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        className={`${big ? 'w-20 text-2xl' : 'w-14 text-[15px]'} rounded-lg bg-transparent text-center font-semibold tabular text-fg outline-none focus:bg-d-2`} />
      <button type="button" onClick={() => onChange(Math.round((n + step) * 1000) / 1000)} className={`${s} grid place-items-center rounded-xl bg-d-3 text-lg font-semibold text-fg active:scale-90`}>+</button>
      {unit && <span className="ml-0.5 text-[13px] font-medium text-fg-3">{unit}</span>}
    </div>
  );
}

export const stepFor = (unit) => ({ kg: 0.5, l: 0.5, g: 50, ml: 100, m: 1, ft: 1 }[unit] || 1);
