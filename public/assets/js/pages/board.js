// Board page: tabs, search, filters (URL-synced), sort, chips, infinite scroll.
import { apiGet } from '../lib/api.js';
import { h, debounce, prefersReducedMotion } from '../lib/dom.js';
import { DEFAULT_FILTERS, filtersFromSearch, filtersToSearch, activeFilterCount, toApiParams } from '../lib/filters.js';
import { formatDateRange, formatScRange, pluralPl } from '../lib/format.js';
import { mountHeader } from '../components/header.js';
import { listingCard, skeletonCard } from '../components/listingCard.js';
import { filterPanel, PRICE_TYPE_LABEL } from '../components/filterPanel.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { TAKEN_TOAST } from '../components/takeSheet.js';
import { reorderAfterVote } from '../lib/voteState.js';
import { flip, removeWithFlip } from '../lib/flip.js';

const PER_PAGE = 12;
const SORT_LABEL = { popular: 'Popularne', newest: 'Najnowsze', distance: 'Najbliżej', price_asc: 'Cena rosnąco', price_desc: 'Cena malejąco' };
const TYPE_CHIP = { offer: 'Tylko oferty', need: 'Tylko potrzeby' };

const $ = (id) => document.getElementById(id);
const els = {
  search: $('search'),
  searchClear: $('search-clear'),
  tabs: [...document.querySelectorAll('[data-type-tab]')],
  filtersBtn: $('filters-toggle'),
  filtersCount: $('filters-count'),
  sort: $('sort'),
  count: $('result-count'),
  chips: $('chips'),
  notice: $('notice'),
  results: $('results'),
  sentinel: $('sentinel'),
  end: $('list-end'),
  host: $('filters-host'),
  backdrop: $('backdrop'),
};

const desktop = window.matchMedia('(min-width: 1024px)');
const state = {
  filters: filtersFromSearch(location.search),
  page: 0,
  total: null,
  items: [], // listings currently on the board, in display order
  sortApplied: null,
  loading: false,
  error: null,
  done: false,
  controller: null,
  generation: 0,
};
let dict = { categories: [], cities: [] };
let panel;

mountHeader();
dropLegacyParams();
init();

/** Old links may carry price types that no longer exist (exchange, negotiable): rewrite the URL without them. */
function dropLegacyParams() {
  const raw = new URLSearchParams(location.search).get('price_type');
  if (raw !== null && raw.split(',').map((s) => s.trim()).filter(Boolean).join(',') !== state.filters.priceTypes.join(',')) {
    history.replaceState(history.state, '', location.pathname + filtersToSearch(state.filters) + location.hash);
  }
}

async function init() {
  renderControls();
  showSkeletons(6);
  try {
    const [categories, cities] = await Promise.all([apiGet('api/categories'), apiGet('api/cities')]);
    dict = { categories, cities };
  } catch (err) {
    showError(err);
    return;
  }
  panel = filterPanel({ ...dict, onChange: patch, onReset: resetFilters, onClose: closeSheet });
  els.host.append(panel.el);
  panel.update(state.filters, null);
  renderControls();
  syncSheetMode();
  desktop.addEventListener('change', syncSheetMode);
  wireControls();
  reload();
}

// ---------- state changes ----------

function patch(changes) {
  setFilters({ ...state.filters, ...changes });
}

function setFilters(next) {
  state.filters = next;
  history.replaceState(history.state, '', location.pathname + filtersToSearch(next) + location.hash);
  renderControls();
  panel?.update(next, null);
  reload();
}

function resetFilters() {
  setFilters({ ...DEFAULT_FILTERS, q: state.filters.q, sort: state.filters.sort });
}

// ---------- loading ----------

