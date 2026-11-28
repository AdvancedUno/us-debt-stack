// Stack It: read a dollar amount the way people type it.
//   "2.5 billion", "$750,000", "40t", "1.2 trillion dollars", "3e9"
// No DOM here, so it's testable in Node.

const SCALE = {
  k: 1e3, thousand: 1e3,
  m: 1e6, mn: 1e6, mil: 1e6, million: 1e6,
  b: 1e9, bn: 1e9, bil: 1e9, billion: 1e9,
  t: 1e12, tn: 1e12, tril: 1e12, trillion: 1e12,
};
export const MAX_AMOUNT = 1e16; // past the Moon even in $100 bills

/** A positive dollar amount, or null if the text isn't one. */
export function parseAmount(text) {
  const s = String(text ?? '')
    .toLowerCase()
    .replace(/\b(us\s*)?dollars?\b|\busd\b/g, '')
    .replace(/[$,\s]/g, '');
  const m = /^(\d*\.?\d+(?:e\d+)?)([a-z]*)$/.exec(s);
  if (!m) return null;
  const unit = m[2];
  if (unit && !(unit in SCALE)) return null;
  const value = Number(m[1]) * (unit ? SCALE[unit] : 1);
  return Number.isFinite(value) && value > 0 && value <= MAX_AMOUNT ? value : null;
}
