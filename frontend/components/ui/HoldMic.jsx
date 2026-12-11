'use client';
// Hold-to-speak button with a live waveform. Calls onAudio(dataUrl) when released (min 0.5 s, max 25 s).
import { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { vibrate } from '@/lib/client';
import { record } from '@/lib/media';

export function HoldMic({ onAudio, busy, label, className = '', dark = true }) {
  const { t } = useT();
  const toast = useToast();
  const ref = useRef(null);
  const [rec, setRec] = useState(null);

  async function start(e) {
    e.preventDefault();
    if (ref.current || busy) return;
    try {
      const r = await record();
      ref.current = { r, at: Date.now() };
      vibrate(15);
      const bars = Array(28).fill(0.08);
      setRec({ bars });
      const tick = () => {
        if (!ref.current) return;
        bars.push(Math.max(0.08, r.level())); bars.shift();
        setRec({ bars: [...bars] });
        if (Date.now() - ref.current.at > 25000) return end();
        requestAnimationFrame(tick);
      };
      tick();
    } catch { toast({ title: t('mic_denied'), tone: 'bad' }); }
  }
  async function end() {
    const cur = ref.current;
    ref.current = null;
    setRec(null);
    if (!cur) return;
    if (Date.now() - cur.at < 500) { cur.r.cancel(); toast({ title: t('iv_hold'), body: t('iv_hold_s') }); return; }
    onAudio(await cur.r.stop());
  }

  return (
    <button onPointerDown={start} onPointerUp={end} onPointerLeave={() => ref.current && end()} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}
      disabled={busy}
      className={`relative flex touch-none select-none items-center justify-center gap-2.5 overflow-hidden rounded-2xl transition disabled:opacity-60 ${rec ? 'scale-[1.02] bg-pr text-white' : dark ? 'bg-pr text-white' : 'bg-d-2 text-fg'} ${className}`}>
      {rec ? (
        <span className="flex h-8 items-center gap-[3px]">{rec.bars.map((b, i) => <span key={i} className="w-[3px] rounded-full bg-d-bg" style={{ height: `${Math.round(b * 100)}%` }} />)}</span>
      ) : busy ? (
        <><span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /><span className="text-[15.5px] font-semibold">{t('understanding')}</span></>
      ) : (<><Icon name="Mic" size={22} /><span className="text-[15.5px] font-semibold">{label || t('iv_hold')}</span></>)}
    </button>
  );
}
