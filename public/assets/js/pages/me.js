// "Moje": my listings (active / taken / closed) and listings I took over, with contact details.
import { apiGet, apiSend } from '../lib/api.js';
import { h, prefersReducedMotion } from '../lib/dom.js';
import { formatRelative, pluralPl } from '../lib/format.js';
import { isAuthError, loginUrl, logout } from '../lib/auth.js';
import { removeWithFlip } from '../lib/flip.js';
import { mountHeader } from '../components/header.js';
import { listingCard, typeBadge, categoryTag, priceTag, voteTally, listingUrl } from '../components/listingCard.js';
import { contactCard } from '../components/contactCard.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { openCompleteSheet, COMPLETE_LABEL, DONE_LABEL } from '../components/completeSheet.js';
import { TAKEN_TOAST } from '../components/takeSheet.js';
import { awaitingConfirmation } from '../lib/wallet.js';

const TABS = ['mine', 'takeovers', 'saved'];
const STATUSES = ['active', 'taken', 'closed'];

const els = {
  tabs: [...document.querySelectorAll('[data-tab]')],
  statusTabs: document.getElementById('status-tabs'),
  statuses: [...document.querySelectorAll('[data-status]')],
  list: document.getElementById('me-list'),
  counts: Object.fromEntries([...document.querySelectorAll('[data-count]')].map((el) => [el.dataset.count, el])),
};

const params = new URLSearchParams(location.search);
const view = {
  tab: TABS.includes(params.get('tab')) ? params.get('tab') : 'mine',
  status: STATUSES.includes(params.get('status')) ? params.get('status') : 'active',
};
/** data[key] for key in active | taken | closed | takeovers; null until loaded */
const data = { active: null, taken: null, closed: null, takeovers: null, saved: null };

const header = mountHeader();
wire();
renderControls();
header.user.then((user) => {
  if (!user) {
    location.replace(loginUrl());
    return;
  }
  const logoutBtn = document.getElementById('me-logout');
  logoutBtn.hidden = false;
  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    await logout().catch(() => {});
    location.assign('index.html');
  });
  load();
});

function wire() {
  for (const t of els.tabs) t.addEventListener('click', () => setView({ tab: t.dataset.tab }));
  for (const s of els.statuses) s.addEventListener('click', () => setView({ status: s.dataset.status }));
}

function setView(changes) {
  Object.assign(view, changes);
  const q = new URLSearchParams();
  if (view.tab !== 'mine') q.set('tab', view.tab);
  if (view.tab === 'mine' && view.status !== 'active') q.set('status', view.status);
  const qs = q.toString();
  history.replaceState(history.state, '', location.pathname + (qs ? `?${qs}` : ''));
  renderControls();
  renderList();
}

async function load() {
  try {
    const [active, taken, closed, takeovers, saved] = await Promise.all([
      ...STATUSES.map((status) => apiGet('api/me/listings', { status })),
      apiGet('api/me/takeovers'),
      apiGet('api/me/saved'),
    ]);
    Object.assign(data, { active: active.items, taken: taken.items, closed: closed.items, takeovers: takeovers.items, saved: saved.items });
    renderControls();
    renderList();
  } catch (err) {
    if (isAuthError(err)) {
      location.replace(loginUrl());
      return;
    }
    renderError(err);
  }
}

// ---------- rendering ----------

function renderControls() {
  for (const t of els.tabs) t.setAttribute('aria-pressed', String(t.dataset.tab === view.tab));
  for (const s of els.statuses) s.setAttribute('aria-pressed', String(s.dataset.status === view.status));
  els.statusTabs.hidden = view.tab !== 'mine';
  const n = (k) => data[k]?.length;
  const set = (key, value) => {
    if (els.counts[key]) els.counts[key].textContent = value === undefined ? '' : String(value);
  };
  set('active', n('active'));
  set('taken', n('taken'));
  set('closed', n('closed'));
  set('takeovers', n('takeovers'));
  set('saved', n('saved'));
  set('mine', data.active ? n('active') + n('taken') + n('closed') : undefined);
}

function currentKey() {
  return view.tab === 'mine' ? view.status : view.tab;
}

function renderList() {
  const key = currentKey();
  const items = data[key];
  if (!items) return;
  els.list.removeAttribute('aria-busy');
  if (items.length === 0) {
    els.list.replaceChildren(emptyState(key));
    return;
  }
  if (key === 'saved') {
    els.list.replaceChildren(...items.map((item, i) => {
      const card = listingCard(item, { onSaveChange: onSavedChange, onTake: onSavedTake, headingLevel: 2 });
      card.style.setProperty('--i', String(Math.min(i, 8)));
      return card;
    }));
    return;
  }
  els.list.replaceChildren(...items.map((item, i) => {
    const row = activityItem(item, key);
    row.style.setProperty('--i', String(Math.min(i, 8)));
    return row;
  }));
}

