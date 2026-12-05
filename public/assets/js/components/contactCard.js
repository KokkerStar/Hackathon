// Contact box for the two parties of a takeover (listing page + "Moje").
import { h } from '../lib/dom.js';
import { formatRelative } from '../lib/format.js';
import { icon } from './icons.js';

/**
 * @param opts.label        e.g. "Przyjął(a)" / "Kontakt do autora"
 * @param opts.person       { display_name, email }
 * @param opts.message      optional takeover message
 * @param opts.messageLabel label above the message
 * @param opts.takenAt      API datetime
 */
export function contactCard({ label, person, message, messageLabel = 'Wiadomość', takenAt }) {
  const email = person?.email ?? '';
  return h(
    'div',
    { class: 'contact', role: 'group', 'aria-label': `${label}: ${person?.display_name ?? ''}` },
    h('p', { class: 'contact__label' }, icon('hand', { size: 16 }), h('span', {}, label), takenAt ? h('span', { class: 'contact__when' }, `· ${formatRelative(takenAt)}`) : null),
    h(
      'div',
      { class: 'contact__person' },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(person?.display_name)),
      h(
        'div',
        { class: 'contact__who' },
        h('strong', {}, person?.display_name ?? ''),
        email ? h('a', { class: 'contact__email', href: mailtoHref(email) }, icon('mail', { size: 16 }), h('span', {}, email)) : null,
      ),
    ),
    message
      ? h('figure', { class: 'contact__msg' }, h('figcaption', {}, messageLabel), h('blockquote', {}, message))
      : null,
  );
}

/** mailto: link with the address percent-encoded (keeps "@"), so "?" / "&" in data cannot add headers like bcc. */
export function mailtoHref(email) {
  return `mailto:${String(email).split('@').map(encodeURIComponent).join('@')}`;
}

export function initials(name = '') {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
