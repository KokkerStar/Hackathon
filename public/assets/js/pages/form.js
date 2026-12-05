// Add / edit listing: new.html (create) and new.html?id=123 (edit).
import { apiGet, apiSend } from '../lib/api.js';
import { fetchMe, goToLogin, isAuthError } from '../lib/auth.js';
import { h, prefersReducedMotion } from '../lib/dom.js';
import { LIMITS, PRICE_TYPES, effectiveAmount, payloadAmount, validateListing } from '../lib/listingForm.js';
import { mountHeader } from '../components/header.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { scNote } from '../components/scNotes.js';
import { needFundsWarning } from '../lib/wallet.js';

const root = document.getElementById('form-root');
const editId = (() => {
  const raw = new URLSearchParams(location.search).get('id');
  return /^\d+$/.test(raw || '') ? raw : null;
})();

let categories = [];
let cities = [];
let form;
let submitBtn;
const touched = new Set();
/** Viewer's Swapcoin balance (for the priced-need warning); null when unknown. */
let balance = null;

mountHeader();
init();

async function init() {
  const user = await fetchMe();
  if (!user) {
    const next = location.pathname.split('/').pop() + location.search;
    location.replace(`login.html?next=${encodeURIComponent(next)}`);
    return;
  }
  balance = user.sc_balance ?? null;
  try {
    const [cats, cts, listing] = await Promise.all([
      apiGet('api/categories'),
      apiGet('api/cities'),
      editId ? apiGet(`api/listings/${editId}`) : null,
    ]);
    categories = cats.items ?? cats;
    cities = cts.items ?? cts;
    if (listing && (!listing.is_mine || listing.status !== 'active')) {
      renderBlocked(listing.is_mine ? 'To ogłoszenie nie jest już aktywne, więc nie można go edytować.' : 'Możesz edytować tylko własne ogłoszenia.');
      return;
    }
    renderForm(listing);
  } catch (err) {
    if (err?.status === 404) renderBlocked('Nie znaleziono takiego ogłoszenia.');
    else renderBlocked(err?.message || 'Nie udało się wczytać formularza. Spróbuj ponownie.', true);
  }
}

function renderBlocked(message, retry = false) {
  document.title = 'Edycja ogłoszenia – Swap it';
  root.replaceChildren(
    h(
      'div',
      { class: 'state state--error', role: 'alert' },
      h('span', { class: 'state__icon' }, icon('info', { size: 32 })),
      h('h1', { class: 'state__title' }, retry ? 'Coś poszło nie tak' : 'Nie można edytować'),
      h('p', { class: 'state__text' }, message),
      h('div', { class: 'state__actions' }, retry ? h('button', { type: 'button', class: 'btn btn--primary', onClick: () => location.reload() }, 'Spróbuj ponownie') : h('a', { class: 'btn btn--primary', href: editId ? `listing.html?id=${editId}` : 'index.html' }, 'Wróć')),
    ),
  );
}

/* ---------- field builders ---------- */

function errorSlot(name) {
  return h('p', { class: 'field-error', id: `${name}-error`, hidden: true });
}

function radio(name, value, label, { cls = '', iconName = null, checked = false } = {}) {
  const input = h('input', { class: 'opt__input', type: 'radio', name, value, checked });
  return h('label', { class: `opt ${cls}`.trim() }, input, h('span', { class: 'opt__box' }, iconName && icon(iconName, { size: 22 }), h('span', {}, label)));
}

function group(name, legend, body, hint) {
  return h(
    'fieldset',
    { class: 'lform__group', 'aria-describedby': `${name}-error` },
    h('legend', { class: 'lform__legend' }, legend),
    body,
    hint && h('p', { class: 'lform__hint' }, hint),
    errorSlot(name),
  );
}

function counter(name, max) {
  return h('span', { class: 'counter', id: `${name}-counter`, 'aria-hidden': 'true' }, `0/${max}`);
}

