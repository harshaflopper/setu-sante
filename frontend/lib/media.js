'use client';
// Camera photo (compressed) and voice recording as data URLs, ready for /api/ai/*.

export function pickImage({ capture = true } = {}) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (capture) input.capture = 'environment';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('cancel'));
      try { resolve(await compress(f)); } catch (e) { reject(e); }
    };
    input.click();
  });
}

export async function compress(file, max = 1600, quality = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally { URL.revokeObjectURL(url); }
}

/** Start recording. Returns { stop(): Promise<dataURL>, cancel(), level(): 0..1 } */
export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(250);
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser();
  an.fftSize = 256;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.frequencyBinCount);
  const end = () => { stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
  return {
    level() { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return Math.min(1, m / 60); },
    cancel() { try { rec.stop(); } catch {} end(); },
    stop() {
      return new Promise((resolve) => {
        rec.onstop = () => {
          end();
          const blob = new Blob(chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result);
          fr.readAsDataURL(blob);
        };
        rec.stop();
      });
    },
  };
}
