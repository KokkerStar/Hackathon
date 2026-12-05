// "Płatność Swapcoinami": payment summary with the Swap it commission (simulation – no API call is made).
// payment.html?listing=ID prefills the price of a priced listing; payment.html?amount=N prefills an amount.
import { apiGet } from '../lib/api.js';
import { h, prefersReducedMotion } from '../lib/dom.js';
import { formatSc } from '../lib/format.js';
import { isPriced } from '../lib/wallet.js';
import { isAuthError, loginUrl } from '../lib/auth.js';
import { COMMISSION_TIERS, COMMISSION_MAX_AMOUNT, commissionFor, formatRate, paymentBreakdown } from '../lib/commission.js';
import { mountHeader } from '../components/header.js';
import { icon } from '../components/icons.js';
import { initials } from '../components/contactCard.js';

const $ = (id) => document.getElementById(id);
const els = {
  back: $('pay-back'),
  backLabel: $('pay-back-label'),
  form: $('pay-form'),
  context: $('pay-context'),
  listingNotice: $('pay-listing-notice'),
  input: $('pay-amount-input'),
  hint: $('pay-amount-hint'),
  error: $('pay-amount-error'),
  amount: $('pay-amount'),
  rate: $('pay-rate'),
  fee: $('pay-fee'),
  total: $('pay-total'),
  balance: $('pay-balance'),
  after: $('pay-balance-after'),
  funds: $('pay-funds'),
  submit: $('pay-submit'),
  done: $('pay-done'),
  doneTitle: $('pay-done-title'),
  doneAmount: $('pay-done-amount'),
  doneRate: $('pay-done-rate'),
  doneFee: $('pay-done-fee'),
  doneTotal: $('pay-done-total'),
  doneAfter: $('pay-done-after'),
  doneBack: $('pay-done-back'),
  change: $('pay-change'),
  tiers: $('pay-tiers'),
  tiersBody: $('pay-tiers-body'),
  marker: $('pay-tiers-marker'),
  tiersFoot: $('pay-tiers-foot'),
  calc: $('pay-calc'),
  live: $('pay-tier-live'),
  moreExample: $('pay-more-example'),
  moreCap: $('pay-more-cap'),
  moreAbove: $('pay-more-above'),
};

const LAST = COMMISSION_TIERS.length - 1;
const TOP = COMMISSION_TIERS[LAST].max;
const DASH = '—';
const NBSP = ' ';

const state = {
  balance: null, // null = unknown (loading or failed)
  balanceLoaded: false,
  listing: null,
  tierIndex: -1, // tier shown in the table
  announcedTier: -1, // last tier read out by the live region
};

const params = new URLSearchParams(location.search);
const header = mountHeader();

renderTiers();
renderStaticCopy();
wireForm();
update({ announce: false });

header.user.then((user) => {
  if (!user) {
    location.replace(loginUrl());
    return;
  }
  loadWallet();
  loadPrefill();
});

// ---------- helpers ----------

/** "−120 SC" for negative balances (U+2212 minus), "1 300 SC" otherwise. */
function formatBalance(n) {
  return n < 0 ? `−${formatSc(-n)}` : formatSc(n);
}

/** Exact product before rounding: "37,5", "6,17", "40". */
function formatExact(amount, rate) {
  const permille = Math.round(rate * 1000);
  const exact = (amount * permille) / 1000;
  return exact.toLocaleString('pl-PL', { maximumFractionDigits: 3, useGrouping: 'always' }).replace(/[\s  ]/g, NBSP);
}

const tierName = (i) => (i === LAST ? `${COMMISSION_TIERS[i].label} i więcej` : COMMISSION_TIERS[i].label);

function guard(err) {
  if (isAuthError(err)) {
    location.replace(loginUrl());
    return true;
  }
  return false;
}

// ---------- tier table ----------

