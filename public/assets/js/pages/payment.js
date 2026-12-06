// "Płatność Swapcoinami": payment summary with the Swap it commission (simulation – no API call is made).
// payment.html?listing=ID prefills the price of a priced listing; payment.html?amount=N prefills an amount (in SC).
// Settlement and tiers stay in whole SC; SC is the main (bold) value with its PLN equivalent below (1 PLN = 13 SC, lib/money.js).
import { apiGet } from '../lib/api.js';
import { h, prefersReducedMotion } from '../lib/dom.js';
import { formatSc } from '../lib/format.js';
import { isPriced } from '../lib/wallet.js';
import { isAuthError, loginUrl } from '../lib/auth.js';
import { COMMISSION_TIERS, COMMISSION_MAX_AMOUNT, commissionFor, formatRate, normalizeAmount, paymentBreakdown } from '../lib/commission.js';
import { SC_PER_PLN, scToPlnGrosze, formatScAsPln, parsePlnToSc, tierPlnLabel, isNonMonetary } from '../lib/money.js';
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
  field: $('pay-field'),
  input: $('pay-amount-input'),
  inputUnit: $('pay-amount-unit'),
  labelUnit: $('pay-amount-label-unit'),
  unitPln: $('pay-unit-pln'),
  unitSc: $('pay-unit-sc'),
  convert: $('pay-convert'),
  hint: $('pay-amount-hint'),
  error: $('pay-amount-error'),
  amount: $('pay-amount-sc'),
  amountPln: $('pay-amount-pln'),
  rate: $('pay-rate'),
  fee: $('pay-fee-sc'),
  feePln: $('pay-fee-pln'),
  total: $('pay-total-sc'),
  totalPln: $('pay-total-pln'),
  balance: $('pay-balance'),
  after: $('pay-balance-after-sc'),
  afterPln: $('pay-balance-after-pln'),
  funds: $('pay-funds'),
  submit: $('pay-submit'),
  submitNote: $('pay-submit-note'),
  done: $('pay-done'),
  doneTitle: $('pay-done-title'),
  doneAmount: $('pay-done-amount-sc'),
  doneAmountPln: $('pay-done-amount-pln'),
  doneRate: $('pay-done-rate'),
  doneFee: $('pay-done-fee-sc'),
  doneFeePln: $('pay-done-fee-pln'),
  doneTotal: $('pay-done-total-sc'),
  doneTotalPln: $('pay-done-total-pln'),
  doneAfter: $('pay-done-after-sc'),
  doneAfterPln: $('pay-done-after-pln'),
  doneAfterPlnWrap: $('pay-done-after-pln-wrap'),
  doneBack: $('pay-done-back'),
  change: $('pay-change'),
  tiers: $('pay-tiers'),
  tiersBody: $('pay-tiers-body'),
  marker: $('pay-tiers-marker'),
  tiersFoot: $('pay-tiers-foot'),
  calc: $('pay-calc'),
  live: $('pay-tier-live'),
  moreExample: $('pay-more-example'),
  moreTop: $('pay-more-top'),
  morePln: $('pay-more-pln'),
};

const LAST = COMMISSION_TIERS.length - 1;
// Example amount for the open-ended last tier in the "Przykład" column (the other tiers use their upper limit).
const OPEN_TIER_EXAMPLE = 10000;
const DASH = '—';
const NBSP = '\u00a0';
const SUBMIT_NOTE = els.submitNote.textContent;
// PLN input limits derived from the SC limits (1 SC = 0,08 PLN … 1 300 000 SC = 100 000,00 PLN).
const MIN_GROSZE = scToPlnGrosze(1);
const MAX_GROSZE = scToPlnGrosze(COMMISSION_MAX_AMOUNT);
const PLN_INPUT = /^(\d+)(?:[.,](\d{1,2}))?$/;