function renderForm(listing) {
  const v = listing ?? {};
  const cityName = cities.find((c) => c.id === (v.city?.id ?? null))?.name ?? '';
  const priceType = v.price_type ?? 'free';
  const amountVal = v.price_amount ?? '';

  submitBtn = h('button', { class: 'btn btn--primary', type: 'submit' }, editId ? 'Zapisz zmiany' : 'Opublikuj ogłoszenie');
  const formError = h('div', { class: 'form-error', id: 'form-error', role: 'alert', hidden: true });

  form = h(
    'form',
    { class: 'lform', id: 'listing-form', novalidate: true, onSubmit },
    h('header', {}, h('h1', { class: 'lform__title' }, editId ? 'Edytuj ogłoszenie' : 'Dodaj ogłoszenie'), h('p', { class: 'lform__lead' }, editId ? 'Zmień, co trzeba – ogłoszenie zostaje na tablicy.' : 'Podaj dalej to, co masz – albo powiedz sąsiadom, czego szukasz.')),
    group(
      'type',
      'Co robisz?',
      h('div', { class: 'seg opt-group', id: 'type-group' }, radio('type', 'offer', 'Oferuję', { cls: 'opt--offer', iconName: 'gift', checked: (v.type ?? 'offer') === 'offer' }), radio('type', 'need', 'Szukam', { cls: 'opt--need', iconName: 'search', checked: v.type === 'need' })),
    ),
    group(
      'category_id',
      'Kategoria',
      h('div', { class: 'cat-grid opt-group', id: 'category_id-group' }, categories.map((c) => radio('category_id', String(c.id), c.name, { iconName: c.icon, checked: v.category?.id === c.id }))),
    ),
    h(
      'div',
      { class: 'field' },
      h('label', { class: 'field__label', for: 'title' }, 'Tytuł'),
      h('input', { class: 'input', id: 'title', name: 'title', type: 'text', maxlength: LIMITS.title[1] + 20, autocomplete: 'off', placeholder: 'np. Korepetycje z matematyki', value: v.title ?? '', 'aria-describedby': 'title-error' }),
      h('div', { class: 'lform__meta' }, errorSlot('title'), counter('title', LIMITS.title[1])),
    ),
    h(
      'div',
      { class: 'field' },
      h('label', { class: 'field__label', for: 'description' }, 'Opis'),
      h('textarea', { class: 'input', id: 'description', name: 'description', rows: 6, placeholder: 'Opisz szczegóły: co, kiedy, na jakich zasadach.', 'aria-describedby': 'description-error' }, v.description ?? ''),
      h('div', { class: 'lform__meta' }, errorSlot('description'), counter('description', LIMITS.description[1])),
    ),
    group(
      'price_type',
      'Cena',
      h('div', { class: 'seg seg--4 opt-group', id: 'price_type-group' }, PRICE_TYPES.map(([k, label]) => radio('price_type', k, label, { checked: priceType === k }))),
    ),
    h(
      'div',
      { class: 'field', id: 'amount-field', hidden: !showsAmount(priceType) },
      h('label', { class: 'field__label', id: 'price_amount-label', for: 'price_amount' }, amountLabel(priceType)),
      h('input', { class: 'input', id: 'price_amount', name: 'price_amount', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '0', value: amountVal === '' ? '' : String(amountVal), 'aria-describedby': 'price_amount-error' }),
      errorSlot('price_amount'),
      // Non-blocking: the author of a need pays, and a take is refused while they cannot cover the price.
      h('div', { class: 'lform__sc-warn', id: 'need-funds-warning', 'aria-live': 'polite' }),
    ),
    h(
      'div',
      { class: 'field' },
      h('label', { class: 'field__label', for: 'city' }, 'Miasto'),
      h('input', { class: 'input', id: 'city', name: 'city', type: 'text', list: 'city-list', autocomplete: 'off', placeholder: 'Zacznij pisać nazwę miasta', value: cityName, 'aria-describedby': 'city_id-error' }),
      h('datalist', { id: 'city-list' }, cities.map((c) => h('option', { value: c.name }, c.voivodeship))),
      errorSlot('city_id'),
    ),
    h(
      'fieldset',
      { class: 'lform__group' },
      h('legend', { class: 'lform__legend' }, 'Termin (opcjonalnie)'),
      h(
        'div',
        { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'available_from' }, 'Od'), h('input', { class: 'input', id: 'available_from', name: 'available_from', type: 'date', value: v.available_from ?? '', 'aria-describedby': 'available_from-error' }), errorSlot('available_from')),
        h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'available_to' }, 'Do'), h('input', { class: 'input', id: 'available_to', name: 'available_to', type: 'date', value: v.available_to ?? '', 'aria-describedby': 'available_to-error' }), errorSlot('available_to')),
      ),
    ),
    formError,
    h('div', { class: 'lform__actions' }, submitBtn, h('a', { class: 'btn btn--ghost', href: editId ? `listing.html?id=${editId}` : 'index.html' }, 'Anuluj')),
  );

  document.title = `${editId ? 'Edytuj ogłoszenie' : 'Dodaj ogłoszenie'} – Swap it`;
  root.replaceChildren(form);
  wire();
  updateNeedWarning();
  updateCounters();
}

/* ---------- behaviour ---------- */

const showsAmount = (pt) => pt === 'fixed' || pt === 'negotiable';
const amountLabel = (pt) => (pt === 'negotiable' ? 'Kwota orientacyjna (SC, opcjonalnie)' : 'Kwota (SC)');

function cityIdFromInput() {
  const typed = form.elements.city.value.trim().toLocaleLowerCase('pl');
  return cities.find((c) => c.name.toLocaleLowerCase('pl') === typed)?.id ?? null;
}

function values() {
  const f = form.elements;
  const price_type = f.price_type.value;
  return {
    type: f.type.value,
    category_id: f.category_id.value ? Number(f.category_id.value) : null,
    title: f.title.value,
    description: f.description.value,
    price_type,
    price_amount: effectiveAmount(price_type, f.price_amount.value),
    city_id: cityIdFromInput(),
    available_from: f.available_from.value,
    available_to: f.available_to.value,
  };
}

