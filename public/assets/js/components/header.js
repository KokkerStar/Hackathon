// Site header: wordmark, "Dodaj ogłoszenie" and the auth slot (#auth-slot, wired in Task 5).
import { h } from '../lib/dom.js';
import { icon } from './icons.js';
import { fetchMe, logout, loginUrl } from '../lib/auth.js';
import { initials } from './contactCard.js';
import { formatSc } from '../lib/format.js';
import { balanceLabel } from '../lib/wallet.js';
import { showFlashToast } from './toast.js';

const scNumber = (balance) => formatSc(balance).replace(/\s*SC$/, '');
const onPage = (file) => new RegExp(`(^|/)${file.replace('.', '\\.')}$`).test(location.pathname);

/** Header chip with the Swapcoin balance; links to the profile page. */
export function balanceChip(balance) {
  return h(
    'a',
    {
      class: 'balance-chip',
      href: 'profile.html',
      'aria-label': balanceLabel(balance),
      'aria-current': onPage('profile.html') ? 'page' : null,
    },
    icon('coin', { size: 18 }),
    h('span', {}, h('span', { class: 'balance-chip__value' }, scNumber(balance)), h('span', { class: 'balance-chip__unit' }, '\u00a0SC')),
  );
}

/** Updates the chip's visible amount and accessible name (after quest claims, payments…). */
export function updateBalanceChip(root, balance) {
  const chip = root?.querySelector('.balance-chip');
  if (!chip) return;
  const value = chip.querySelector('.balance-chip__value');
  if (value.textContent === scNumber(balance)) return;
  value.textContent = scNumber(balance);
  chip.setAttribute('aria-label', balanceLabel(balance));
  chip.classList.remove('is-bumped');
  void chip.offsetWidth; // restart the animation
  chip.classList.add('is-bumped');
}

export function renderAuthSlot(slot, user = null) {
  if (!user) {
    slot.replaceChildren(
      h('a', { class: 'btn btn--ghost btn--sm', href: loginUrl() }, icon('user', { size: 18 }), h('span', {}, 'Zaloguj się')),
    );
    return;
  }
  slot.replaceChildren(
    h(
      'span',
      { class: 'auth-user' },
      user.sc_balance != null && Number.isFinite(Number(user.sc_balance)) ? balanceChip(user.sc_balance) : null,
      h(
        'a',
        {
          class: 'btn btn--ghost btn--sm auth-user__mine',
          href: 'me.html',
          title: `Moje ogłoszenia i przejęcia – ${user.display_name}`,
          'aria-current': onPage('me.html') ? 'page' : null,
        },
        icon('inbox', { size: 18 }),
        h('span', {}, 'Moje'),
      ),
      h(
        'a',
        {
          class: 'auth-user__name',
          href: 'profile.html',
          title: `Twój profil – ${user.display_name}`,
          'aria-label': `Twój profil – ${user.display_name}`,
          'aria-current': onPage('profile.html') ? 'page' : null,
        },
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
        { class: 'brand', href: 'index.html', 'aria-label': 'Swap it – strona główna' },
        h('span', { class: 'brand__mark' }, icon('forward', { size: 20 })),
        h('span', { class: 'brand__name' }, 'Swap', h('em', {}, ' it')),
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
  showFlashToast();
  let current = null;
  const user = fetchMe().then((u) => {
    current = u;
    if (u) renderAuthSlot(authSlot, u);
    return u;
  });
  window.addEventListener('swapit:balance', (e) => {
    const balance = Number(e.detail?.balance);
    if (!current || !Number.isFinite(balance)) return;
    current = { ...current, sc_balance: balance };
    updateBalanceChip(authSlot, balance);
  });
  window.addEventListener('swapit:user', (e) => {
    if (!current || !e.detail) return;
    current = { ...current, ...e.detail };
    renderAuthSlot(authSlot, current);
  });
  return { authSlot, user };
}