const state = {
  balance: null, // null = unknown (loading or failed)
  balanceLoaded: false,
  listing: null,
  noPayment: null, // 'free' when the listing has no payment at all
  unit: 'sc', // unit of the amount field: 'sc' (default, SC is the primary unit) | 'pln'
  tierIndex: -1, // tier shown in the table
  announcedTier: -1, // last tier read out by the live region
};

const params = new URLSearchParams(location.search);
const header = mountHeader();

renderTiers();
renderStaticCopy();
wireForm();
setUnit('sc', { convert: false });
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
  return n < 0 ? `\u2212${formatSc(-n)}` : formatSc(n);
}

/** Exact product before rounding: "37,5", "6,17", "40". */
function formatExact(amount, rate) {
  const permille = Math.round(rate * 1000);
  const exact = (amount * permille) / 1000;
  return exact.toLocaleString('pl-PL', { maximumFractionDigits: 3, useGrouping: 'always' }).replace(/[\s\u00a0\u202f]/g, NBSP);
}

/** "192,31" – PLN for the input field (no grouping, no unit), from whole SC. */
function plnInputValue(sc) {
  const g = scToPlnGrosze(sc);
  return `${Math.floor(g / 100)},${String(g % 100).padStart(2, '0')}`;
}

/** Amount shown in the tier table's example column: the tier's upper limit, or OPEN_TIER_EXAMPLE for the open last tier. */
function tierExample(tier) {
  return Number.isFinite(tier.max) ? tier.max : OPEN_TIER_EXAMPLE;
}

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
        h(
          'th',
          { scope: 'row', class: 'pay-table__range' },
          h('span', { class: 'pay-table__label' }, tier.label),
          h('span', { class: 'pay-table__sub' }, tierPlnLabel(tier)),
          h('span', { class: 'pay-table__pill', hidden: true }),
        ),
        h('td', { class: 'pay-table__rate' }, formatRate(tier.rate)),
        exampleCell(tierExample(tier)),
      ),
    ),
  );
  els.tiersFoot.textContent = `Przelicznik: 1${NBSP}PLN = ${SC_PER_PLN}${NBSP}SC.`;
  if ('ResizeObserver' in window) new ResizeObserver(() => placeMarker(false)).observe(els.tiers);
}

/** "2 000 SC → 40 SC" (main) with "153,85 PLN → 3,08 PLN" below. */
function exampleCell(amount) {
  const fee = commissionFor(amount);
  // return h(
  //   'td',
  //   { class: 'pay-table__example' },
  //   h('span', { class: 'pay-table__ex' }, h('span', {}, formatSc(amount)), ' ', h('span', {}, `→${NBSP}${formatSc(fee)}`)),
  //   h('span', { class: 'pay-table__sub' }, h('span', {}, formatScAsPln(amount)), ' ', h('span', {}, `→${NBSP}${formatScAsPln(fee)}`)),
  // );
}

function highlightTier(index) {
  const changed = index !== state.tierIndex;
  state.tierIndex = index;
  for (const row of els.tiersBody.rows) {
    const active = Number(row.dataset.tier) === index;
    row.classList.toggle('is-active', active);
    if (active) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
    const pill = row.querySelector('.pay-table__pill');
    pill.hidden = !active;
    pill.textContent = active ? 'Twoja kwota' : '';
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
    const tier = COMMISSION_TIERS[index];
    els.live.textContent = `Próg: ${tier.label} (${tierPlnLabel(tier)}), stawka ${formatRate(tier.rate)}`;
  }
  state.announcedTier = index;
}