function renderTiers() {
  els.tiersBody.replaceChildren(
    ...COMMISSION_TIERS.map((tier, i) =>
      h(
        'tr',
        { class: 'pay-table__row', dataset: { tier: i } },
        h('th', { scope: 'row', class: 'pay-table__range' }, h('span', { class: 'pay-table__label' }, tier.label), h('span', { class: 'pay-table__pill', hidden: true })),
        h('td', { class: 'pay-table__rate' }, formatRate(tier.rate)),
        h('td', { class: 'pay-table__example' }, h('span', {}, formatSc(tier.max)), ' ', h('span', {}, `→${NBSP}${formatSc(commissionFor(tier.max))}`)),
      ),
    ),
  );
  els.tiersFoot.textContent = `Kwoty powyżej ${formatSc(TOP)} – stawka ${formatRate(COMMISSION_TIERS[LAST].rate)}.`;
  if ('ResizeObserver' in window) new ResizeObserver(() => placeMarker(false)).observe(els.tiers);
}

function highlightTier(index, amount) {
  const changed = index !== state.tierIndex;
  state.tierIndex = index;
  const above = index === LAST && amount > TOP;
  for (const row of els.tiersBody.rows) {
    const active = Number(row.dataset.tier) === index;
    row.classList.toggle('is-active', active);
    if (active) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
    const pill = row.querySelector('.pay-table__pill');
    pill.hidden = !active;
    pill.textContent = active ? (above ? `Twoja kwota (powyżej ${formatSc(TOP)})` : 'Twoja kwota') : '';
  }
  placeMarker(changed);
}

/** Slides the highlight behind the active row (instant on first paint, on resize and with reduced motion). */
function placeMarker(animate) {
  const row = state.tierIndex === -1 ? null : els.tiersBody.rows[state.tierIndex];
  const marker = els.marker;
  if (!row) {
    marker.classList.remove('is-visible');
    return;
  }
  const wrap = els.tiers.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  const wasVisible = marker.classList.contains('is-visible');
  marker.classList.toggle('no-motion', !animate || !wasVisible || prefersReducedMotion());
  marker.style.transform = `translateY(${box.top - wrap.top}px)`;
  marker.style.height = `${box.height}px`;
  marker.classList.add('is-visible');
}

function announceTier(index, { announce }) {
  if (index === -1) return;
  if (announce && index !== state.announcedTier) {
    els.live.textContent = `Próg: ${tierName(index)}, stawka ${formatRate(COMMISSION_TIERS[index].rate)}`;
  }
  state.announcedTier = index;
}

function renderStaticCopy() {
  const example = 2500;
  const i = COMMISSION_TIERS.findIndex((t) => example <= t.max);
  const tier = COMMISSION_TIERS[i];
  const fee = commissionFor(example);
  els.moreExample.textContent =
    `Przykład: ${formatSc(example)} mieści się w progu ${tier.label} (${formatRate(tier.rate)}), więc prowizja to ` +
    `${formatExact(example, tier.rate)}${NBSP}SC, po zaokrągleniu ${formatSc(fee)}. Płacisz ${formatSc(example + fee)}, a wykonawca dostaje ${formatSc(example)}.`;
  els.moreCap.textContent = formatSc(TOP);
  els.moreAbove.textContent = `Dla każdej kwoty powyżej ${formatSc(TOP)} obowiązuje najniższa stawka – ${formatRate(COMMISSION_TIERS[LAST].rate)}. Maksymalna kwota transakcji to ${formatSc(COMMISSION_MAX_AMOUNT)}.`;
}

// ---------- form ----------

function wireForm() {
  els.input.addEventListener('input', () => update({ announce: true }));
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !els.submit.disabled) simulate();
  });
  els.submit.addEventListener('click', simulate);
  els.change.addEventListener('click', () => {
    els.done.hidden = true;
    els.form.hidden = false;
    els.input.focus();
    els.input.select();
    placeMarker(false);
  });
}

function amountError(raw) {
  const text = raw.replace(/[\s  ]/g, '');
  if (text === '') return '';
  if (!/^\d+$/.test(text)) return 'Wpisz samą liczbę pełnych Swapcoinów, np. 2500.';
  const n = Number(text);
  if (n < 1) return `Kwota musi wynosić co najmniej ${formatSc(1)}.`;
  if (n > COMMISSION_MAX_AMOUNT) return `Maksymalna kwota to ${formatSc(COMMISSION_MAX_AMOUNT)}.`;
  return '';
}

