// "Płatność Swapcoinami": payment summary with the Swap it commission (simulation – no API call is made).
// payment.html?listing=ID prefills the price of a priced listing; payment.html?amount=N prefills an amount (in SC).
// Settlement and tiers stay in whole SC; the screen shows PLN as the main value (1 PLN = 13 SC, lib/money.js).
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
  amount: $('pay-amount'),
  amountSc: $('pay-amount-sc'),
  rate: $('pay-rate'),
  fee: $('pay-fee'),
  feeSc: $('pay-fee-sc'),
  total: $('pay-total'),
  totalSc: $('pay-total-sc'),
  balance: $('pay-balance'),
  after: $('pay-balance-after'),
  afterSc: $('pay-balance-after-sc'),
  funds: $('pay-funds'),
  submit: $('pay-submit'),
  submitNote: $('pay-submit-note'),
  done: $('pay-done'),
  doneTitle: $('pay-done-title'),
  doneAmount: $('pay-done-amount'),
  doneAmountSc: $('pay-done-amount-sc'),
  doneRate: $('pay-done-rate'),
  doneFee: $('pay-done-fee'),
  doneFeeSc: $('pay-done-fee-sc'),
  doneTotal: $('pay-done-total'),
  doneTotalSc: $('pay-done-total-sc'),
  doneAfter: $('pay-done-after'),
  doneAfterSc: $('pay-done-after-sc'),
  doneAfterScWrap: $('pay-done-after-sc-wrap'),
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
  morePln: $('pay-more-pln'),
};

const LAST = COMMISSION_TIERS.length - 1;
const TOP = COMMISSION_TIERS[LAST].max;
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
  noPayment: null, // 'free' | 'exchange' when the listing has no payment at all
  unit: 'pln', // unit of the amount field: 'pln' | 'sc'
  tierIndex: -1, // tier shown in the table
  announcedTier: -1, // last tier read out by the live region
};

const params = new URLSearchParams(location.search);
const header = mountHeader();

renderTiers();
renderStaticCopy();
wireForm();
setUnit('pln', { convert: false });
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

const tierName = (i) => (i === LAST ? `${COMMISSION_TIERS[i].label} i więcej` : COMMISSION_TIERS[i].label);
const tierPlnName = (i) => (i === LAST ? `${tierPlnLabel(COMMISSION_TIERS[i])} i więcej` : tierPlnLabel(COMMISSION_TIERS[i]));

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
          h('span', { class: 'pay-table__label' }, tierPlnLabel(tier)),
          h('span', { class: 'pay-table__sub' }, tier.label),
          h('span', { class: 'pay-table__pill', hidden: true }),
        ),
        h('td', { class: 'pay-table__rate' }, formatRate(tier.rate)),
        h(
          'td',
          { class: 'pay-table__example' },
          h('span', { class: 'pay-table__ex' }, h('span', {}, formatScAsPln(tier.max)), ' ', h('span', {}, `→${NBSP}${formatScAsPln(commissionFor(tier.max))}`)),
          h('span', { class: 'pay-table__sub' }, `${formatSc(tier.max)} → ${formatSc(commissionFor(tier.max))}`),
        ),
      ),
    ),
  );
  els.tiersFoot.replaceChildren(
    `Kwoty powyżej ${formatScAsPln(TOP)} (${formatSc(TOP)}) – stawka ${formatRate(COMMISSION_TIERS[LAST].rate)}.`,
    h('br'),
    `Przelicznik: 1${NBSP}PLN = ${SC_PER_PLN}${NBSP}SC.`,
  );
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
    pill.textContent = active ? (above ? `Twoja kwota (powyżej ${formatScAsPln(TOP)})` : 'Twoja kwota') : '';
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
    els.live.textContent = `Próg: ${tierPlnName(index)} (${tierName(index)}), stawka ${formatRate(COMMISSION_TIERS[index].rate)}`;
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
  els.moreCap.textContent = `${formatScAsPln(TOP)} (${formatSc(TOP)})`;
  els.moreAbove.textContent =
    `Dla każdej kwoty powyżej ${formatScAsPln(TOP)} (${formatSc(TOP)}) obowiązuje najniższa stawka – ${formatRate(COMMISSION_TIERS[LAST].rate)}. ` +
    `Maksymalna kwota transakcji to ${formatScAsPln(COMMISSION_MAX_AMOUNT)} (${formatSc(COMMISSION_MAX_AMOUNT)}).`;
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
  for (const radio of [els.unitPln, els.unitSc]) {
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

/** Main PLN value + secondary SC line (sc null → dash, SC line hidden). */
function setMoney(mainEl, scEl, sc, { scText } = {}) {
  const known = sc !== null && sc !== undefined;
  setValue(mainEl, known ? formatScAsPln(sc) : DASH);
  setValue(scEl, known ? (scText ?? formatSc(sc)) : '');
  scEl.parentElement.hidden = !known;
}

function renderBalance() {
  if (state.balance === null || !Number.isFinite(state.balance)) return;
  if (!els.balanceMain) {
    els.balanceMain = h('span', { class: 'pay-val__main' });
    els.balanceSc = h('span', { id: 'pay-balance-sc' });
    els.balance.replaceChildren(els.balanceMain, h('span', { class: 'pay-val__sc' }, h('span', { class: 'visually-hidden' }, ', czyli '), els.balanceSc));
  }
  setValue(els.balanceMain, formatScAsPln(state.balance));
  setValue(els.balanceSc, formatBalance(state.balance));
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
  if (valid) setValue(els.convert, state.unit === 'pln' ? `= ${formatSc(b.amount)}` : `≈ ${formatScAsPln(b.amount)}`);

  setMoney(els.amount, els.amountSc, valid ? b.amount : null);
  els.rate.textContent = valid ? `(${formatRate(b.rate)})` : '';
  setMoney(els.fee, els.feeSc, valid ? b.fee : null);
  setMoney(els.total, els.totalSc, valid ? b.total : null);
  renderBalance();
  const after = valid && b.balanceAfter !== null ? b.balanceAfter : null;
  setMoney(els.after, els.afterSc, after, { scText: after === null ? '' : formatBalance(after) });
  els.after.parentElement.classList.toggle('is-negative', after !== null && after < 0);

  const short = valid && !b.sufficient;
  if (short) {
    els.funds.replaceChildren(
      icon('coin', { size: 20 }),
      h(
        'p',
        {},
        h('strong', {}, `Brakuje Ci ${formatScAsPln(b.shortfall)} (${formatSc(b.shortfall)})`),
        ' – na tę płatność potrzebujesz ',
        `${formatScAsPln(b.total)} (${formatSc(b.total)})`,
        '.',
      ),
      h('a', { class: 'sc-error__link', href: 'profile.html#wallet' }, 'Jak zdobyć Swapcoiny'),
    );
  }
  els.funds.hidden = !short;

  els.submit.disabled = !valid || short || !state.balanceLoaded;
  setValue(els.submitNote, SUBMIT_NOTE);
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
      rounded ? [`${exact}`, h('span', { class: 'pay-calc__round' }, ` →${NBSP}`), h('strong', {}, formatSc(b.fee))] : h('strong', {}, formatSc(b.fee)),
      h('span', { class: 'pay-calc__pln' }, ` ≈${NBSP}`, h('strong', {}, formatScAsPln(b.fee))),
    ),
    // Native replaceChildren() would render null as the text "null", so the optional note is spread in.
    ...(rounded ? [h('span', { class: 'pay-calc__note' }, 'Prowizję zaokrąglamy do pełnych SC, potem przeliczamy na złote.')] : []),
  );
}

