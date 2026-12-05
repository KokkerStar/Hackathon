// Listing detail page: listing.html?id=123
import { apiGet, apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { formatDateRange, formatRelative, parseApiDate } from '../lib/format.js';
import { mountHeader } from '../components/header.js';
import { typeBadge, categoryTag, priceTag, voteTally } from '../components/listingCard.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';

const root = document.getElementById('listing-root');
const backLink = document.getElementById('back-link');

mountHeader();
wireBackLink();
load();

function wireBackLink() {
  // Return to the board with its filters intact when we came from it.
  backLink.addEventListener('click', (e) => {
    try {
      const ref = new URL(document.referrer);
      if (ref.origin === location.origin && history.length > 1 && /\/(index\.html)?$/.test(ref.pathname)) {
        e.preventDefault();
        history.back();
      }
    } catch {
      /* no referrer – follow the link */
    }
  });
}

async function load() {
  const id = new URLSearchParams(location.search).get('id');
  if (!/^\d+$/.test(id || '')) {
    renderNotFound();
    return;
  }
  try {
    const item = await apiGet(`api/listings/${id}`);
    render(item);
  } catch (err) {
    if (err?.status === 404) renderNotFound();
    else renderError(err);
  }
}

function fact(iconName, label, value, extraClass = '') {
  return h(
    'div',
    { class: `fact ${extraClass}`.trim() },
    h('span', { class: 'fact__icon' }, icon(iconName, { size: 20 })),
    h('div', {}, h('dt', { class: 'fact__label' }, label), h('dd', { class: 'fact__value' }, value)),
  );
}

function render(item) {
  document.title = `${item.title} – Podaj Dalej`;
  const when = formatDateRange(item.available_from, item.available_to) || 'Termin do ustalenia';
  const created = parseApiDate(item.created_at);
  const shareBtn = h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onClick: () => share(item) }, icon('share', { size: 18 }), h('span', {}, 'Udostępnij'));

  root.replaceChildren(
    h(
      'article',
      { class: `detail detail--${item.type}` },
      h(
        'header',
        { class: 'detail__head' },
        h('div', { class: 'detail__tags' }, typeBadge(item.type), categoryTag(item.category)),
        h('h1', { class: 'detail__title' }, item.title),
        h(
          'p',
          { class: 'detail__byline' },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(item.author?.display_name)),
          h('span', {}, item.author?.display_name ?? ''),
          h('span', { class: 'dot', 'aria-hidden': 'true' }, '·'),
          h('time', { datetime: created ? created.toISOString() : '' }, `dodano ${formatRelative(item.created_at)}`),
        ),
      ),
      h(
        'div',
        { class: 'detail__layout' },
        h(
          'section',
          { class: 'detail__body', 'aria-label': 'Opis' },
          h('h2', { class: 'detail__h2' }, item.type === 'offer' ? 'Co oferuję' : 'Czego szukam'),
          h('p', { class: 'detail__desc' }, item.description),
        ),
        h(
          'aside',
          { class: 'detail__side' },
          h('div', { class: 'detail__price' }, priceTag(item, 'price--lg')),
          h(
            'dl',
            { class: 'facts' },
            fact('pin', 'Miejsce', item.city?.name ?? ''),
            fact('calendar', 'Dostępność', when),
          ),
          // Task 9 fills these: vote buttons and the take action ("Przejmuję" / "Pomogę").
          h('div', { class: 'detail__votes', id: 'listing-votes', 'data-slot': 'votes' }, h('span', { class: 'detail__votes-label' }, 'Głosy sąsiadów'), voteTally(item)),
          h('div', { class: 'detail__actions', id: 'listing-actions', 'data-slot': 'take' }),
          item.is_mine && item.status === 'active' ? ownerActions(item) : null,
          h('div', { class: 'detail__share' }, shareBtn),
        ),
      ),
    ),
  );
}

function ownerActions(item) {
  return h(
    'div',
    { class: 'detail__owner', 'data-slot': 'owner' },
    h('a', { class: 'btn btn--soft btn--sm', href: `new.html?id=${item.id}` }, 'Edytuj'),
    h('button', { type: 'button', class: 'btn btn--danger btn--sm', onClick: (e) => closeListing(item, e.currentTarget) }, 'Zamknij ogłoszenie'),
  );
}

async function closeListing(item, btn) {
  if (!confirm('Zamknąć to ogłoszenie? Zniknie z tablicy i nie będzie można tego cofnąć.')) return;
  btn.disabled = true;
  try {
    await apiSend('DELETE', `api/listings/${item.id}`);
    toast('Ogłoszenie zamknięte.', { type: 'success' });
    setTimeout(() => location.assign('index.html'), 600);
  } catch (err) {
    toast(err?.message || 'Nie udało się zamknąć ogłoszenia.', { type: 'error' });
    btn.disabled = false;
  }
}

function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

async function share(item) {
  const url = location.href;
  if (navigator.share) {
    try {
      await navigator.share({ title: item.title, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Link skopiowany – podaj dalej!', { type: 'success' });
  } catch {
    toast('Nie udało się skopiować linku.', { type: 'error' });
  }
}

function renderNotFound() {
  document.title = 'Nie znaleziono ogłoszenia – Podaj Dalej';
  root.replaceChildren(
    h(
      'div',
      { class: 'state state--notfound' },
      h('span', { class: 'state__icon' }, icon('searchX', { size: 32 })),
      h('p', { class: 'state__code' }, '404'),
      h('h1', { class: 'state__title' }, 'Tego ogłoszenia już tu nie ma'),
      h('p', { class: 'state__text' }, 'Mogło zostać przejęte przez kogoś z sąsiedztwa albo zamknięte przez autora. Na tablicy czeka więcej.'),
      h('div', { class: 'state__actions' }, h('a', { class: 'btn btn--primary', href: 'index.html' }, icon('arrowLeft', { size: 18 }), h('span', {}, 'Wróć do tablicy'))),
    ),
  );
}

function renderError(err) {
  root.replaceChildren(
    h(
      'div',
      { class: 'state state--error', role: 'alert' },
      h('span', { class: 'state__icon' }, icon('cloudOff', { size: 32 })),
      h('h1', { class: 'state__title' }, 'Nie udało się wczytać ogłoszenia'),
      h('p', { class: 'state__text' }, err?.message || 'Spróbuj ponownie za chwilę.'),
      h('div', { class: 'state__actions' }, h('button', { type: 'button', class: 'btn btn--primary', onClick: () => { root.replaceChildren(skeleton()); load(); } }, 'Spróbuj ponownie')),
    ),
  );
}

function skeleton() {
  return h('div', { class: 'detail detail--skeleton', 'aria-hidden': 'true' }, h('div', { class: 'sk sk--badge' }), h('div', { class: 'sk sk--h1' }), h('div', { class: 'sk sk--line' }), h('div', { class: 'sk sk--line sk--short' }));
}