/** The viewer pays unless the listing is someone else's need (the author pays) or the viewer's own offer. */
function viewerPays() {
  const l = state.listing;
  if (!l) return true;
  return l.type === 'need' ? Boolean(l.is_mine) : !l.is_mine;
}

/** Balance used for the shortfall check: unknown when the viewer is not the one paying. */
function payerBalance() {
  return viewerPays() ? state.balance : null;
}

function update({ announce }) {
  const raw = els.input.value;
  const b = paymentBreakdown(raw, payerBalance());
  const valid = b.amount !== null;

  const error = amountError(raw);
  els.error.textContent = error;
  els.error.hidden = !error;
  if (error) els.input.setAttribute('aria-invalid', 'true');
  else els.input.removeAttribute('aria-invalid');
  els.hint.hidden = Boolean(error);

  setValue(els.amount, valid ? formatSc(b.amount) : DASH);
  els.rate.textContent = valid ? `(${formatRate(b.rate)})` : '';
  setValue(els.fee, valid ? formatSc(b.fee) : DASH);
  setValue(els.total, valid ? formatSc(b.total) : DASH);
  if (state.balance !== null && Number.isFinite(state.balance)) setValue(els.balance, formatSc(state.balance));
  const after = valid && b.balanceAfter !== null ? b.balanceAfter : null;
  setValue(els.after, after === null ? DASH : formatBalance(after));
  els.after.classList.toggle('is-negative', after !== null && after < 0);

  const short = valid && !b.sufficient;
  if (short) {
    els.funds.replaceChildren(
      icon('coin', { size: 20 }),
      h('p', {}, h('strong', {}, `Brakuje Ci ${formatSc(b.shortfall)}`), ' – na tę płatność potrzebujesz ', formatSc(b.total), '.'),
      h('a', { class: 'sc-error__link', href: 'profile.html#wallet' }, 'Jak zdobyć Swapcoiny'),
    );
  }
  els.funds.hidden = !short;

  els.submit.disabled = !valid || short || !state.balanceLoaded;
  els.submit.setAttribute('aria-describedby', short ? 'pay-funds pay-submit-note' : valid ? 'pay-submit-note' : 'pay-amount-hint pay-submit-note');

  highlightTier(b.tierIndex, b.amount ?? 0);
  announceTier(b.tierIndex, { announce });
  renderCalc(b);
}

