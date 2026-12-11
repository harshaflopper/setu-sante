'use client';
// Read the shop's UPI QR sticker from a photo, on the phone itself: the QR holds the exact UPI ID,
// so nothing is typed and nothing is guessed. Native BarcodeDetector first (Android Chrome), ZXing as fallback.

export async function readQR(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await det.detect(await createImageBitmap(blob));
      if (codes[0]?.rawValue) return codes[0].rawValue;
    } catch { /* fall through to ZXing */ }
  }
  const { Html5Qrcode } = await import('html5-qrcode');
  const el = document.createElement('div');
  el.id = `ss-qr-${Date.now()}`;
  el.style.display = 'none';
  document.body.appendChild(el);
  try {
    const q = new Html5Qrcode(el.id, false);
    return await q.scanFile(new File([blob], 'qr.jpg', { type: blob.type || 'image/jpeg' }), false);
  } catch {
    return null;
  } finally {
    el.remove();
  }
}

/** upi://pay?pa=name@bank&pn=Shop%20Name -> { upi, name } ; null if the QR is not a UPI payment QR */
export function parseUpi(text) {
  if (!text || !/^upi:\/\/pay\?/i.test(text.trim())) return null;
  const q = new URLSearchParams(text.trim().replace(/^upi:\/\/pay\?/i, ''));
  const upi = (q.get('pa') || '').trim();
  if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(upi)) return null;
  return { upi, name: (q.get('pn') || '').trim() };
}
