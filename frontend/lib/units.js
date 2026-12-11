// Unit conversion matching ss_convert() in SQL. Returns qty expressed in `to`, or qty if not convertible.
const F = {
  'g>kg': 0.001, 'kg>g': 1000, 'ml>l': 0.001, 'l>ml': 1000,
  'inch>ft': 1 / 12, 'ft>inch': 12, 'ft>m': 0.3048, 'm>ft': 1 / 0.3048,
};
export function convert(q, from, to) {
  if (!from || !to || from === to) return q;
  const f = F[`${from}>${to}`];
  return f ? q * f : q;
}

export const UNITS = ['kg', 'g', 'l', 'ml', 'pkt', 'pc', 'bottle', 'strip', 'ft', 'm', 'roll', 'box', 'bag', 'inch'];

export const UNIT_KN = {
  kg: 'ಕೆಜಿ', g: 'ಗ್ರಾಂ', l: 'ಲೀ', ml: 'ಮಿಲೀ', pkt: 'ಪ್ಯಾಕೆಟ್', pc: 'ಒಂದು', bottle: 'ಬಾಟಲ್', strip: 'ಸ್ಟ್ರಿಪ್',
  ft: 'ಅಡಿ', m: 'ಮೀ', roll: 'ರೋಲ್', box: 'ಬಾಕ್ಸ್', bag: 'ಚೀಲ', inch: 'ಇಂಚು',
};

const trimNum = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(n < 10 ? 2 : 1).replace(/\.?0+$/, ''));

export function fmtQty(q, unit) {
  const n = Number(q);
  if (!isFinite(n)) return '';
  if (unit === 'kg' && n < 1 && n > 0) return `${Math.round(n * 1000)} g`;
  if (unit === 'l' && n < 1 && n > 0) return `${Math.round(n * 1000)} ml`;
  if (unit === 'g' && n >= 1000) return `${trimNum(n / 1000)} kg`;
  if (unit === 'ml' && n >= 1000) return `${trimNum(n / 1000)} l`;
  const s = Number.isInteger(n) ? String(n) : n.toFixed(n < 10 ? 2 : 1).replace(/\.?0+$/, '');
  return `${s} ${unit}`;
}
