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
import { SaathiMark } from '@/components/ui/SaathiMark';

export function VoiceCall({ shop, mode = 'helper', open, onClose, onFail, tools }) {
  return (
    <AnimatePresence>
      {open && (
        <ConversationProvider>
          <CallSheet shop={shop} mode={mode} onClose={onClose} onFail={onFail} tools={tools} />
        </ConversationProvider>
      )}
    </AnimatePresence>
  );
}

const ASK = {
  helper: [['ಹೊಸ ಸಾಮಾನು ಬಂದಿದೆ, ಹೇಗೆ ಹಾಕಲಿ?', 'New goods came, how do I add them?'], ['ಬಿಲ್ ಮಾಡು', 'Make a bill'], ['ಯಾರು ಹೆಚ್ಚು ಉದ್ರಿ ಕೊಡಬೇಕು?', 'Who owes the most?'], ['ತಟ್ಟೆ ಬೆಲೆ 120 ಮಾಡು', 'Make the plate price 120']],
  news: [['ಇನ್ನೊಮ್ಮೆ ನಿಧಾನವಾಗಿ ಹೇಳಿ', 'Say it again slowly'], ['ಜನ ಏನು ಹುಡುಕಿದರು?', 'What did people look for?'], ['ಉದ್ರಿ ಎಷ್ಟು ಬಾಕಿ?', 'How much udhaar is pending?']],
};

// Only one call may exist at a time, across the whole app. A second tap while a call is connecting or live is ignored,
// so two agents can never talk over each other.
let ACTIVE = null;

function CallSheet({ shop, mode, onClose, onFail, tools }) {
  const { t, pick, lang } = useT();
  const [err, setErr] = useState(null);
  const [secs, setSecs] = useState(0);
  const started = useRef(false);
  const gone = useRef(false);          // the sheet was closed; anything that connects after this is hung up at once
  const token = useRef({});
  const [mini, setMini] = useState(false);  // a screen was opened for the shopkeeper: the call shrinks to a bar on top
  const toolsRef = useRef(tools); toolsRef.current = tools;

  const conv = useConversation({
    onError: (m) => setErr(m || t('vc_failed')),
    onDisconnect: (d) => { if (!gone.current && d?.reason === 'error') setErr(d.message || t('vc_failed')); },
  });
  const { status, isSpeaking, isMuted, setMuted, startSession, endSession } = conv;
  const live = status === 'connected';
  const hangUp = () => { try { endSession(); } catch {} if (ACTIVE === token.current) ACTIVE = null; };

  useEffect(() => {
    if (started.current) return undefined;
    started.current = true;
    if (ACTIVE) { onClose(); return undefined; }
    ACTIVE = token.current;
    (async () => {
      try {
        const [mic, s] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null),
          api(`shop/${shop.id}/voice${mode === 'news' ? '?mode=news' : ''}`),
        ]);
        mic?.getTracks().forEach((tr) => tr.stop());       // only a permission check; the SDK opens its own mic
        if (!mic) { setErr(t('vc_mic')); hangUp(); return; }
        if (gone.current) { hangUp(); return; }
        // every tool the agent can call runs here, on this phone; the screen it opens stays visible under a small call bar
        const clientTools = Object.fromEntries(Object.entries(toolsRef.current || {}).map(([name, fn]) => [name, async (params) => {
          setMini(true);
          try { return await toolsRef.current[name](params || {}); } catch (e) { return `failed: ${e?.message || 'error'}`; }
        }]));
        await startSession({
          agentId: s.agent_id, connectionType: 'websocket', dynamicVariables: { ...s.vars, call_lang: lang },
          clientTools,
          // one language for the whole call, the first words included
          ...(lang === 'en' ? { overrides: { agent: { language: 'en', ...(mode === 'helper' ? { firstMessage: "Hello, I'm Setu Saathi. Tell me what you want to do, and I'll show you." } : {}) } } } : {}),
        });
        if (gone.current) hangUp();                          // closed while it was connecting
      } catch (e) { if (!gone.current) { setErr(e?.message || t('vc_failed')); onFail?.(); } hangUp(); }
    })();
    return () => { gone.current = true; hangUp(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // safety net: if the page is hidden or left, the call ends too
  useEffect(() => {
    const off = () => { gone.current = true; hangUp(); };
    window.addEventListener('pagehide', off);
    return () => window.removeEventListener('pagehide', off);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!live) return undefined; const id = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(id); }, [live]);

  const close = () => { gone.current = true; hangUp(); onClose(); };
  const said = status === 'connecting' || (!live && !err) ? t('vc_connecting') : err ? err : isSpeaking ? t('vc_speaking') : t('vc_listening');
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  if (mini) {
    return (
      <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }} transition={SPRING}
        className="fixed inset-x-0 top-[max(8px,env(safe-area-inset-top))] z-[90] mx-auto flex w-[calc(100%-24px)] max-w-[496px] items-center gap-2.5 rounded-full bg-pr py-1.5 pl-1.5 pr-1.5 text-white shadow-pr">
        <button onClick={() => setMini(false)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky text-pr">
            {isSpeaking && <motion.span className="absolute inset-0 rounded-full bg-sky" animate={{ scale: [1, 1.35], opacity: [0.6, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />}
            <SaathiMark size={22} className="relative" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14.5px] font-bold">{t('saathi')}</span>
            <span className="block truncate text-[12px] text-white/75">{said}</span>
          </span>
        </button>
        <span className="num text-[12.5px] text-white/75">{live ? clock : ''}</span>
        <button onClick={close} aria-label={t('vc_end')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-pr active:scale-95"><Icon name="PhoneOff" size={18} /></button>
      </motion.div>
    );
  }

  return (
    <motion.div className="fixed inset-0 z-[70] flex flex-col bg-fg/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button aria-label={t('close')} className="flex-1" onClick={close} />
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={SPRING}
        className="mx-auto w-full max-w-[520px] rounded-t-[32px] bg-d-bg px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5 shadow-[0_-12px_40px_rgba(11,31,58,.18)]">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[18px] font-bold">{t(mode === 'news' ? 'vc_news' : 'saathi')}</span>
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
              : err ? <Icon name="PhoneOff" size={40} /> : <SaathiMark size={52} />}
          </span>
        </div>
        <div className="mt-4 text-center text-[16px] font-semibold text-fg-2" aria-live="polite">{said}</div>

        {/* things you can say, so nobody is stuck wondering what to ask */}
        {live && secs < 25 && (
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
