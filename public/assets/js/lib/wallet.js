// Pure Swapcoin helpers for the header chip and the profile page. No DOM access (tested with node --test).
import { formatSc, formatDateRange, pluralPl } from './format.js';

/** Signed amount for the transaction history: "+100 SC", "−520 SC" (U+2212 minus), "0 SC". */
export function formatScSigned(amount) {
  const n = Math.round(Number(amount)) || 0;
  if (n === 0) return formatSc(0);
  return `${n > 0 ? '+' : '−'}${formatSc(Math.abs(n))}`;
}

/** Quest progress as a whole percentage 0–100 (rounded down, so 100 only once the target is reached). */
export function questPercent(progress, target) {
  const p = Number(progress);
  const t = Number(target);
  if (!Number.isFinite(p) || p <= 0) return t > 0 || !Number.isFinite(t) ? 0 : 100;
  if (!(t > 0) || p >= t) return 100;
  return Math.floor((p / t) * 100);
}

/** Full referral link: origin + "/register.html?ref=CODE". */
export function referralLink(origin, code) {
  return `${String(origin).replace(/\/+$/, '')}/register.html?ref=${encodeURIComponent(code)}`;
}

/** Spoken amount: "125 Swapcoinów", "1 Swapcoin", "22 Swapcoiny". */
export function scInWords(amount) {
  const n = Math.round(Number(amount)) || 0;
  const num = formatSc(n).replace(/\s*SC$/, '');
  return `${num} ${pluralPl(n, 'Swapcoin', 'Swapcoiny', 'Swapcoinów')}`;
}

/** aria-label of the header balance chip. */
export function balanceLabel(amount) {
  return `${formatSc(amount)} – saldo Swapcoinów, przejdź do profilu`;
}

/** "Tydzień 30 lis – 6 gru" for a quest period (YYYY-MM-DD dates). */
export function formatWeekRange(startsOn, endsOn) {
  const range = formatDateRange(startsOn, endsOn);
  return range ? `Tydzień ${range}` : '';
}
