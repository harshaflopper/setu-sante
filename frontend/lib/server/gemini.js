// Gemini REST helper: structured JSON out of text, images or audio.
import 'server-only';

// Main model first. Others are backups: they start when the one before fails, or after `hedgeMs` if it is slow.
// gemini-2.5-flash is not given to new accounts (404, fails at once, so the next model starts immediately);
// gemini-flash-latest was dropped: it took over 30 s on every key (tested 2026-12-12).
const MODELS = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function bodyFor(model, body) {
  if (model.startsWith('gemini-2.5')) return body;
  return { ...body, generationConfig: { ...body.generationConfig, thinkingConfig: /^gemini-3/.test(model) ? { thinkingLevel: 'low' } : undefined } };
}

/**
 * parts: [{ text }, { inline_data: { mime_type, data } }]
 * schema: Gemini responseSchema (OpenAPI subset). Returns the parsed JSON.
 * Staggered race: first good answer wins, the rest are cancelled. Gemini often answers "high demand";
 * a village shopkeeper should not wait 30 s for one busy model.
 */
// Several keys: GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3 ... (or GEMINI_API_KEYS=a,b,c).
// When one key is out of quota or failing, the next key takes the same request at once.
export function geminiKeys() {
  const env = process.env;
  const list = [env.GEMINI_API_KEY, ...(env.GEMINI_API_KEYS || '').split(',')];
  for (let i = 2; i <= 9; i++) list.push(env[`GEMINI_API_KEY_${i}`]);
  return [...new Set(list.map((k) => (k || '').trim()).filter(Boolean))];
}
let turn = 0; // spread calls over the keys so one key does not hit its limit first

export async function geminiJSON({ system, parts, schema, timeoutMs = 45000, models = MODELS, hedgeMs = 5000 }) {
  const keys = geminiKeys();
  if (!keys.length) throw new Error('GEMINI_API_KEY missing');
  const start = turn++ % keys.length;
  const order = keys.map((_, i) => keys[(start + i) % keys.length]);
  // every model with the first key, then every model with the next key, and so on
  const tries = order.flatMap((key) => models.map((model) => ({ model, key })));
  // With audio, a strict responseSchema makes Gemini take ~40 s instead of ~5 s (measured 2026-12-12 on Kannada
  // voice notes, every flash model). So for audio the shape goes into the instructions and the reply is checked here.
  const hasAudio = parts.some((p) => /^audio\//.test(p?.inline_data?.mime_type || ''));
  const loose = schema && hasAudio;
  const sys = loose ? `${system || ''}\n\nReply with ONLY one JSON value matching this JSON schema (every required field present):\n${JSON.stringify(schema)}` : system;
  const body = {
    ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      ...(schema && !loose ? { responseSchema: schema } : {}),
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  return new Promise((resolve, reject) => {
    const ctrls = [];
    const timers = [];
    let next = 0, running = 0, done = false, lastErr = null;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      ctrls.forEach((c) => c.abort());
      fn(v);
    };
    const launch = () => {
      if (done || next >= tries.length) return;
      const { model, key } = tries[next++];
      const ctrl = new AbortController();
      ctrls.push(ctrl);
      running++;
      let settled = false;
      timers.push(setTimeout(() => ctrl.abort(), timeoutMs));
      timers.push(setTimeout(() => { if (!settled) launch(); }, hedgeMs)); // still waiting: start the next model too
      fetch(`${BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(bodyFor(model, body)),
        signal: ctrl.signal,
        cache: 'no-store',
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error?.message || `Gemini ${res.status}`);
          const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
          const out = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
          if (loose && (out === null || typeof out !== 'object')) throw new Error('Bad AI reply');
          finish(resolve, out);
        })
        .catch((e) => {
          settled = true;
          if (done) return;
          if (e.name !== 'AbortError') console.warn('[gemini]', model, e.message);
          lastErr = e.name === 'AbortError' ? new Error('AI took too long. Try again.') : e;
          running--;
          if (next < tries.length) launch(); // failed fast: do not wait for the hedge timer
          else if (running === 0) finish(reject, lastErr);
        });
    };
    launch();
  });
}

export function mediaPart(dataUrl) {
  const m = /^data:([^,]+?);base64,(.*)$/s.exec(dataUrl || '');
  if (!m) throw new Error('Expected a base64 data URL');
  return { inline_data: { mime_type: m[1].split(';')[0], data: m[2] } };
}