function activityItem(item, key) {
  const mine = key !== 'takeovers';
  const status = key === 'takeovers' ? 'taken' : key;
  return h(
    'article',
    { class: `act card--${item.type} act--${status}`, dataset: { id: item.id } },
    h('div', { class: 'act__top' }, typeBadge(item.type), categoryTag(item.category), pillFor(item, key)),
    h('h2', { class: 'act__title', id: `act-title-${item.id}` }, h('a', { href: listingUrl(item.id) }, item.title)),
    h(
      'ul',
      { class: 'act__meta' },
      h('li', {}, icon('pin', { size: 16 }), h('span', {}, item.city?.name ?? '')),
      h('li', {}, icon('clock', { size: 16 }), h('span', {}, `dodano ${formatRelative(item.created_at)}`)),
      h('li', {}, priceTag(item)),
      h('li', {}, voteTally(item)),
    ),
    key === 'taken'
      ? contactCard({ label: 'Przejął(a)', person: item.taken_by, message: item.message, messageLabel: 'Wiadomość od tej osoby', takenAt: item.taken_at })
      : null,
    key === 'takeovers'
      ? contactCard({ label: 'Kontakt do autora', person: item.author, message: item.message, messageLabel: 'Twoja wiadomość', takenAt: item.taken_at })
      : null,
    item.can_complete && !item.completed_at
      ? h(
          'div',
          { class: 'act__actions act__actions--complete' },
          h(
            'button',
            { type: 'button', class: 'btn btn--primary btn--sm', 'aria-describedby': `act-title-${item.id}`, onClick: (e) => completeTakeover(item, key, e.currentTarget) },
            icon('check', { size: 16 }),
            h('span', {}, COMPLETE_LABEL),
          ),
        )
      : null,
    mine && key === 'active'
      ? h(
          'div',
          { class: 'act__actions' },
          h('a', { class: 'btn btn--soft btn--sm', href: `new.html?id=${encodeURIComponent(item.id)}` }, icon('edit', { size: 16 }), h('span', {}, 'Edytuj')),
          h('button', { type: 'button', class: 'btn btn--danger btn--sm', onClick: (e) => closeListing(item, e.currentTarget) }, icon('archive', { size: 16 }), h('span', {}, 'Zamknij')),
        )
      : null,
  );
}

function pillFor(item, key) {
  if (item.completed_at) return donePill();
  // Provider side of a taken order: only the payer can confirm, so this one waits.
  if (awaitingConfirmation(item, key)) return waitingPill();
  return statusPill(item.status);
}

function waitingPill() {
  return h('span', { class: 'status-pill status-pill--taken' }, icon('clock', { size: 14 }), h('span', {}, WAITING_LABEL));
}

const WAITING_LABEL = 'Czeka na potwierdzenie';

function statusPill(status) {
  const map = {
    active: ['Aktywne', 'status-pill--active'],
    taken: ['Przejęte', 'status-pill--taken'],
    closed: ['Zamknięte', 'status-pill--closed'],
  };
  const [label, cls] = map[status] ?? [status, ''];
  return h('span', { class: `status-pill ${cls}` }, label);
}

function donePill() {
  return h('span', { class: 'status-pill status-pill--done' }, icon('check', { size: 14 }), h('span', {}, DONE_LABEL));
}

const EMPTY = {
  active: ['Nie masz aktywnych ogłoszeń', 'Masz wolną chwilę, narzędzie albo umiejętność? Podaj dalej – sąsiedzi czekają.', 'new.html', 'Dodaj ogłoszenie'],
  taken: ['Nikt jeszcze nie przejął Twoich ogłoszeń', 'Gdy ktoś kliknie „Przejmuję” lub „Pomogę”, zobaczysz tu jego kontakt.', null, null],
  closed: ['Brak zamkniętych ogłoszeń', 'Ogłoszenia, które zamkniesz, trafią tutaj.', null, null],
  saved: ['Nie masz zapisanych ogłoszeń', 'Kliknij zakładkę na karcie ogłoszenia, a wróci tu, dopóki ktoś go nie przejmie.', 'index.html', 'Przeglądaj tablicę'],
  takeovers: ['Jeszcze niczego nie przejęłaś/przejąłeś', 'Przejrzyj tablicę – może ktoś w okolicy potrzebuje właśnie Twojej pomocy.', 'index.html', 'Przeglądaj tablicę'],
};

function emptyState(key) {
  const [title, text, href, cta] = EMPTY[key];
  return h(
    'div',
    { class: 'state state--empty' },
    h('span', { class: 'state__icon' }, icon('inbox', { size: 32 })),
    h('h2', { class: 'state__title' }, title),
    h('p', { class: 'state__text' }, text),
    href ? h('div', { class: 'state__actions' }, h('a', { class: 'btn btn--primary', href }, cta)) : null,
  );
}

