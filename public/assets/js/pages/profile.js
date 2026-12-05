// "Profil": Swapcoin wallet, weekly quests, referrals, transaction history and the profile form.
import { apiGet, apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { formatSc, formatRelative, parseApiDate } from '../lib/format.js';
import { formatScSigned, questPercent, referralLink, scInWords, formatWeekRange } from '../lib/wallet.js';
import { isAuthError, loginUrl } from '../lib/auth.js';
import { mountHeader } from '../components/header.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';

const $ = (id) => document.getElementById(id);
const els = {
  balance: $('wallet-balance'),
  week: $('quests-week'),
  quests: $('quests-list'),
  referral: $('referral-body'),
  copyStatus: $('copy-status'),
  history: $('history-list'),
  since: $('profile-since'),
  form: $('profile-form'),
  name: $('pf-display_name'),
  email: $('pf-email'),
  city: $('pf-city_id'),
  bio: $('pf-bio'),
  counter: $('pf-bio-counter'),
  formError: $('pf-form-error'),
  submit: $('pf-submit'),
};

const BIO_MAX = 300;
const QUEST_ICONS = { weekly_purchase: 'basket', weekly_completion: 'hand', weekly_votes: 'thumbUp', profile_complete: 'user' };
// listing_reward and completion_bonus are no longer created; kept so historical ledger rows still get an icon.
const KIND_ICONS = {
  signup_bonus: 'gift',
  listing_reward: 'plus',
  referral_bonus: 'users',
  quest_reward: 'trophy',
  order_payment: 'coin',
  order_earning: 'coin',
  completion_bonus: 'check',
};

const state = { quests: [], user: null, cityValue: '' };

const header = mountHeader();
wireForm();
header.user.then((user) => {
  if (!user) {
    location.replace(loginUrl());
    return;
  }
  state.user = user;
  loadAll();
});

function loadAll() {
  loadWallet();
  loadQuests();
  loadProfile();
}

function guard(err) {
  if (isAuthError(err)) {
    location.replace(loginUrl());
    return true;
  }
  return false;
}

// ---------- wallet, referral, history ----------

async function loadWallet() {
  try {
    const wallet = await apiGet('api/me/wallet');
    renderBalance(wallet.balance);
    renderReferral(wallet.referral);
    renderHistory(wallet.transactions);
  } catch (err) {
    if (guard(err)) return;
    const retry = () => loadWallet();
    els.balance.removeAttribute('aria-busy');
    els.balance.replaceChildren(h('span', { class: 'wallet__error' }, 'Nie udało się wczytać salda'));
    els.referral.removeAttribute('aria-busy');
    els.referral.replaceChildren(errorState('Nie udało się wczytać Twojego kodu polecającego', err, retry));
    els.history.removeAttribute('aria-busy');
    els.history.replaceChildren(errorState('Nie udało się wczytać historii transakcji', err, retry));
  }
}

function renderBalance(balance) {
  els.balance.removeAttribute('aria-busy');
  els.balance.replaceChildren(
    h('span', { class: 'wallet__coin' }, icon('coin', { size: 28 })),
    h('span', { class: 'wallet__amount', 'aria-hidden': 'true' }, formatSc(balance)),
    h('span', { class: 'visually-hidden' }, `Saldo: ${scInWords(balance)}`),
  );
}

function renderReferral(referral) {
  els.referral.removeAttribute('aria-busy');
  const link = referralLink(location.origin, referral.code);
  const invited = Number(referral.invited) || 0;
  const rewarded = Number(referral.rewarded) || 0;
  const earned = Number(referral.earned) || 0;
  const codeInput = h('input', { class: 'input referral__code', id: 'ref-code', type: 'text', readonly: true, value: referral.code, spellcheck: 'false', autocomplete: 'off' });
  const linkInput = h('input', { class: 'input referral__link', id: 'ref-link', type: 'text', readonly: true, value: link, spellcheck: 'false', autocomplete: 'off' });
  els.referral.replaceChildren(
    h(
      'div',
      { class: 'referral__fields' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'field__label', for: 'ref-code' }, 'Twój kod'),
        h(
          'div',
          { class: 'referral__row' },
          codeInput,
          h('button', { type: 'button', class: 'btn btn--soft', onClick: () => copy(referral.code, codeInput, 'Skopiowano kod') }, icon('copy', { size: 18 }), h('span', {}, 'Kopiuj kod')),
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'field__label', for: 'ref-link' }, 'Link z zaproszeniem'),
        h(
          'div',
          { class: 'referral__row' },
          linkInput,
          h('button', { type: 'button', class: 'btn btn--primary', onClick: () => copy(link, linkInput, 'Skopiowano link') }, icon('link', { size: 18 }), h('span', {}, 'Kopiuj link')),
        ),
      ),
    ),
    h(
      'dl',
      { class: 'referral__stats' },
      h('div', {}, h('dt', {}, 'Zaproszone osoby'), h('dd', {}, String(invited))),
      h('div', {}, h('dt', {}, 'Nagrodzone polecenia'), h('dd', {}, String(rewarded))),
      h('div', {}, h('dt', {}, 'Zarobione'), h('dd', {}, formatSc(earned))),
    ),
  );
}

