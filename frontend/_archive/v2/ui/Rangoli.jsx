'use client';
// A dot rangoli that listens and speaks. It blooms with the voice level (0..1).
import { useEffect, useRef } from 'react';

const RINGS = [
  { n: 1, r: 0 },
  { n: 8, r: 16 },
  { n: 16, r: 31 },
  { n: 24, r: 46 },
  { n: 32, r: 60 },
];

export default function Rangoli({ level = 0, mode = 'listen', size = 220 }) {
  const ringRefs = useRef([]);
  const petalRef = useRef(null);
  const target = useRef(level);
  const current = useRef(0);
  target.current = level;

  useEffect(() => {
    let raf;
    const start = performance.now();
    const loop = (t) => {
      const time = (t - start) / 1000;
      current.current += (target.current - current.current) * 0.18;
      const lv = current.current;
      ringRefs.current.forEach((g, i) => {
        if (!g) return;
        const breathe = Math.sin(time * 1.6 - i * 0.6) * 0.03;
        const s = 1 + breathe + lv * 0.28 * (i / RINGS.length + 0.2);
        const rot = (i % 2 ? -1 : 1) * time * (4 + i * 2) * (0.3 + lv);
        g.setAttribute('transform', `rotate(${rot}) scale(${s})`);
      });
      if (petalRef.current) {
        const s = 0.92 + lv * 0.3 + Math.sin(time * 1.2) * 0.02;
        petalRef.current.setAttribute('transform', `rotate(${time * 6}) scale(${s})`);
        petalRef.current.setAttribute('opacity', String(0.35 + lv * 0.6));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const main = mode === 'speak' ? '#C2272D' : '#E9A912';
  const second = '#1F2A5C';

  return (
    <svg viewBox="-72 -72 144 144" width={size} height={size} aria-hidden="true">
      <g ref={petalRef}>
        {Array.from({ length: 8 }).map((_, i) => (
          <path
            key={i}
            d="M0 0 C 12 -20, 12 -40, 0 -54 C -12 -40, -12 -20, 0 0 Z"
            transform={`rotate(${i * 45})`}
            fill="none"
            stroke={main}
            strokeWidth="1.6"
          />
        ))}
      </g>
      {RINGS.map((ring, i) => (
        <g key={i} ref={(el) => (ringRefs.current[i] = el)}>
          {Array.from({ length: ring.n }).map((_, j) => {
            const a = (j / ring.n) * Math.PI * 2;
            return (
              <circle
                key={j}
                cx={+(Math.cos(a) * ring.r).toFixed(2)}
                cy={+(Math.sin(a) * ring.r).toFixed(2)}
                r={i === 0 ? 5 : 2.6 + (i % 2) * 0.6}
                fill={i % 2 ? main : second}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}