function renderStaticCopy() {
  const example = 2500;
  const i = COMMISSION_TIERS.findIndex((t) => example <= t.max);
  const tier = COMMISSION_TIERS[i];
  const fee = commissionFor(example);
  els.moreExample.textContent =
    `Przykład: ${formatSc(example)} (${formatScAsPln(example)}) mieści się w progu ${tier.label} (${formatRate(tier.rate)}), więc prowizja to ` +
    `${formatExact(example, tier.rate)}${NBSP}SC, po zaokrągleniu ${formatSc(fee)} (${formatScAsPln(fee)}). ` +
    `Płacisz ${formatSc(example + fee)} (${formatScAsPln(example + fee)}), a wykonawca dostaje ${formatSc(example)}.`;
  const top = COMMISSION_TIERS[LAST];
  els.moreTop.textContent =
    `Ostatni próg nie ma górnej granicy: każda kwota od ${formatSc(top.min)} (${formatScAsPln(top.min)}) wzwyż ma najniższą stawkę – ` +
    `${formatRate(top.rate)}. Maksymalna kwota transakcji to ${formatSc(COMMISSION_MAX_AMOUNT)} (${formatScAsPln(COMMISSION_MAX_AMOUNT)}).`;
  els.morePln.textContent =
    `Przelicznik platformy to 1${NBSP}PLN = ${SC_PER_PLN}${NBSP}SC. Rozliczamy się w pełnych Swapcoinach: najpierw liczymy kwotę i prowizję w SC, ` +
    `a dopiero potem pokazujemy ich równowartość w złotówkach, zaokrągloną do grosza. Dlatego „Do zapłaty” w PLN może różnić się o 1${NBSP}grosz ` +
    `od sumy kwoty i prowizji. Kwotę wpisaną w PLN zamieniamy na pełne SC (zaokrąglenie do najbliższej monety) – ` +
    `np. 153,90${NBSP}PLN to ${formatSc(parsePlnToSc('153,90'))}, czyli ${formatScAsPln(parsePlnToSc('153,90'))}.`;
}

// ---------- form ----------

function wireForm() {
  els.input.addEventListener('input', () => update({ announce: true }));
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !els.submit.disabled) simulate();
  });
  for (const radio of [els.unitSc, els.unitPln]) {
    radio.addEventListener('change', () => {
      if (radio.checked) setUnit(radio.value, { convert: true });
    });
  }
  els.submit.addEventListener('click', simulate);
  els.change.addEventListener('click', () => {
    els.done.hidden = true;
    els.form.hidden = false;
    els.input.focus();
    els.input.select();
    placeMarker(false);
  });
}

/** Switches the amount field to PLN or SC; with convert the current amount is rewritten so the SC value stays identical. */
function setUnit(unit, { convert }) {
  const previous = state.unit;
  const { sc } = readAmount(els.input.value, previous);
  state.unit = unit;
  els.unitPln.checked = unit === 'pln';
  els.unitSc.checked = unit === 'sc';
  if (convert && unit !== previous && sc !== null) els.input.value = unit === 'pln' ? plnInputValue(sc) : String(sc);
  const pln = unit === 'pln';
  els.inputUnit.textContent = pln ? 'PLN' : 'SC';
  els.labelUnit.textContent = pln ? ' w PLN' : ' w SC';
  els.input.inputMode = pln ? 'decimal' : 'numeric';
  els.input.placeholder = pln ? 'np. 192,31' : 'np. 2500';
  els.hint.textContent = pln
    ? `Wpisz kwotę od ${formatScAsPln(1)} do ${formatScAsPln(COMMISSION_MAX_AMOUNT)} – przeliczymy ją na pełne SC.`
    : `Wpisz kwotę od ${formatSc(1)} do ${formatSc(COMMISSION_MAX_AMOUNT)}.`;
  if (convert) update({ announce: false });
}

