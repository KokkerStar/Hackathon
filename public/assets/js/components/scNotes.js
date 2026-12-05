// Small Swapcoin UI pieces shared by the take sheet and the completion sheet.
import { h } from '../lib/dom.js';
import { icon } from './icons.js';

export const EARN_HREF = 'profile.html#quests';
export const EARN_LABEL = 'Zobacz, jak zdobyć Swapcoiny';

/** Coin-marked note with what the action means for the viewer's Swapcoins. */
export function scNote(text, { id } = {}) {
  return h('p', { class: 'sc-note', id }, icon('coin', { size: 18 }), h('span', {}, text));
}

/**
 * Fills an error slot (role="alert") with the server's "not enough Swapcoins" message.
 * earnLink adds a link to the quests – only when the shortage is the viewer's own.
 */
export function showFundsError(slot, message, { earnLink = true } = {}) {
  slot.replaceChildren(
    h('span', {}, message || 'Masz za mało Swapcoinów.'),
    ...(earnLink ? [' ', h('a', { class: 'sc-error__link', href: EARN_HREF }, EARN_LABEL)] : []),
  );
  slot.hidden = false;
}

export const isFundsError = (err) => err?.status === 402 || err?.code === 'insufficient_funds';