function payload() {
  const v = values();
  return {
    ...v,
    title: v.title.trim(),
    description: v.description.trim(),
    price_amount: payloadAmount(v.price_type, v.price_amount),
    available_from: v.available_from || null,
    available_to: v.available_to || null,
  };
}

function updateCounters() {
  for (const [name, max] of [['title', LIMITS.title[1]], ['description', LIMITS.description[1]]]) {
    const el = document.getElementById(`${name}-counter`);
    const len = form.elements[name].value.trim().length;
    el.textContent = `${len}/${max}`;
    el.classList.toggle('is-over', len > max);
  }
}

function setError(name, message) {
  const slot = document.getElementById(`${name}-error`);
  if (!slot) return null;
  slot.textContent = message || '';
  slot.hidden = !message;
  const control = form.elements[name === 'city_id' ? 'city' : name];
  const target = document.getElementById(`${name}-group`) ?? (control instanceof RadioNodeList ? null : control);
  if (target) {
    if (message) target.setAttribute('aria-invalid', 'true');
    else target.removeAttribute('aria-invalid');
  }
  return target;
}

const FIELD_NAMES = ['type', 'category_id', 'title', 'description', 'price_type', 'price_amount', 'city_id', 'available_from', 'available_to'];

/** Re-validates; shows errors for touched fields only (or all when `all`). Returns the error map. */
function runValidation(all = false) {
  const errors = validateListing(values());
  for (const name of FIELD_NAMES) setError(name, all || touched.has(name) ? errors[name] : '');
  updateNeedWarning();
  return errors;
}

function updateNeedWarning() {
  const slot = document.getElementById('need-funds-warning');
  if (!slot) return;
  const v = values();
  const text = needFundsWarning({ type: v.type, price_type: v.price_type, price_amount: payloadAmount(v.price_type, v.price_amount) }, balance);
  if (slot.textContent === text) return;
  slot.replaceChildren(...(text ? [scNote(text)] : []));
}

function wire() {
  const amountField = document.getElementById('amount-field');
  const touch = (name) => () => {
    touched.add(name);
    if (name === 'available_from') touched.add('available_to');
    runValidation();
  };
  const bind = (el, name, evts) => {
    for (const evt of evts) el.addEventListener(evt, touch(name));
  };
  bind(form.elements.title, 'title', ['input', 'blur']);
  bind(form.elements.description, 'description', ['input', 'blur']);
  bind(form.elements.price_amount, 'price_amount', ['input', 'blur']);
  bind(form.elements.city, 'city_id', ['input', 'blur', 'change']);
  bind(form.elements.available_from, 'available_from', ['change']);
  bind(form.elements.available_to, 'available_to', ['change']);
  for (const r of form.elements.category_id) r.addEventListener('change', touch('category_id'));
  for (const r of form.elements.type) r.addEventListener('change', updateNeedWarning);
  for (const r of form.elements.price_type) {
    r.addEventListener('change', () => {
      const pt = form.elements.price_type.value;
      amountField.hidden = !showsAmount(pt);
      document.getElementById('price_amount-label').textContent = amountLabel(pt);
      touched.add('price_amount');
      runValidation();
    });
  }
  form.elements.title.addEventListener('input', updateCounters);
  form.elements.description.addEventListener('input', updateCounters);
}

function showApiErrors(fields) {
  let first = null;
  for (const [name, message] of Object.entries(fields || {})) {
    const target = setError(name, message);
    first ??= target ?? document.getElementById(`${name}-error`);
  }
  focusFirst(first);
  return first !== null;
}

function focusFirst(el) {
  if (!el) return;
  const focusable = el.matches('input,textarea,select') ? el : el.querySelector('input');
  (focusable ?? el).focus?.();
  el.scrollIntoView?.({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

async function onSubmit(e) {
  e.preventDefault();
  const formError = document.getElementById('form-error');
  formError.hidden = true;
  const errors = runValidation(true);
  const firstName = FIELD_NAMES.find((n) => errors[n]);
  if (firstName) {
    focusFirst(document.getElementById(`${firstName}-group`) ?? form.elements[firstName === 'city_id' ? 'city' : firstName]);
    return;
  }
  submitBtn.disabled = true;
  try {
    const body = payload();
    let id = editId;
    if (editId) await apiSend('PATCH', `api/listings/${editId}`, body);
    else id = (await apiSend('POST', 'api/listings', body)).id;
    location.assign(`listing.html?id=${id}`);
  } catch (err) {
    if (isAuthError(err)) {
      goToLogin();
      return;
    }
    const shown = err.status === 422 && showApiErrors(err.fields);
    if (!shown) {
      formError.textContent = err.message;
      formError.hidden = false;
      toast(err.message, { type: 'error' });
    }
    submitBtn.disabled = false;
  }
}