/** Amount field → whole SC (or null) and an error message for the current unit ('' = no error). */
function readAmount(raw, unit) {
  const text = raw.replace(/[\s  ]/g, '');
  if (text === '') return { sc: null, error: '' };
  if (unit === 'sc') {
    if (!/^\d+$/.test(text)) return { sc: null, error: 'Wpisz samą liczbę pełnych Swapcoinów, np. 2500.' };
    const n = Number(text);
    if (n < 1) return { sc: null, error: `Kwota musi wynosić co najmniej ${formatSc(1)}.` };
    if (n > COMMISSION_MAX_AMOUNT) return { sc: null, error: `Maksymalna kwota to ${formatSc(COMMISSION_MAX_AMOUNT)}.` };
    return { sc: normalizeAmount(n), error: '' };
  }
  const m = PLN_INPUT.exec(text);
  if (!m) return { sc: null, error: 'Wpisz kwotę w złotych, np. 192,31 – najwyżej 2 cyfry po przecinku.' };
  const grosze = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  if (grosze < MIN_GROSZE) return { sc: null, error: `Kwota musi wynosić co najmniej ${formatScAsPln(1)} (${formatSc(1)}).` };
  if (grosze > MAX_GROSZE) {
    return { sc: null, error: `Maksymalna kwota to ${formatScAsPln(COMMISSION_MAX_AMOUNT)} (${formatSc(COMMISSION_MAX_AMOUNT)}).` };
  }
  const sc = parsePlnToSc(text);
  return sc === null ? { sc: null, error: 'Wpisz kwotę w złotych, np. 192,31.' } : { sc, error: '' };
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

/** Main (bold) SC value + PLN equivalent below (sc null → dash, PLN line hidden). */
function setMoney(scEl, plnEl, sc, { scText } = {}) {
  const known = sc !== null && sc !== undefined;
  setValue(scEl, known ? (scText ?? formatSc(sc)) : DASH);
  setValue(plnEl, known ? formatScAsPln(sc) : '');
  plnEl.parentElement.hidden = !known;
}

function renderBalance() {
  if (state.balance === null || !Number.isFinite(state.balance)) return;
  if (!els.balanceMain) {
    els.balanceMain = h('span', { class: 'pay-val__main', id: 'pay-balance-sc' });
    els.balancePln = h('span', { id: 'pay-balance-pln' });
    els.balance.replaceChildren(els.balanceMain, h('span', { class: 'pay-val__sub' }, h('span', { class: 'visually-hidden' }, ', czyli '), els.balancePln));
  }
  setValue(els.balanceMain, formatBalance(state.balance));
  setValue(els.balancePln, formatScAsPln(state.balance));
}

function update({ announce }) {
  if (state.noPayment) {
    renderNoPayment();
    return;
  }
  const raw = els.input.value;
  const { sc, error } = readAmount(raw, state.unit);
  const b = paymentBreakdown(sc, payerBalance());
  const valid = b.amount !== null;

  els.error.textContent = error;
  els.error.hidden = !error;
  if (error) els.input.setAttribute('aria-invalid', 'true');
  else els.input.removeAttribute('aria-invalid');
  els.hint.hidden = Boolean(error);

  els.convert.hidden = !valid;
  if (valid) renderConvert(b.amount);

  setMoney(els.amount, els.amountPln, valid ? b.amount : null);
  els.rate.textContent = valid ? `(${formatRate(b.rate)})` : '';
  setMoney(els.fee, els.feePln, valid ? b.fee : null);
  setMoney(els.total, els.totalPln, valid ? b.total : null);
  renderBalance();
  const after = valid && b.balanceAfter !== null ? b.balanceAfter : null;
  setMoney(els.after, els.afterPln, after, { scText: after === null ? '' : formatBalance(after) });
  els.after.parentElement.classList.toggle('is-negative', after !== null && after < 0);

  const short = valid && !b.sufficient;
  if (short) {
    els.funds.replaceChildren(
      icon('coin', { size: 20 }),
      h(
        'p',
        {},
        h('strong', {}, `Brakuje Ci ${formatSc(b.shortfall)}`),
        ` (${formatScAsPln(b.shortfall)})`,
        ' – na tę płatność potrzebujesz ',
        h('strong', {}, formatSc(b.total)),
        ` (${formatScAsPln(b.total)})`,
        '.',
      ),
      h('a', { class: 'sc-error__link', href: 'profile.html#wallet' }, 'Jak zdobyć Swapcoiny'),
    );
  }
  els.funds.hidden = !short;

  els.submit.disabled = !valid || short || !state.balanceLoaded;
  setValue(els.submitNote, SUBMIT_NOTE);
  els.submit.setAttribute('aria-describedby', short ? 'pay-funds pay-submit-note' : valid ? 'pay-submit-note' : 'pay-amount-hint pay-submit-note');

  highlightTier(b.tierIndex);
  announceTier(b.tierIndex, { announce });
  renderCalc(b);
}

/** Pill under the field: the other unit of the typed amount; SC is bold, PLN is a plain equivalent. */
function renderConvert(sc) {
  const text = state.unit === 'pln' ? `= ${formatSc(sc)}` : `≈ ${formatScAsPln(sc)}`;
  if (els.convert.textContent === text) return;
  els.convert.classList.toggle('pay-convert--sc', state.unit === 'pln');
  // One wrapping span: the pill is inline-flex, which would trim the space after "=" in a bare text node.
  els.convert.replaceChildren(state.unit === 'pln' ? h('span', {}, '= ', h('strong', {}, formatSc(sc))) : text);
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
      rounded ? [`${exact}`, h('span', { class: 'pay-calc__round' }, ` →${NBSP}`), h('strong', {}, formatSc(b.fee))] : h('strong', {}, formatSc(b.fee)),
      h('span', { class: 'pay-calc__pln' }, ` ≈${NBSP}${formatScAsPln(b.fee)}`),
    ),
    // Native replaceChildren() would render null as the text "null", so the optional note is spread in.
    ...(rounded ? [h('span', { class: 'pay-calc__note' }, 'Prowizję zaokrąglamy do pełnych SC, potem przeliczamy na złote.')] : []),
  );
}