function reload() {
  state.controller?.abort();
  state.generation++;
  state.page = 0;
  state.total = null;
  state.items = [];
  state.sortApplied = null;
  state.done = false;
  state.error = null;
  els.end.hidden = true;
  showSkeletons(6);
  loadPage();
  const top = els.results.getBoundingClientRect().top;
  if (top < 0) els.results.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

async function loadPage() {
  if (state.loading && state.page > 0) return;
  const generation = state.generation;
  const controller = new AbortController();
  state.controller = controller;
  state.loading = true;
  const page = state.page + 1;
  if (page > 1) els.results.append(...Array.from({ length: 2 }, skeletonCard));

  try {
    const data = await apiGet('api/listings', { ...toApiParams(state.filters), page, per_page: PER_PAGE }, { signal: controller.signal });
    if (generation !== state.generation) return;
    removeSkeletons();
    state.page = page;
    state.total = data.total;
    state.sortApplied = data.sort_applied ?? state.filters.sort;
    renderItems(data.items, page === 1);
    state.done = page * PER_PAGE >= data.total || data.items.length === 0;
    renderCount();
    renderNotice(data.sort_applied);
    els.chips.hidden = els.chips.childElementCount === 0;
    panel?.update(state.filters, data.total);
    els.end.hidden = !(state.done && data.total > PER_PAGE);
  } catch (err) {
    if (err?.name === 'AbortError' || generation !== state.generation) return;
    removeSkeletons();
    if (page === 1) showError(err);
    else showLoadMoreError(err);
  } finally {
    if (generation === state.generation) {
      state.loading = false;
      // Re-observe so a still-visible sentinel triggers the next page on tall screens.
      observer.unobserve(els.sentinel);
      if (!state.done && !state.error) observer.observe(els.sentinel);
    }
  }
}

const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((e) => e.isIntersecting) && !state.loading && !state.done && !state.error && state.page > 0) loadPage();
  },
  { rootMargin: '600px 0px' },
);

// ---------- rendering ----------

function showSkeletons(n) {
  els.results.setAttribute('aria-busy', 'true');
  els.results.replaceChildren(...Array.from({ length: n }, skeletonCard));
}

function removeSkeletons() {
  els.results.querySelectorAll('.card--skeleton').forEach((el) => el.remove());
  els.results.removeAttribute('aria-busy');
}

function renderItems(items, first) {
  if (first) els.results.replaceChildren();
  if (first && items.length === 0) {
    els.results.append(emptyState());
    return;
  }
  // Votes/takeovers shift offset pagination; skip anything already on the board.
  const seen = new Set(state.items.map((i) => i.id));
  items
    .filter((item) => !seen.has(item.id))
    .forEach((item, i) => {
      state.items.push(item);
      const card = listingCard(item, { onVote: onCardVote, onTake: onCardTake });
      card.style.setProperty('--i', String(Math.min(i, 8)));
      // Once the entrance is over, drop it so re-inserting the node (reorder) can never replay it.
      card.addEventListener('animationend', (e) => { if (e.target === card && e.animationName === 'rise-in') card.classList.add('is-entered'); });
      els.results.append(card);
    });
}

const cardEl = (id) => els.results.querySelector(`.card[data-id="${CSS.escape(String(id))}"]`);

function onCardVote(item) {
  const next = reorderAfterVote(state.items, item, state.sortApplied);
  if (next === state.items) return;
  const moved = next.findIndex((i) => i.id === item.id) !== state.items.findIndex((i) => i.id === item.id);
  state.items = next;
  if (!moved) return;
  const card = cardEl(item.id);
  const focused = card?.contains(document.activeElement) ? document.activeElement : null;
  flip(els.results, () => {
    if (!card) return;
    // Move only the changed card: before its new successor, or after the last card.
    const at = next.findIndex((i) => i.id === item.id);
    const successor = next.slice(at + 1).map((i) => cardEl(i.id)).find(Boolean);
    if (successor) els.results.insertBefore(card, successor);
    else {
      const lastCard = [...els.results.querySelectorAll('.card[data-id]')].pop();
      if (lastCard !== card) lastCard.after(card);
    }
  });
  focused?.focus({ preventScroll: true });
}

async function onCardTake(item, outcome) {
  if (outcome === 'taken') toast(TAKEN_TOAST, { type: 'success', timeout: 6000, action: { label: 'Moje', href: 'me.html?tab=takeovers' } });
  state.items = state.items.filter((i) => i.id !== item.id);
  if (state.total) state.total -= 1;
  renderCount();
  const card = cardEl(item.id);
  if (card) {
    const neighbour = [card.nextElementSibling, card.previousElementSibling].find((el) => el?.matches('.card:not(.card--skeleton)'));
    await removeWithFlip(card);
    if (!document.activeElement || document.activeElement === document.body) neighbour?.querySelector('.card__link')?.focus({ preventScroll: true });
  }
  if (state.items.length === 0 && state.done) els.results.replaceChildren(emptyState());
}

