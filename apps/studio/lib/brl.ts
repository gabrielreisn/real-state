/**
 * Brazilian money formatting for Studio inputs, independent of the browser's locale:
 * "." groups thousands and "," starts the cents (at most two digits).
 */

const group = (digits: string) => digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Live mask while typing: "1234567" → "1.234.567", "1500,5" → "1.500,5". Anything else is dropped. */
export function maskBrl(input: string) {
  const comma = input.indexOf(',');
  const whole = group((comma >= 0 ? input.slice(0, comma) : input).replace(/\D/g, ''));
  if (comma < 0) return whole;
  return `${whole || '0'},${input.slice(comma + 1).replace(/\D/g, '').slice(0, 2)}`;
}

/** "1.234.567,89" → 1234567.89; empty → undefined. */
export function parseBrl(text: string) {
  const [whole, cents = ''] = text.split(',');
  const digits = whole.replace(/\D/g, '');
  if (!digits && !cents) return undefined;
  const value = Number(`${digits || '0'}.${cents.replace(/\D/g, '') || '0'}`);
  return Number.isFinite(value) ? value : undefined;
}

/** Stored number → field text: 1500000 → "1.500.000", 850.5 → "850,50". */
export function formatBrl(value: number | undefined) {
  if (value === undefined) return '';
  const [whole, cents] = Math.abs(value).toFixed(2).split('.');
  return cents === '00' ? group(whole) : `${group(whole)},${cents}`;
}

/** Where the caret goes after masking: after the same number of digits/commas as before it. */
export function caretAfterMask(masked: string, significantBefore: number) {
  if (significantBefore <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < masked.length; index++) {
    if (/[\d,]/.test(masked[index]) && ++seen === significantBefore) return index + 1;
  }
  return masked.length;
}
