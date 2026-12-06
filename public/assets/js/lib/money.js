// Pure SC <-> PLN helpers (platform rate: 1 PLN = 13 SC). No DOM access (tested with node --test).
// The wallet and commission stay in whole SC; PLN is only an equivalent computed here (integer grosze math).

import { COMMISSION_MAX_AMOUNT, normalizeAmount } from './commission.js';

const NBSP = ' ';
const MINUS = '−';

export const SC_PER_PLN = 13;

const isNum = (v) => v !== null && v !== undefined && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));

/** Integer grosze = sc x 100 / 13, halves rounded up (symmetric for negatives); null for non-finite input. */
export function scToPlnGrosze(sc) {
  if (!isNum(sc)) return null;
  const n = Number(sc);
  const abs = Math.floor((Math.abs(n) * 100 * 2 + SC_PER_PLN) / (SC_PER_PLN * 2));
  return n < 0 ? (abs === 0 ? 0 : -abs) : abs;
}

/** PLN as a number with 2 decimals, or null. */
export function scToPln(sc) {
  const g = scToPlnGrosze(sc);
  return g === null ? null : g / 100;
}

/** "153,85 PLN" (always 2 decimals, nbsp grouping and nbsp before PLN, U+2212 minus); "—" when invalid. */
export function formatPln(value, { fromGrosze = false } = {}) {
  if (!isNum(value)) return '—';
  const grosze = fromGrosze ? Math.round(Number(value)) : Math.round(Number(value) * 100);
  const abs = Math.abs(grosze);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const frac = String(abs % 100).padStart(2, '0');
  return `${grosze < 0 ? MINUS : ''}${whole},${frac}${NBSP}PLN`;
}

export function formatScAsPln(sc) {
  return formatPln(scToPlnGrosze(sc), { fromGrosze: true });
}

/** Whole SC from PLN text ("153,85", "153.85", "1 234,5"); null if invalid, > 2 decimals, <= 0 or outside 1..1 300 000 SC. */
export function parsePlnToSc(text) {
  if (typeof text !== 'string') return null;
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.replace(/[\s  ]/g, ''));
  if (!m) return null;
  const grosze = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  if (!Number.isSafeInteger(grosze) || grosze <= 0) return null;
  const sc = Math.floor((grosze * SC_PER_PLN * 2 + 100) / 200);
  return normalizeAmount(sc) === null || sc > COMMISSION_MAX_AMOUNT ? null : sc;
}

/** PLN range label of a COMMISSION_TIERS entry: "do 153,85 PLN" (first), "153,92–230,77 PLN", "od 307,77 PLN" (open last tier). */
export function tierPlnLabel(tier) {
  const num = (sc) => formatScAsPln(sc).replace(/ PLN$/, '');
  if (tier.min <= 1) return `do ${num(tier.max)}${NBSP}PLN`;
  if (!Number.isFinite(tier.max)) return `od ${num(tier.min)}${NBSP}PLN`;
  return `${num(tier.min)}–${num(tier.max)}${NBSP}PLN`;
}

/**
 * Adds grosze fields to a commission.paymentBreakdown() result. Every field is converted from its own SC value
 * (e.g. totalPln = scToPlnGrosze(total SC), NOT amountPln + feePln), so the total is the correct rounding of the
 * SC total and may differ by 1 grosz from the sum of the rounded parts. null SC field -> null PLN field.
 */
export function paymentBreakdownPln(breakdown) {
  const b = breakdown ?? {};
  return {
    ...b,
    amountPln: scToPlnGrosze(b.amount),
    feePln: scToPlnGrosze(b.fee),
    totalPln: scToPlnGrosze(b.total),
    balancePln: scToPlnGrosze(b.balance),
    balanceAfterPln: scToPlnGrosze(b.balanceAfter),
    shortfallPln: scToPlnGrosze(b.shortfall),
  };
}

/** Free listings have no payment or commission. */
export function isNonMonetary(listing) {
  return listing?.price_type === 'free';
}