function emptyState() {
  const hasFilters = activeFilterCount(state.filters) > 0 || state.filters.q;
  return h(
    'div',
    { class: 'state state--empty' },
    h('span', { class: 'state__icon' }, icon('searchX', { size: 32 })),
    h('h2', { class: 'state__title' }, 'Nic nie znaleziono – zmień filtry albo dodaj ogłoszenie'),
    h('p', { class: 'state__text' }, 'Może ktoś w okolicy czeka właśnie na Twoją pomoc? Dodaj ogłoszenie, a sąsiedzi je zobaczą.'),
    h(
      'div',
      { class: 'state__actions' },
      hasFilters ? h('button', { type: 'button', class: 'btn btn--soft', onClick: () => setFilters({ ...DEFAULT_FILTERS }) }, 'Wyczyść filtry') : null,
      h('a', { class: 'btn btn--primary', href: 'new.html' }, icon('plus', { size: 18 }), h('span', {}, 'Dodaj ogłoszenie')),
    ),
  );
}

function showError(err) {
  state.error = err;
  const invalid = err?.status === 422;
  els.results.removeAttribute('aria-busy');
  // Nothing on the page may contradict the error: no stale sort notice, chips or "end of list".
  els.notice.replaceChildren();
  els.chips.hidden = true;
  els.end.hidden = true;
  els.results.replaceChildren(
    h(
      'div',
      { class: 'state state--error', role: 'alert' },
      h('span', { class: 'state__icon' }, icon(invalid ? 'info' : 'cloudOff', { size: 32 })),
      h('h2', { class: 'state__title' }, invalid ? 'Nie możemy zastosować tych filtrów' : 'Nie udało się wczytać ogłoszeń'),
      h('p', { class: 'state__text' }, invalid ? Object.values(err.fields || {})[0] || err.message : err?.message || 'Spróbuj ponownie za chwilę.'),
      h(
        'div',
        { class: 'state__actions' },
        invalid
          ? h('button', { type: 'button', class: 'btn btn--primary', onClick: () => setFilters({ ...DEFAULT_FILTERS }) }, 'Wyczyść filtry')
          : h('button', { type: 'button', class: 'btn btn--primary', onClick: () => { if (!panel) return location.reload(); reload(); els.results.focus({ preventScroll: true }); } }, 'Spróbuj ponownie'),
      ),
    ),
  );
  els.count.textContent = '';
}

function showLoadMoreError(err) {
  state.error = err;
  const retry = h(
    'div',
    { class: 'load-more-error', role: 'alert' },
    h('span', {}, 'Nie udało się wczytać kolejnych ogłoszeń.'),
    h('button', {
      type: 'button',
      class: 'btn btn--soft btn--sm',
      onClick: () => {
        retry.remove();
        state.error = null;
        loadPage();
      },
    }, 'Spróbuj ponownie'),
  );
  els.results.append(retry);
}

function renderCount() {
  const n = state.total ?? 0;
  els.count.textContent = `${n} ${pluralPl(n, 'ogłoszenie', 'ogłoszenia', 'ogłoszeń')}`;
}

function renderNotice(sortApplied) {
  els.notice.replaceChildren();
  if (!sortApplied || sortApplied === state.filters.sort) return;
  els.notice.append(
    h(
      'div',
      { class: 'notice', role: 'status' },
      icon('info', { size: 20 }),
      h(
        'p',
        {},
        `Sortowanie „${SORT_LABEL[state.filters.sort]}” działa po wybraniu miasta lub Twojej lokalizacji – na razie pokazujemy „${SORT_LABEL[sortApplied] ?? sortApplied}”.`,
      ),
      h('button', { type: 'button', class: 'btn btn--soft btn--sm', onClick: () => openSheet('#f-city') }, 'Wybierz miasto'),
    ),
  );
}

function renderControls() {
  const f = state.filters;
  if (document.activeElement !== els.search) els.search.value = f.q;
  els.searchClear.hidden = !els.search.value;
  for (const tab of els.tabs) tab.setAttribute('aria-pressed', String(tab.dataset.typeTab === f.type));
  els.sort.value = f.sort;
  const n = activeFilterCount(f);
  els.filtersCount.textContent = n ? `(${n})` : '';
  els.filtersBtn.classList.toggle('has-count', n > 0);
  els.filtersBtn.setAttribute('aria-label', n ? `Filtry, aktywne: ${n}` : 'Filtry');
  renderChips();
}