async function copy(text, input, doneMessage) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    toast(doneMessage, { type: 'success', timeout: 2500 });
  } catch {
    input.focus();
    input.select();
    announce('Nie udało się skopiować automatycznie. Tekst jest zaznaczony – skopiuj go skrótem Ctrl+C lub z menu.');
  }
}

function announce(message) {
  // Clear first so the same message is announced again on a repeated click.
  els.copyStatus.textContent = '';
  setTimeout(() => {
    els.copyStatus.textContent = message;
  }, 50);
}

function renderHistory(transactions) {
  els.history.removeAttribute('aria-busy');
  if (!transactions?.length) {
    els.history.replaceChildren(
      h(
        'div',
        { class: 'state state--empty state--compact' },
        h('span', { class: 'state__icon' }, icon('coin', { size: 28 })),
        h('h3', { class: 'state__title' }, 'Brak transakcji'),
        h('p', { class: 'state__text' }, 'Tu pojawią się Swapcoiny, które zdobędziesz lub wydasz.'),
      ),
    );
    return;
  }
  els.history.replaceChildren(h('ol', { class: 'tx-list' }, transactions.map(txRow)));
}

function txRow(tx) {
  const amount = Number(tx.amount) || 0;
  const dir = amount < 0 ? 'out' : 'in';
  const date = parseApiDate(tx.created_at);
  return h(
    'li',
    { class: `tx tx--${dir}` },
    h('span', { class: 'tx__icon' }, icon(KIND_ICONS[tx.kind] ?? 'coin', { size: 18 })),
    h(
      'div',
      { class: 'tx__body' },
      h('p', { class: 'tx__desc' }, tx.listing_id ? h('a', { href: `listing.html?id=${encodeURIComponent(tx.listing_id)}` }, tx.description) : tx.description),
      h(
        'p',
        { class: 'tx__meta' },
        date ? h('time', { datetime: date.toISOString(), title: date.toLocaleString('pl-PL') }, formatRelative(tx.created_at)) : null,
        h('span', { 'aria-hidden': 'true' }, ' · '),
        h('span', {}, `saldo ${formatSc(tx.balance_after)}`),
      ),
    ),
    h('p', { class: 'tx__amount' }, h('span', { 'aria-hidden': 'true' }, formatScSigned(amount)), h('span', { class: 'visually-hidden' }, `${amount < 0 ? 'wydano' : 'otrzymano'} ${scInWords(Math.abs(amount))}`)),
  );
}

// ---------- quests ----------

async function loadQuests() {
  try {
    const data = await apiGet('api/me/quests');
    state.quests = data.items ?? [];
    els.week.textContent = formatWeekRange(data.period?.starts_on, data.period?.ends_on);
    renderQuests();
  } catch (err) {
    if (guard(err)) return;
    els.quests.removeAttribute('aria-busy');
    els.quests.replaceChildren(errorState('Nie udało się wczytać zadań', err, () => loadQuests()));
  }
}

function renderQuests() {
  els.quests.removeAttribute('aria-busy');
  els.quests.replaceChildren(...state.quests.map((q, i) => {
    const card = questCard(q);
    card.style.setProperty('--i', String(i));
    return card;
  }));
}