function setValue(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function renderCalc(b) {
  if (b.amount === null) {
    els.calc.replaceChildren(h('span', { class: 'pay-calc__muted' }, 'Wpisz kwotę, a pokażemy wyliczenie prowizji krok po kroku.'));
    return;
  }
  const exact = formatExact(b.amount, b.rate);
  const rounded = (b.amount * Math.round(b.rate * 1000)) % 1000 !== 0;
  els.calc.replaceChildren(
    h('span', { class: 'pay-calc__label' }, 'Twoje wyliczenie'),
    h(
      'span',
      { class: 'pay-calc__formula' },
      `${formatSc(b.amount)} × ${formatRate(b.rate)} = `,
      rounded ? [`${exact}${NBSP}SC`, h('span', { class: 'pay-calc__round' }, ' → po zaokrągleniu '), h('strong', {}, formatSc(b.fee))] : h('strong', {}, formatSc(b.fee)),
    ),
  );
}

// ---------- data ----------

async function loadWallet() {
  try {
    const wallet = await apiGet('api/me/wallet');
    state.balance = Number(wallet.balance);
    state.balanceLoaded = true;
    els.balance.removeAttribute('aria-busy');
    update({ announce: false });
  } catch (err) {
    if (guard(err)) return;
    state.balance = null;
    state.balanceLoaded = true; // the simulation still works without a known balance
    els.balance.removeAttribute('aria-busy');
    els.balance.replaceChildren(
      h('span', { class: 'pay-summary__error' }, 'Nie udało się wczytać'),
      h('button', { type: 'button', class: 'pay-retry', onClick: () => retryWallet() }, 'Ponów'),
    );
    update({ announce: false });
  }
}

function retryWallet() {
  state.balanceLoaded = false;
  els.balance.setAttribute('aria-busy', 'true');
  els.balance.replaceChildren(h('span', { class: 'sk sk--amount', 'aria-hidden': 'true' }), h('span', { class: 'visually-hidden' }, 'Wczytywanie salda…'));
  loadWallet();
}

async function loadPrefill() {
  const listingId = params.get('listing');
  if (/^\d+$/.test(listingId || '')) {
    els.input.value = '';
    els.context.hidden = false;
    els.context.replaceChildren(h('div', { class: 'sk sk--line', 'aria-hidden': 'true' }), h('div', { class: 'sk sk--line sk--short', 'aria-hidden': 'true' }));
    let listing = null;
    try {
      listing = await apiGet(`api/listings/${listingId}`);
    } catch (err) {
      if (guard(err)) return;
      els.context.hidden = true;
      showListingNotice(err?.status === 404 ? 'Nie znaleźliśmy tego ogłoszenia. Wpisz kwotę, żeby policzyć prowizję.' : 'Nie udało się wczytać ogłoszenia. Wpisz kwotę, żeby policzyć prowizję.');
      return;
    }
    if (!isPriced(listing)) {
      els.context.hidden = true;
      showListingNotice('To ogłoszenie nie ma ceny w Swapcoinach (za darmo, wymiana albo do negocjacji). Wpisz kwotę, żeby policzyć prowizję.');
      setBackToListing(listing);
      return;
    }
    state.listing = listing;
    renderContext(listing);
    setBackToListing(listing);
    // Keep anything the person already typed while the listing was loading.
    if (els.input.value.trim() === '') els.input.value = String(listing.price_amount);
    update({ announce: false });
    return;
  }
  const amount = params.get('amount');
  if (amount !== null && amount !== '') {
    els.input.value = amount.trim();
    update({ announce: false });
  }
}

function showListingNotice(text) {
  els.listingNotice.replaceChildren(icon('info', { size: 18 }), h('span', {}, text));
  els.listingNotice.hidden = false;
}

function setBackToListing(listing) {
  const href = `listing.html?id=${listing.id}`;
  els.back.href = href;
  els.backLabel.textContent = 'Wróć do ogłoszenia';
  els.doneBack.href = href;
  els.doneBack.hidden = false;
}

function roleNote(listing) {
  const author = listing.author?.display_name || 'autor';
  if (listing.type === 'need') {
    return listing.is_mine
      ? 'To Twoja prośba – płacisz osobie, która Ci pomoże.'
      : `To prośba o pomoc – płaci jej autor (${author}), a pomagający dostaje pełną kwotę.`;
  }
  return listing.is_mine
    ? 'To Twoja oferta – płaci osoba, która z niej skorzysta. Ty dostajesz pełną kwotę.'
    : `Płacisz wykonawcy: ${author}. Wykonawca dostaje pełną kwotę.`;
}

function renderContext(listing) {
  const negotiable = listing.price_type === 'negotiable';
  els.context.replaceChildren(
    h('span', { class: 'avatar pay-context__avatar', 'aria-hidden': 'true' }, initials(listing.author?.display_name)),
    h(
      'div',
      { class: 'pay-context__body' },
      h('p', { class: 'pay-context__eyebrow' }, listing.type === 'need' ? 'Prośba o pomoc' : 'Oferta'),
      h('a', { class: 'pay-context__title', href: `listing.html?id=${listing.id}` }, listing.title),
      h('p', { class: 'pay-context__meta' }, roleNote(listing), negotiable ? ' Cena do negocjacji – możesz zmienić kwotę.' : ''),
    ),
  );
  els.context.classList.toggle('pay-context--need', listing.type === 'need');
  els.context.hidden = false;
}

// ---------- simulation ----------

function simulate() {
  const b = paymentBreakdown(els.input.value, payerBalance());
  if (b.amount === null || !b.sufficient) return;
  els.doneAmount.textContent = formatSc(b.amount);
  els.doneRate.textContent = `(${formatRate(b.rate)})`;
  els.doneFee.textContent = formatSc(b.fee);
  els.doneTotal.textContent = formatSc(b.total);
  els.doneAfter.textContent = b.balanceAfter === null ? DASH : formatBalance(b.balanceAfter);
  els.form.hidden = true;
  els.done.hidden = false;
  placeMarker(false);
  els.doneTitle.focus({ preventScroll: true });
  els.done.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}
