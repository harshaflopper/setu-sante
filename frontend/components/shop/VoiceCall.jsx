'use client';
// A live Kannada voice call with the shop's ElevenLabs agent (same setup as the hospital receptionist: Aisiri voice,
// Gemini 2.5 Flash, websocket so the browser sends the Origin header the agent's allowlist checks).
//   mode 'news'   : the agent reads today's 1-minute bulletin, then the shopkeeper can talk back
//   mode 'helper' : ask anything about the shop ("ಸಕ್ಕರೆ ಎಷ್ಟು ಇದೆ?", "ರವಿ ಎಷ್ಟು ಉದ್ರಿ?")
// The agent can only look things up; its tools read this shop with a 45-minute token from /api/shop/:id/voice.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ConversationProvider, useConversation } from '@elevenlabs/react';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { api } from '@/lib/client';
import { SPRING } from '@/components/ui/kit';

export function VoiceCall({ shop, mode = 'helper', open, onClose, onFail }) {
  return (
    <AnimatePresence>
      {open && (
        <ConversationProvider>
          <CallSheet shop={shop} mode={mode} onClose={onClose} onFail={onFail} />
        </ConversationProvider>
      )}
    </AnimatePresence>
  );
}

const ASK = {
  helper: [['ಸಕ್ಕರೆ ಎಷ್ಟು ಇದೆ?', 'How much sugar is left?'], ['ಯಾರು ಹೆಚ್ಚು ಉದ್ರಿ ಕೊಡಬೇಕು?', 'Who owes the most?'], ['ಇವತ್ತು ಏನು ತರಬೇಕು?', 'What should I bring today?']],
  news: [['ಇನ್ನೊಮ್ಮೆ ನಿಧಾನವಾಗಿ ಹೇಳಿ', 'Say it again slowly'], ['ಜನ ಏನು ಹುಡುಕಿದರು?', 'What did people look for?'], ['ಉದ್ರಿ ಎಷ್ಟು ಬಾಕಿ?', 'How much udhaar is pending?']],
};

function CallSheet({ shop, mode, onClose, onFail }) {
  const { t, pick, lang } = useT();
  const [lines, setLines] = useState([]);
  const [err, setErr] = useState(null);
  const [secs, setSecs] = useState(0);
  const started = useRef(false);
  const endRef = useRef(null);

  const conv = useConversation({
    onMessage: ({ message, role }) => { if (message?.trim()) setLines((l) => [...l.slice(-30), { id: `${Date.now()}-${l.length}`, role, text: message }]); },
    onError: (m) => setErr(m || t('vc_failed')),
  });
  const { status, isSpeaking, isMuted, setMuted, startSession, endSession } = conv;
  const live = status === 'connected';

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch { setErr(t('vc_mic')); return; }
      try {
        const s = await api(`shop/${shop.id}/voice${mode === 'news' ? '?mode=news' : ''}`);
        await startSession({
          agentId: s.agent_id, connectionType: 'websocket', dynamicVariables: s.vars,
          ...(lang === 'en' ? { overrides: { agent: { language: 'en' } } } : {}),
        });
      } catch (e) { setErr(e?.message || t('vc_failed')); onFail?.(); }
    })();
    return () => { try { endSession(); } catch {} };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!live) return undefined; const id = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(id); }, [live]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [lines]);

  const close = () => { try { endSession(); } catch {} onClose(); };
  const said = status === 'connecting' || (!live && !err) ? t('vc_connecting') : err ? err : isSpeaking ? t('vc_speaking') : t('vc_listening');
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <motion.div className="fixed inset-0 z-[70] flex flex-col bg-fg/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label={t('close')} className="flex-1" onClick={close} />
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={SPRING}
        className="mx-auto w-full max-w-[520px] rounded-t-[32px] bg-d-bg px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5 shadow-[0_-12px_40px_rgba(11,31,58,.18)]">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[18px] font-bold">{t(mode === 'news' ? 'vc_news' : 'vc_helper')}</span>
            <span className="block truncate text-[13.5px] text-fg-2">{pick(shop.name, shop.name_kn)}</span>
          </span>
          <span className="num rounded-full bg-sky-light px-3 py-1 text-[13px] font-semibold">{live ? clock : '•••'}</span>
        </div>

        {/* the voice: a sky ring that breathes while Aisiri speaks */}
        <div className="relative mx-auto mt-6 grid h-[132px] w-[132px] place-items-center">
          {live && [0, 1].map((k) => (
            <motion.span key={k} className="absolute inset-0 rounded-full bg-sky"
              animate={isSpeaking ? { scale: [1, 1.28 + k * 0.14], opacity: [0.5, 0] } : { scale: 1, opacity: 0.18 }}
              transition={isSpeaking ? { duration: 1.4, repeat: Infinity, delay: k * 0.5, ease: 'easeOut' } : { duration: 0.3 }} />
          ))}
          <span className={`relative grid h-[104px] w-[104px] place-items-center rounded-full text-white shadow-pr ${err ? 'bg-hot' : 'bg-pr'}`}>
            {status === 'connecting' || (!live && !err)
              ? <Icon name="Loader2" size={38} className="animate-spin" />
              : <Icon name={err ? 'PhoneOff' : isSpeaking ? 'AudioLines' : 'Mic'} size={40} />}
          </span>
        </div>
        <div className="mt-4 text-center text-[16px] font-semibold text-fg-2" aria-live="polite">{said}</div>

        {/* what was said, like a call transcript */}
        <div className="mt-4 max-h-[30vh] space-y-2 overflow-y-auto">
          {lines.map((l) => (
            <div key={l.id} className={`flex ${l.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <span className={`max-w-[85%] rounded-[18px] px-3.5 py-2 text-[15px] leading-snug ${l.role === 'user' ? 'rounded-br-[6px] bg-pr text-white' : 'rounded-bl-[6px] bg-d-1 ring-1 ring-black/[.06]'}`}>{l.text}</span>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* things you can say, so nobody is stuck wondering what to ask */}
        {live && lines.length < 3 && (
          <div className="mt-3">
            <div className="text-[13px] font-semibold text-fg-3">{t('vc_try')}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ASK[mode].map(([kn, en]) => <span key={en} className="rounded-full bg-sky-pale px-3 py-1.5 text-[13.5px] font-medium">“{pick(en, kn)}”</span>)}
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button onClick={() => setMuted(!isMuted)} disabled={!live}
            className="flex h-14 items-center justify-center gap-2 rounded-full bg-d-1 text-[16px] font-bold ring-1 ring-black/[.08] active:bg-d-2 disabled:opacity-40">
            <Icon name={isMuted ? 'MicOff' : 'Mic'} size={20} />{t(isMuted ? 'vc_unmute' : 'vc_mute')}
          </button>
          <button onClick={close} className="flex h-14 items-center justify-center gap-2 rounded-full bg-pr text-[16px] font-bold text-white shadow-pr active:bg-pr-2">
            <Icon name="PhoneOff" size={20} />{t('vc_end')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