// ---------- "Bez płatności" (free listing) ----------

function renderNoPayment() {
  els.input.value = '';
  els.input.disabled = true;
  els.input.placeholder = 'Bez płatności';
  els.input.removeAttribute('aria-invalid');
  els.unitPln.disabled = true;
  els.unitSc.disabled = true;
  els.field.classList.add('is-disabled');
  els.error.hidden = true;
  els.hint.hidden = false;
  els.hint.textContent = 'Ogłoszenie za darmo – nie ma kwoty do wpisania.';
  els.convert.hidden = true;

  setMoney(els.amount, els.amountPln, 0);
  els.rate.textContent = '';
  setValue(els.fee, 'nie dotyczy');
  els.feePln.parentElement.hidden = true;
  setMoney(els.total, els.totalPln, 0);
  renderBalance();
  if (state.balance !== null && Number.isFinite(state.balance)) setMoney(els.after, els.afterPln, state.balance, { scText: formatBalance(state.balance) });
  else setMoney(els.after, els.afterPln, null);
  els.after.parentElement.classList.toggle('is-negative', state.balance !== null && state.balance < 0);
  els.funds.hidden = true;

  els.submit.disabled = true;
  setValue(els.submitNote, 'Symulacja niedostępna – to ogłoszenie nie wymaga płatności.');
  els.submit.setAttribute('aria-describedby', 'pay-listing-notice pay-submit-note');

  highlightTier(-1, 0);
  els.calc.replaceChildren(
    h('span', { class: 'pay-calc__label' }, 'Bez płatności'),
    h('span', { class: 'pay-calc__muted' }, 'Ogłoszenia za darmo nie przenoszą Swapcoinów, więc prowizja Swap it ich nie dotyczy.'),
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
    els.balanceMain = null;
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
  els.balanceMain = null;
  els.balance.replaceChildren(h('span', { class: 'sk sk--amount', 'aria-hidden': 'true' }), h('span', { class: 'visually-hidden' }, 'Wczytywanie salda…'));
  loadWallet();
}

/** Prefill from an SC amount: shown in the current unit (SC by default). */
function prefillSc(sc) {
  els.input.value = state.unit === 'pln' ? plnInputValue(sc) : String(sc);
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
    if (isNonMonetary(listing)) {
      state.listing = listing;
      state.noPayment = listing.price_type;
      renderContext(listing);
      setBackToListing(listing);
      showListingNotice('To ogłoszenie jest za darmo – nie ma płatności ani prowizji.', { tone: 'calm', title: 'Bez płatności' });
      update({ announce: false });
      return;
    }
    if (!isPriced(listing)) {
      // Legacy data (a price type that no longer exists, or no amount): nothing to prefill.
      els.context.hidden = true;
      showListingNotice('To ogłoszenie nie ma podanej ceny. Wpisz uzgodnioną kwotę, żeby policzyć prowizję.');
      setBackToListing(listing);
      return;
    }
    state.listing = listing;
    renderContext(listing);
    setBackToListing(listing);
    // Keep anything the person already typed while the listing was loading.
    const sc = normalizeAmount(Number(listing.price_amount));
    if (els.input.value.trim() === '' && sc !== null) prefillSc(sc);
    update({ announce: false });
    return;
  }
  const amount = params.get('amount');
  if (amount !== null && amount !== '') {
    const sc = normalizeAmount(amount.trim());
    if (sc !== null) prefillSc(sc);
    else {
      // Not a valid SC amount: show it as typed, in SC, so the error explains it.
      setUnit('sc', { convert: false });
      els.input.value = amount.trim();
    }
    update({ announce: false });
  }
}

