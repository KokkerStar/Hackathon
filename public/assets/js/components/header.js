// Site header: wordmark, "Dodaj ogłoszenie" and the auth slot (#auth-slot, wired in Task 5).
import { h } from '../lib/dom.js';
import { icon } from './icons.js';
import { fetchMe, logout } from '../lib/auth.js';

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
      icon('user', { size: 18 }),
      h('span', { class: 'auth-user__name' }, user.display_name),
      h(
        'button',
        {
          class: 'btn btn--ghost btn--sm auth-user__logout',
          type: 'button',
          onClick: async () => {
            await logout().catch(() => {});
            renderAuthSlot(slot, null);
          },
        },
        'Wyloguj',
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
  fetchMe().then((user) => user && renderAuthSlot(authSlot, user));
  return { authSlot };
}