// ---------- "Bez płatności" (free / exchange listing) ----------

function renderNoPayment() {
  const free = state.noPayment === 'free';
  els.input.value = '';
  els.input.disabled = true;
  els.input.placeholder = 'Bez płatności';
  els.input.removeAttribute('aria-invalid');
  els.unitPln.disabled = true;
  els.unitSc.disabled = true;
  els.field.classList.add('is-disabled');
  els.error.hidden = true;
  els.hint.hidden = false;
  els.hint.textContent = free ? 'Ogłoszenie za darmo – nie ma kwoty do wpisania.' : 'Ogłoszenie na wymianę – nie ma kwoty do wpisania.';
  els.convert.hidden = true;

  setMoney(els.amount, els.amountSc, 0);
  els.rate.textContent = '';
  setValue(els.fee, 'nie dotyczy');
  els.feeSc.parentElement.hidden = true;
  setMoney(els.total, els.totalSc, 0);
  renderBalance();
  if (state.balance !== null && Number.isFinite(state.balance)) setMoney(els.after, els.afterSc, state.balance, { scText: formatBalance(state.balance) });
  else setMoney(els.after, els.afterSc, null);
  els.after.parentElement.classList.toggle('is-negative', state.balance !== null && state.balance < 0);
  els.funds.hidden = true;

  els.submit.disabled = true;
  setValue(els.submitNote, 'Symulacja niedostępna – to ogłoszenie nie wymaga płatności.');
  els.submit.setAttribute('aria-describedby', 'pay-listing-notice pay-submit-note');

  highlightTier(-1, 0);
  els.calc.replaceChildren(
    h('span', { class: 'pay-calc__label' }, 'Bez płatności'),
    h('span', { class: 'pay-calc__muted' }, `Ogłoszenia ${free ? 'za darmo' : 'na wymianę'} nie przenoszą Swapcoinów, więc prowizja Swap it ich nie dotyczy.`),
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

/** Prefill from an SC amount: shown in the current unit (PLN by default). */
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
      const what = listing.price_type === 'free' ? 'za darmo' : 'na wymianę';
      showListingNotice(`To ogłoszenie jest ${what} – nie ma płatności ani prowizji.`, { tone: 'calm', title: 'Bez płatności' });
      update({ announce: false });
      return;
    }
    if (!isPriced(listing)) {
      els.context.hidden = true;
      showListingNotice('To ogłoszenie nie ma podanej ceny (do negocjacji). Wpisz uzgodnioną kwotę, żeby policzyć prowizję.');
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
    const what = listing.price_type === 'free' ? 'za darmo' : 'na wymianę';
    return listing.is_mine ? `To Twoje ogłoszenie ${what}.` : `Ogłoszenie ${what} od: ${author}.`;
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
  if (state.noPayment) return;
  const { sc } = readAmount(els.input.value, state.unit);
  const b = paymentBreakdown(sc, payerBalance());
  if (b.amount === null || !b.sufficient) return;
  els.doneAmount.textContent = formatScAsPln(b.amount);
  els.doneAmountSc.textContent = formatSc(b.amount);
  els.doneRate.textContent = `(${formatRate(b.rate)})`;
  els.doneFee.textContent = formatScAsPln(b.fee);
  els.doneFeeSc.textContent = formatSc(b.fee);
  els.doneTotal.textContent = formatScAsPln(b.total);
  els.doneTotalSc.textContent = formatSc(b.total);
  els.doneAfter.textContent = b.balanceAfter === null ? DASH : formatScAsPln(b.balanceAfter);
  els.doneAfterSc.textContent = b.balanceAfter === null ? '' : formatBalance(b.balanceAfter);
  els.doneAfterScWrap.hidden = b.balanceAfter === null;
  els.form.hidden = true;
  els.done.hidden = false;
  placeMarker(false);
  els.doneTitle.focus({ preventScroll: true });
  els.done.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}
