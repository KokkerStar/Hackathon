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

/** Bonus the provider gets from Swap it for every completed takeover (CompletionService::COMPLETION_BONUS). */
export const COMPLETION_BONUS = 10;

/** Paid listing = "fixed", or "negotiable" with an amount; free / exchange never move SC. */
export function isPriced({ price_type: type, price_amount: amount } = {}) {
  const hasAmount = amount !== null && amount !== undefined && amount !== '' && Number.isFinite(Number(amount));
  return hasAmount && (type === 'fixed' || type === 'negotiable');
}

/**
 * What taking a listing means for the viewer's Swapcoins (take sheet copy).
 * viewerRole is "taker": the sheet is only shown to people who are not the author.
 * Offer → the taker pays the author; need → the author pays the taker (who also gets the bonus).
 */
export function paymentSummary(listing, viewerRole = 'taker') {
  const need = listing?.type === 'need';
  const bonus = formatSc(COMPLETION_BONUS);
  if (viewerRole === 'taker' && isPriced(listing ?? {})) {
    const amount = formatSc(listing.price_amount);
    return need ? `Otrzymasz ${amount} + ${bonus} bonusu po realizacji.` : `Zapłacisz ${amount} po potwierdzeniu realizacji.`;
  }
  return need ? `Za realizację dostaniesz ${bonus} bonusu.` : `Za realizację wykonawca dostaje ${bonus} bonusu.`;
}

/** Referral code from a location.search string ("?ref=ab12" → "AB12"), or "". */
export function referralFromSearch(search) {
  return (new URLSearchParams(search ?? '').get('ref') ?? '').trim().toUpperCase();
}

/** Body of the "Potwierdzić realizację?" dialog shown to the payer. */
export function completionSummary(listing, providerName = '') {
  const bonus = formatSc(COMPLETION_BONUS);
  if (!isPriced(listing ?? {})) return `Wykonawca otrzyma ${bonus} bonusu od Swap it.`;
  const who = String(providerName ?? '').trim() || 'Wykonawca';
  return `${who} otrzyma ${formatSc(listing.price_amount)} z Twojego portfela, a dodatkowo ${bonus} bonusu od Swap it.`;
}

/**
 * Listing form: warning for a priced need whose amount exceeds the author's balance ("" otherwise).
 * The author of a need pays, and a take is refused while they cannot cover the price.
 */
export function needFundsWarning(listing, balance) {
  if (listing?.type !== 'need' || !isPriced(listing)) return '';
  if (balance === null || balance === undefined || !Number.isFinite(Number(balance))) return '';
  const amount = Number(listing.price_amount);
  if (amount <= Number(balance)) return '';
  return `Masz ${formatSc(balance)}. Żeby zapłacić za pomoc, potrzebujesz ${formatSc(amount)} w chwili, gdy ktoś podejmie zlecenie.`;
}

/** A 402 on take shows "how to earn Swapcoins" only when the shortage is the taker's own (offers). */
export function fundsErrorEarnLink(listingType) {
  return listingType !== 'need';
}

/**
 * "Moje": the provider of a taken order waits for the payer's confirmation.
 * key is the list: "taken" (my listings taken by others) or "takeovers" (listings I took).
 */
export function awaitingConfirmation(item, key) {
  return (key === 'taken' || key === 'takeovers') && !item?.can_complete && !item?.completed_at;
}
