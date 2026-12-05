// Toast notifications in a polite live region.
import { h } from '../lib/dom.js';

let region;

function ensureRegion() {
  if (region?.isConnected) return region;
  region = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
  document.body.append(region);
  return region;
}

/** toast('Skopiowano link', { type: 'success' | 'error' | 'info', timeout: 4000, action: { label, href } }) */
export function toast(message, { type = 'info', timeout = 4000, action = null } = {}) {
  const el = h('div', { class: `toast toast--${type}` }, h('span', { class: 'toast__text' }, message));
  if (action) el.append(h('a', { class: 'toast__action', href: action.href }, action.label));
  const close = () => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  };
  el.append(h('button', { class: 'toast__close', type: 'button', 'aria-label': 'Zamknij powiadomienie', onClick: close }, '×'));
  ensureRegion().append(el);
  if (timeout) setTimeout(close, timeout);
  return close;
}
