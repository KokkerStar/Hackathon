// Pure Swapcoin commission helpers for the payment screen. No DOM access (tested with node --test).
// Model: WHOLE amount x rate of the tier the amount falls into (not marginal). Only commissionFor()
// computes the fee, so the model can be swapped in one place.

const NBSP = ' ';

export const COMMISSION_TIERS = Object.freeze([
  Object.freeze({ min: 1, max: 2000, rate: 0.02, label: `do 2${NBSP}000${NBSP}SC` }),
  Object.freeze({ min: 2001, max: 3000, rate: 0.015, label: `2${NBSP}001–3${NBSP}000${NBSP}SC` }),
  Object.freeze({ min: 3001, max: 4000, rate: 0.01, label: `3${NBSP}001–4${NBSP}000${NBSP}SC` }),
  // Last tier is open-ended: every amount from 4 001 SC up to COMMISSION_MAX_AMOUNT uses 0,5%.
  Object.freeze({ min: 4001, max: Infinity, rate: 0.005, label: `4${NBSP}001${NBSP}SC i więcej` }),
]);

/** Listing price cap in whole Swapcoins. */
export const COMMISSION_MAX_AMOUNT = 1300000;

/** Whole SC (1..COMMISSION_MAX_AMOUNT) from a number or string like "2 500"; null when invalid. */
export function normalizeAmount(value) {
  let n;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const text = value.replace(/[\s  ]/g, '');
    if (!/^\d+$/.test(text)) return null;
    n = Number(text);
  } else return null;
  if (!Number.isInteger(n) || n <= 0 || n > COMMISSION_MAX_AMOUNT) return null;
  return n;
}

/** Tier index 0..3 (the last tier has no upper limit); -1 for an invalid amount. */
export function commissionTierIndex(amount) {
  const n = normalizeAmount(amount);
  if (n === null) return -1;
  return COMMISSION_TIERS.findIndex((t) => n <= t.max);
}

export function commissionRate(amount) {
  const i = commissionTierIndex(amount);
  return i === -1 ? 0 : COMMISSION_TIERS[i].rate;
}

/** Commission in whole SC: amount x tier rate, halves rounded up (integer per-mille math, no float errors). */
export function commissionFor(amount) {
  const n = normalizeAmount(amount);
  if (n === null) return 0;
  const permille = Math.round(commissionRate(n) * 1000);
  return Math.floor((n * permille + 500) / 1000);
}

/** "2%", "1,5%", "0,5%". */
export function formatRate(rate) {
  return `${(Math.round(Number(rate) * 10000) / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 })}%`;
}

/** Full payment summary; the payer pays the fee on top. balance null/undefined/non-finite = unknown. */
export function paymentBreakdown(amountInput, balance) {
  const amount = normalizeAmount(amountInput);
  const tierIndex = commissionTierIndex(amount);
  const rate = commissionRate(amount);
  const fee = commissionFor(amount);
  const total = (amount ?? 0) + fee;
  const known = balance !== null && balance !== undefined && balance !== '' && Number.isFinite(Number(balance));
  const bal = known ? Number(balance) : null;
  return {
    amount,
    tierIndex,
    rate,
    fee,
    total,
    balance: bal,
    balanceAfter: known ? bal - total : null,
    sufficient: known ? total <= bal : true,
    shortfall: known ? Math.max(0, total - bal) : 0,
  };
}
