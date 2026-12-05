// Login and registration pages (login.html?next=…, register.html?next=…).
import { apiGet, apiSend } from '../lib/api.js';
import { safeNext, storeSession, fetchMe } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { mountHeader } from '../components/header.js';
import { flashToast } from '../components/toast.js';
import { referralFromSearch } from '../lib/wallet.js';

const mode = document.body.dataset.auth; // "login" | "register"
const form = document.getElementById('auth-form');
const formError = document.getElementById('form-error');
const submit = document.getElementById('submit');
const params = new URLSearchParams(location.search);
const next = safeNext(params.get('next'));

mountHeader();
wireAltLink();
if (mode === 'register') {
  loadCities();
  prefillReferral();
}
redirectIfLoggedIn();

form.addEventListener('submit', onSubmit);

async function redirectIfLoggedIn() {
  if (await fetchMe()) location.replace(next);
}

function wireAltLink() {
  const link = document.getElementById('alt-link');
  if (params.has('next')) link.href = `${link.getAttribute('href')}?next=${encodeURIComponent(next)}`;
}

/** register.html?ref=CODE – the referral link from "Poleć znajomym" fills the code in. */
function prefillReferral() {
  const code = referralFromSearch(location.search);
  if (code && form.elements.referral_code) form.elements.referral_code.value = code;
}

async function loadCities() {
  try {
    const cities = await apiGet('api/cities');
    const select = document.getElementById('city_id');
    for (const c of cities.items ?? cities) select.append(h('option', { value: c.id }, c.name));
  } catch {
    /* city is optional – the form still works without the list */
  }
}

function clearErrors() {
  formError.hidden = true;
  formError.textContent = '';
  for (const el of form.querySelectorAll('.field-error')) {
    el.hidden = true;
    el.textContent = '';
  }
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
}

function showFieldErrors(fields) {
  let first = null;
  for (const [name, message] of Object.entries(fields || {})) {
    const input = form.elements[name];
    const slot = document.getElementById(`${name}-error`);
    if (!input || !slot) continue;
    slot.textContent = message;
    slot.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    first ??= input;
  }
  first?.focus();
  return first !== null;
}

function payload() {
  const data = Object.fromEntries(new FormData(form));
  if (mode === 'register') {
    if (data.city_id === '') delete data.city_id;
    else data.city_id = Number(data.city_id);
    const code = String(data.referral_code ?? '').trim().toUpperCase();
    if (code === '') delete data.referral_code;
    else data.referral_code = code;
  }
  return data;
}

async function onSubmit(e) {
  e.preventDefault();
  clearErrors();
  submit.disabled = true;
  try {
    const res = await apiSend('POST', mode === 'login' ? 'api/auth/login' : 'api/auth/register', payload());
    storeSession(res);
    if (mode === 'register') {
      flashToast('Na start dostajesz 100 SC', { type: 'success', timeout: 6000 });
    }
    location.assign(next);
  } catch (err) {
    const shown = showFieldErrors(err.fields);
    if (!shown || err.status !== 422) {
      formError.textContent = err.message;
      formError.hidden = false;
      if (!shown) formError.scrollIntoView({ block: 'nearest' });
    }
    submit.disabled = false;
  }
}