function renderChips() {
  const f = state.filters;
  const chips = [];
  const chip = (label, changes, iconName) =>
    chips.push(
      h(
        'button',
        { type: 'button', class: 'chip', 'aria-label': `Usuń filtr: ${label}`, onClick: () => patch(changes) },
        iconName ? icon(iconName, { size: 16 }) : null,
        h('span', {}, label),
        h('span', { class: 'chip__x', 'aria-hidden': 'true' }, '×'),
      ),
    );

  if (f.type) chip(TYPE_CHIP[f.type], { type: '' });
  for (const id of f.categories) {
    const c = dict.categories.find((x) => x.id === id);
    if (c) chip(c.name, { categories: f.categories.filter((x) => x !== id) }, c.icon);
  }
  if (f.cityId !== null) {
    const city = dict.cities.find((c) => c.id === f.cityId);
    chip(`${city?.name ?? 'Miasto'}${f.radiusKm ? ` + ${f.radiusKm} km` : ''}`, { cityId: null, radiusKm: null }, 'pin');
  } else if (f.lat !== null && f.lng !== null) {
    chip(`Blisko mnie${f.radiusKm ? ` · ${f.radiusKm} km` : ''}`, { lat: null, lng: null, radiusKm: null }, 'locate');
  }
  for (const t of f.priceTypes) chip(PRICE_TYPE_LABEL[t], { priceTypes: f.priceTypes.filter((x) => x !== t) });
  if (f.priceMin !== null || f.priceMax !== null) {
    chip(formatScRange(f.priceMin, f.priceMax), { priceMin: null, priceMax: null }, 'tag');
  }
  if (f.availableFrom || f.availableTo) chip(formatDateRange(f.availableFrom || null, f.availableTo || null), { availableFrom: '', availableTo: '' }, 'calendar');

  if (chips.length > 1) chips.push(h('button', { type: 'button', class: 'chip chip--clear', onClick: resetFilters }, 'Wyczyść wszystko'));
  els.chips.replaceChildren(...chips);
  els.chips.hidden = chips.length === 0;
}

// ---------- controls ----------

function wireControls() {
  const searchChanged = debounce(() => patch({ q: els.search.value.trim() }), 300);
  els.search.addEventListener('input', () => {
    els.searchClear.hidden = !els.search.value;
    searchChanged();
  });
  els.search.form.addEventListener('submit', (e) => {
    e.preventDefault();
    searchChanged.cancel();
    if (els.search.value.trim() !== state.filters.q) patch({ q: els.search.value.trim() });
    els.search.blur();
  });
  els.searchClear.addEventListener('click', () => {
    searchChanged.cancel();
    els.search.value = '';
    els.searchClear.hidden = true;
    patch({ q: '' });
    els.search.focus();
  });
  for (const tab of els.tabs) tab.addEventListener('click', () => patch({ type: tab.dataset.typeTab }));
  els.sort.addEventListener('change', () => patch({ sort: els.sort.value }));
  els.filtersBtn.addEventListener('click', () => openSheet());
  els.backdrop.addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel?.el.classList.contains('is-open')) closeSheet();
  });
}

// ---------- mobile bottom sheet ----------

function syncSheetMode() {
  if (desktop.matches) {
    panel.el.classList.remove('is-open');
    panel.el.inert = false;
    panel.el.setAttribute('role', 'complementary');
    panel.el.removeAttribute('aria-modal');
    els.backdrop.hidden = true;
    document.body.classList.remove('sheet-open');
  } else {
    panel.el.inert = !panel.el.classList.contains('is-open');
  }
}

function openSheet(focusSelector) {
  if (desktop.matches) {
    panel.el.querySelector(focusSelector || 'input, select')?.focus();
    return;
  }
  panel.el.setAttribute('role', 'dialog');
  panel.el.setAttribute('aria-modal', 'true');
  panel.el.inert = false;
  els.backdrop.hidden = false;
  document.body.classList.add('sheet-open');
  els.filtersBtn.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => {
    panel.el.classList.add('is-open');
    (panel.el.querySelector(focusSelector) || panel.el.querySelector('.filters__close')).focus({ preventScroll: true });
  });
}

function closeSheet() {
  if (desktop.matches) return;
  panel.el.classList.remove('is-open');
  panel.el.setAttribute('role', 'complementary');
  panel.el.removeAttribute('aria-modal');
  panel.el.inert = true;
  els.backdrop.hidden = true;
  document.body.classList.remove('sheet-open');
  els.filtersBtn.setAttribute('aria-expanded', 'false');
  els.filtersBtn.focus({ preventScroll: true });
}