function questCard(q) {
  const id = `quest-${q.key}`;
  const pct = questPercent(q.progress, q.target);
  const progress = Math.min(Number(q.progress) || 0, Number(q.target) || 0);
  const status = q.claimed ? 'claimed' : q.claimable ? 'ready' : 'todo';
  return h(
    'article',
    { class: `quest quest--${status}`, dataset: { key: q.key }, 'aria-labelledby': `${id}-title` },
    h(
      'div',
      { class: 'quest__top' },
      h('span', { class: 'quest__icon' }, icon(QUEST_ICONS[q.key] ?? 'sparkles', { size: 20 })),
      h('span', { class: 'quest__reward' }, `+${formatSc(q.reward)}`),
    ),
    h('h3', { class: 'quest__title', id: `${id}-title` }, q.title),
    h('p', { class: 'quest__desc' }, q.description),
    h(
      'div',
      { class: 'quest__progress' },
      h(
        'label',
        { class: 'quest__progress-label', for: `${id}-progress` },
        h('span', {}, q.period === 'once' ? 'Jednorazowe' : 'Postęp'),
        h('span', { class: 'quest__count' }, `${progress} z ${q.target}`),
      ),
      h('progress', { id: `${id}-progress`, max: 100, value: pct, 'aria-valuetext': `${progress} z ${q.target} (${pct}%)` }, `${pct}%`),
    ),
    h(
      'div',
      { class: 'quest__foot' },
      q.claimed
        ? h('p', { class: 'quest__done', tabindex: '-1' }, icon('check', { size: 18 }), h('span', {}, 'Odebrano'))
        : h(
            'button',
            {
              type: 'button',
              class: `btn ${q.claimable ? 'btn--primary' : 'btn--ghost'} btn--sm quest__claim`,
              disabled: !q.claimable,
              'aria-describedby': q.claimable ? null : `${id}-hint`,
              onClick: (e) => claim(q, e.currentTarget),
            },
            icon(q.claimable ? 'gift' : 'coin', { size: 16 }),
            h('span', {}, `Odbierz ${formatSc(q.reward)}`),
          ),
      !q.claimed && !q.claimable ? h('p', { class: 'quest__hint', id: `${id}-hint` }, remainingText(q)) : null,
    ),
  );
}

function remainingText(q) {
  const left = Math.max(0, (Number(q.target) || 0) - (Number(q.progress) || 0));
  if (q.key === 'profile_complete') return 'Uzupełnij miasto i opis poniżej.';
  return `Jeszcze ${left} – nagroda czeka.`;
}

async function claim(q, btn) {
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  try {
    const res = await apiSend('POST', `api/me/quests/${encodeURIComponent(q.key)}/claim`);
    Object.assign(q, { claimed: true, claimable: false, progress: Math.max(Number(q.progress) || 0, Number(q.target) || 0) });
    const old = els.quests.querySelector(`[data-key="${CSS.escape(q.key)}"]`);
    const card = questCard(q);
    card.classList.add('is-entered', 'is-just-claimed');
    old?.replaceWith(card);
    card.querySelector('.quest__done')?.focus();
    renderBalance(res.balance);
    window.dispatchEvent(new CustomEvent('swapit:balance', { detail: { balance: res.balance } }));
    toast(`+${formatSc(q.reward)} za zadanie „${q.title}”`, { type: 'success' });
    refreshWallet();
  } catch (err) {
    if (guard(err)) return;
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    const messages = {
      quest_incomplete: 'To zadanie nie jest jeszcze wykonane.',
      quest_claimed: 'Ta nagroda została już odebrana.',
      unknown_quest: 'Nie ma takiego zadania.',
    };
    toast(messages[err?.code] || err?.message || 'Nie udało się odebrać nagrody.', { type: 'error' });
    if (err?.status === 409 || err?.status === 404) loadQuests();
  }
}

/** Re-fetch balance + history quietly (no skeletons) after a claim. */
async function refreshWallet() {
  try {
    const wallet = await apiGet('api/me/wallet');
    renderBalance(wallet.balance);
    renderHistory(wallet.transactions);
  } catch {
    /* the claim itself succeeded – history refreshes on next visit */
  }
}

// ---------- profile form ----------

async function loadProfile() {
  try {
    let citiesOk = true;
    const [profile, cities] = await Promise.all([
      apiGet('api/me/profile'),
      apiGet('api/cities').catch(() => {
        citiesOk = false;
        return [];
      }),
    ]);
    const list = cities.items ?? cities;
    els.city.replaceChildren(h('option', { value: '' }, 'Nie podaję'), ...list.map((c) => h('option', { value: c.id }, c.name)));
    fillForm(profile);
    state.cityValue = els.city.value;
    for (const el of [els.name, els.bio, els.submit]) el.disabled = false;
    if (citiesOk) {
      els.city.disabled = false;
    } else {
      state.citiesFailed = true;
      showCitiesError();
    }
    els.form.removeAttribute('aria-busy');
  } catch (err) {
    if (guard(err)) return;
    els.form.removeAttribute('aria-busy');
    showFormError(err?.message || 'Nie udało się wczytać profilu. Odśwież stronę.');
  }
}