function renderError(err) {
  els.list.removeAttribute('aria-busy');
  els.list.replaceChildren(
    h(
      'div',
      { class: 'state state--error', role: 'alert' },
      h('span', { class: 'state__icon' }, icon('cloudOff', { size: 32 })),
      h('h2', { class: 'state__title' }, 'Nie udało się wczytać Twojej aktywności'),
      h('p', { class: 'state__text' }, err?.message || 'Spróbuj ponownie za chwilę.'),
      h('div', { class: 'state__actions' }, h('button', { type: 'button', class: 'btn btn--primary', onClick: () => load() }, 'Spróbuj ponownie')),
    ),
  );
}

// ---------- actions ----------

/** Removes a card from the Saved list (unsaved, taken or gone), keeps focus nearby and shows the empty state when done. */
async function removeSaved(item) {
  if (!data.saved?.some((i) => i.id === item.id)) return;
  data.saved = data.saved.filter((i) => i.id !== item.id);
  renderControls();
  if (view.tab !== 'saved') return;
  const card = els.list.querySelector(`.card[data-id="${CSS.escape(String(item.id))}"]`);
  if (card) {
    const neighbour = [card.nextElementSibling, card.previousElementSibling].find((el) => el?.matches('.card'));
    const hadFocus = card.contains(document.activeElement);
    await removeWithFlip(card);
    if (hadFocus || !document.activeElement || document.activeElement === document.body) {
      (neighbour?.querySelector('.card__link') ?? els.list).focus({ preventScroll: true });
    }
  }
  if (data.saved.length === 0 && view.tab === 'saved') {
    renderList();
    els.list.focus({ preventScroll: true });
  }
}

function onSavedChange(item) {
  if (!item.is_saved) removeSaved(item);
}

async function onSavedTake(item, outcome) {
  if (outcome === 'taken') {
    toast(TAKEN_TOAST, { type: 'success', timeout: 6000, action: { label: 'Moje', href: 'me.html?tab=takeovers' } });
    // The takeovers tab count changed; refresh it quietly.
    apiGet('api/me/takeovers').then((r) => { data.takeovers = r.items; renderControls(); }).catch(() => {});
  }
  await removeSaved(item);
}

async function closeListing(item, btn) {
  if (!confirm(`Zamknąć ogłoszenie „${item.title}”? Zniknie z tablicy i nie będzie można tego cofnąć.`)) return;
  btn.disabled = true;
  try {
    await apiSend('DELETE', `api/listings/${item.id}`);
    data.active = data.active.filter((i) => i.id !== item.id);
    data.closed = [{ ...item, status: 'closed' }, ...(data.closed ?? [])];
    const row = els.list.querySelector(`[data-id="${CSS.escape(String(item.id))}"]`);
    if (row) await removeWithFlip(row);
    renderControls();
    if (data.active.length === 0) renderList();
    toast(`Ogłoszenie zamknięte. ${describeLeft(data.active.length)}`, { type: 'success' });
  } catch (err) {
    btn.disabled = false;
    if (err?.status === 409) {
      toast('Tego ogłoszenia nie da się już zamknąć – ktoś je przejął.', { type: 'error' });
      load();
      return;
    }
    toast(err?.message || 'Nie udało się zamknąć ogłoszenia.', { type: 'error' });
  }
}

function describeLeft(n) {
  return n === 0 ? 'Nie masz już aktywnych ogłoszeń.' : `Aktywne: ${n} ${pluralPl(n, 'ogłoszenie', 'ogłoszenia', 'ogłoszeń')}.`;
}

/** Payer confirms the job: the provider gets the amount, the row shows "Zrealizowane". */
function completeTakeover(item, key, btn) {
  // Offer: the author did the job; need: the taker did.
  const provider = key === 'takeovers' ? item.author?.display_name : item.taken_by?.display_name;
  openCompleteSheet(item, {
    provider,
    opener: btn,
    onCompleted: () => {
      const done = { ...item, completed_at: new Date().toISOString(), can_complete: false };
      data[key] = data[key].map((i) => (i.id === item.id ? done : i));
      const row = els.list.querySelector(`[data-id="${CSS.escape(String(item.id))}"]`);
      if (!row) return;
      const fresh = activityItem(done, key);
      fresh.classList.add('is-static');
      row.replaceWith(fresh);
      // The button is gone – continue at the row's heading, which now sits under the "Zrealizowane" badge.
      const heading = fresh.querySelector('.act__title');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      fresh.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    // The list is rebuilt, so the opener is gone: continue at the page heading once it has re-rendered.
    onStale: async () => {
      await load();
      const heading = document.querySelector('.me-head__title');
      heading?.focus({ preventScroll: false });
    },
  });
}
