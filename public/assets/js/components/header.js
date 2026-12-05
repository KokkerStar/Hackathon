// Site header: wordmark, "Dodaj ogłoszenie" and the auth slot (#auth-slot, wired in Task 5).
import { h } from '../lib/dom.js';
import { icon } from './icons.js';
import { fetchMe, logout } from '../lib/auth.js';
import { initials } from './contactCard.js';

export function renderAuthSlot(slot, user = null) {
  if (!user) {
    const next = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    slot.replaceChildren(
      h('a', { class: 'btn btn--ghost btn--sm', href: `login.html?next=${next}` }, icon('user', { size: 18 }), h('span', {}, 'Zaloguj się')),
    );
    return;
  }
  slot.replaceChildren(
    h(
      'span',
      { class: 'auth-user' },
      h(
        'a',
        {
          class: 'btn btn--ghost btn--sm auth-user__mine',
          href: 'me.html',
          title: `Moje ogłoszenia i przejęcia – ${user.display_name}`,
          'aria-current': /(^|\/)me\.html$/.test(location.pathname) ? 'page' : null,
        },
        icon('inbox', { size: 18 }),
        h('span', {}, 'Moje'),
      ),
      h(
        'span',
        { class: 'auth-user__name', title: user.display_name },
        h('span', { class: 'avatar avatar--sm', 'aria-hidden': 'true' }, initials(user.display_name)),
        h('span', { class: 'auth-user__label' }, user.display_name),
      ),
      h(
        'button',
        {
          class: 'btn btn--ghost btn--sm auth-user__logout',
          type: 'button',
          onClick: async () => {
            await logout().catch(() => {});
            if (document.body.dataset.requiresAuth !== undefined) {
              location.assign('index.html');
              return;
            }
            renderAuthSlot(slot, null);
          },
        },
        icon('logout', { size: 18 }),
        h('span', {}, 'Wyloguj'),
      ),
    ),
  );
}

export function mountHeader(root = document.getElementById('site-header')) {
  const authSlot = h('div', { class: 'site-header__auth', id: 'auth-slot' });
  root.replaceChildren(
    h(
      'div',
      { class: 'site-header__inner container' },
      h(
        'a',
        { class: 'brand', href: 'index.html', 'aria-label': 'Podaj Dalej – strona główna' },
        h('span', { class: 'brand__mark' }, icon('forward', { size: 20 })),
        h('span', { class: 'brand__name' }, 'Podaj', h('em', {}, ' Dalej')),
      ),
      h(
        'nav',
        { class: 'site-header__actions', 'aria-label': 'Konto i ogłoszenia' },
        h('a', { class: 'btn btn--primary btn--sm site-header__add', href: 'new.html' }, icon('plus', { size: 18 }), h('span', { class: 'label-long' }, 'Dodaj ogłoszenie'), h('span', { class: 'label-short' }, 'Dodaj')),
        authSlot,
      ),
    ),
  );
  renderAuthSlot(authSlot, null);
  const user = fetchMe().then((u) => {
    if (u) renderAuthSlot(authSlot, u);
    return u;
  });
  return { authSlot, user };
}