function fillForm(p) {
  els.name.value = p.display_name ?? '';
  els.email.value = p.email ?? '';
  els.city.value = p.city_id == null ? '' : String(p.city_id);
  els.bio.value = p.bio ?? '';
  updateCounter();
  const since = parseApiDate(p.created_at);
  els.since.textContent = since ? `Z nami od ${since.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}` : '';
}

function wireForm() {
  els.bio.addEventListener('input', updateCounter);
  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    saveProfile();
  });
}

function updateCounter() {
  const n = els.bio.value.length;
  els.counter.textContent = `${n}/${BIO_MAX}`;
  els.counter.classList.toggle('is-over', n > BIO_MAX);
}

function clearErrors() {
  els.formError.hidden = true;
  els.formError.textContent = '';
  for (const el of els.form.querySelectorAll('.field-error')) {
    el.hidden = true;
    el.textContent = '';
  }
  for (const el of els.form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  if (state.citiesFailed) showCitiesError();
}

function showCitiesError() {
  const out = $('pf-city_id-error');
  out.textContent = 'Nie udało się wczytać listy miast.';
  out.hidden = false;
}

function showFieldErrors(fields) {
  let first = null;
  for (const [name, message] of Object.entries(fields)) {
    const input = els.form.elements.namedItem(name);
    const out = $(`pf-${name}-error`);
    if (!input || !out) continue;
    input.setAttribute('aria-invalid', 'true');
    out.textContent = Array.isArray(message) ? message.join(' ') : String(message);
    out.hidden = false;
    first ??= input;
  }
  return first;
}

function showFormError(message) {
  els.formError.textContent = message;
  els.formError.hidden = false;
}

function validate() {
  const fields = {};
  const name = els.name.value.trim();
  if (name.length < 2) fields.display_name = 'Podaj imię lub pseudonim (min. 2 znaki).';
  else if (name.length > 60) fields.display_name = 'Maksymalnie 60 znaków.';
  if (els.bio.value.length > BIO_MAX) fields.bio = `Maksymalnie ${BIO_MAX} znaków.`;
  return fields;
}

async function saveProfile() {
  clearErrors();
  const local = validate();
  if (Object.keys(local).length) {
    showFieldErrors(local)?.focus();
    return;
  }
  els.submit.disabled = true;
  els.submit.setAttribute('aria-busy', 'true');
  try {
    const body = {
      display_name: els.name.value.trim(),
      bio: els.bio.value.trim() === '' ? null : els.bio.value.trim(),
    };
    // Only send the city when the user changed it, so a missing option never wipes the saved one.
    if (!els.city.disabled && els.city.value !== state.cityValue) body.city_id = els.city.value === '' ? null : Number(els.city.value);
    const profile = await apiSend('PATCH', 'api/me/profile', body);
    fillForm(profile);
    state.cityValue = els.city.value;
    window.dispatchEvent(new CustomEvent('swapit:user', { detail: { display_name: profile.display_name, city_id: profile.city_id } }));
    toast('Zapisano profil', { type: 'success' });
    loadQuests(); // profile_complete may have become claimable
  } catch (err) {
    if (guard(err)) return;
    if (err?.status === 422 && err.fields && Object.keys(err.fields).length) {
      showFieldErrors(err.fields)?.focus();
    } else {
      showFormError(err?.message || 'Nie udało się zapisać profilu.');
    }
  } finally {
    els.submit.disabled = false;
    els.submit.removeAttribute('aria-busy');
  }
}

// ---------- shared ----------

function errorState(title, err, retry) {
  return h(
    'div',
    { class: 'state state--error state--compact', role: 'alert' },
    h('span', { class: 'state__icon' }, icon('cloudOff', { size: 28 })),
    h('h3', { class: 'state__title' }, title),
    h('p', { class: 'state__text' }, err?.message || 'Spróbuj ponownie za chwilę.'),
    h('div', { class: 'state__actions' }, h('button', { type: 'button', class: 'btn btn--primary btn--sm', onClick: retry }, 'Spróbuj ponownie')),
  );
}
