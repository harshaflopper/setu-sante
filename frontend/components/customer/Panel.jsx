'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useAnimationControls, useDragControls } from 'framer-motion';

const isWide = () => typeof window !== 'undefined' && window.innerWidth >= 1024;

/**
 * Phones: draggable bottom sheet with three heights (peek / half / full).
 * Laptops: a floating panel on the left. Reports the space it covers so the map can re-centre.
 */
export function Panel({ snap, onSnap, onCover, header, wideTop, children, peekH = 168 }) {
  const [wide, setWide] = useState(false);
  const [vh, setVh] = useState(800);
  const ctl = useAnimationControls();
  const drag = useDragControls();
  const scroller = useRef(null);

  useLayoutEffect(() => {
    const f = () => { setWide(isWide()); setVh(window.innerHeight); };
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  const heights = { peek: peekH, half: Math.round(vh * 0.56), full: Math.round(vh * 0.9) };
  const h = heights[snap] || heights.half;

  useEffect(() => {
    if (wide) { onCover?.({ bottom: 0, left: 440 }); document.documentElement.style.setProperty('--sheet-h', '0px'); return; }
    ctl.start({ y: heights.full - h, transition: { type: 'spring', damping: 32, stiffness: 300 } });
    onCover?.({ bottom: Math.min(h, heights.half), left: 0 });
    document.documentElement.style.setProperty('--sheet-h', `${Math.min(h, heights.half)}px`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, wide, vh, peekH]);

  if (wide) {
    return (
      <div className="fixed left-4 top-4 bottom-4 z-30 flex w-[420px] flex-col overflow-hidden rounded-[28px] bg-d-bg text-fg ring-1 ring-black/[.08] shadow-[0_20px_60px_rgba(17,19,24,.14)]">
        {wideTop}
        {header}
        <div ref={scroller} className="flex-1 overflow-y-auto thin-scroll">{children}</div>
      </div>
    );
  }

  return (
    <motion.div
      className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[560px] flex-col rounded-t-[28px] bg-d-bg text-fg ring-1 ring-black/[.08] shadow-[0_-12px_40px_rgba(17,19,24,.14)]"
      style={{ height: heights.full }}
      initial={{ y: heights.full - heights.peek }}
      animate={ctl}
      drag="y"
      dragConstraints={{ top: 0, bottom: heights.full - heights.peek }}
      dragElastic={0.08}
      dragListener={false}
      dragControls={drag}
      onDragEnd={(_, info) => {
        const cur = heights.full - h + info.offset.y;
        const visible = heights.full - cur;
        const v = info.velocity.y;
        let next;
        if (v < -500) next = snap === 'peek' ? 'half' : 'full';
        else if (v > 500) next = snap === 'full' ? 'half' : 'peek';
        else next = Object.entries(heights).sort((a, b) => Math.abs(a[1] - visible) - Math.abs(b[1] - visible))[0][0];
        if (next === snap) ctl.start({ y: heights.full - h });
        onSnap(next);
      }}>
      <div className="touch-none cursor-grab active:cursor-grabbing" onPointerDown={(e) => drag.start(e)}>
        <div className="flex justify-center pt-2.5 pb-1.5"><div className="h-1 w-10 rounded-full bg-d-4" /></div>
        {header}
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar pb-[env(safe-area-inset-bottom)]"
        ref={scroller} style={{ maxHeight: h - 24 }}>
        {children}
      </div>
    </motion.div>
  );
}