function showListingNotice(text, { tone, title } = {}) {
  els.listingNotice.classList.toggle('pay-notice--calm', tone === 'calm');
  els.listingNotice.replaceChildren(
    icon('info', { size: 18 }),
    title ? h('span', {}, h('strong', { class: 'pay-notice__title' }, title), ' ', text) : h('span', {}, text),
  );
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
  if (isNonMonetary(listing)) {
    return listing.is_mine ? 'To Twoje ogłoszenie za darmo.' : `Ogłoszenie za darmo od: ${author}.`;
  }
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
  els.context.replaceChildren(
    h('span', { class: 'avatar pay-context__avatar', 'aria-hidden': 'true' }, initials(listing.author?.display_name)),
    h(
      'div',
      { class: 'pay-context__body' },
      h('p', { class: 'pay-context__eyebrow' }, listing.type === 'need' ? 'Prośba o pomoc' : 'Oferta'),
      h('a', { class: 'pay-context__title', href: `listing.html?id=${listing.id}` }, listing.title),
      h('p', { class: 'pay-context__meta' }, roleNote(listing)),
    ),
  );
  els.context.classList.toggle('pay-context--need', listing.type === 'need');
  els.context.hidden = false;
}

// ---------- simulation ----------

function simulate() {
  if (state.noPayment) return;
  const { sc } = readAmount(els.input.value, state.unit);
  const b = paymentBreakdown(sc, payerBalance());
  if (b.amount === null || !b.sufficient) return;
  els.doneAmount.textContent = formatSc(b.amount);
  els.doneAmountPln.textContent = formatScAsPln(b.amount);
  els.doneRate.textContent = `(${formatRate(b.rate)})`;
  els.doneFee.textContent = formatSc(b.fee);
  els.doneFeePln.textContent = formatScAsPln(b.fee);
  els.doneTotal.textContent = formatSc(b.total);
  els.doneTotalPln.textContent = formatScAsPln(b.total);
  els.doneAfter.textContent = b.balanceAfter === null ? DASH : formatBalance(b.balanceAfter);
  els.doneAfterPln.textContent = b.balanceAfter === null ? '' : formatScAsPln(b.balanceAfter);
  els.doneAfterPlnWrap.hidden = b.balanceAfter === null;
  els.form.hidden = true;
  els.done.hidden = false;
  placeMarker(false);
  els.doneTitle.focus({ preventScroll: true });
  els.done.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}
