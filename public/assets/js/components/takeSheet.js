// "Przyjmuję" / "Pomogę": button + confirmation sheet (native <dialog>) with an optional message.
import { apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { hasSession, goToLogin, isAuthError } from '../lib/auth.js';
import { icon } from './icons.js';
import { toast } from './toast.js';
import { paymentSummary, fundsErrorEarnLink } from '../lib/wallet.js';
import { scNote, showFundsError, isFundsError } from './scNotes.js';

const MESSAGE_MAX = 500;
const LABEL = { offer: 'Przyjmuję', need: 'Pomogę' };
const CONFIRM = { offer: 'Tak, przyjmuję', need: 'Tak, pomogę' };
const SHEET_TITLE = { offer: 'Przyjmujesz ogłoszenie', need: 'Zgłaszasz się do pomocy' };
const SHEET_LEAD = {
  offer: 'Autor dostanie Twój kontakt, a Ty jego. Ogłoszenie zniknie z tablicy – nikt inny go już nie przyjmie.',
  need: 'Autor dostanie Twój kontakt, a Ty jego. Ogłoszenie zniknie z tablicy, żeby nikt nie zgłaszał się podwójnie.',
};
const PLACEHOLDER = {
  offer: 'Np. Chętnie odbiorę w sobotę przed południem.',
  need: 'Np. Mogę pomóc we wtorek po 17:00.',
};

export const TAKEN_TOAST = 'Przyjęte! Kontakt do autora znajdziesz w zakładce Moje';
export const GONE_TOAST = 'Ktoś już przyjął to ogłoszenie';

export function takeLabel(type) {
  return LABEL[type] ?? LABEL.offer;
}

/**
 * Button that runs the whole take flow.
 * @param opts.onTaken(item)  201 – the listing is now ours
 * @param opts.onGone(item)   409/404 – someone was faster (or it was closed); the caller removes it
 * @param opts.block          full-width primary button (listing page)
 */
export function takeButton(item, { onTaken, onGone, block = false } = {}) {
  return h(
    'button',
    {
      type: 'button',
      class: `btn btn--primary ${block ? 'btn--block take-btn--lg' : 'btn--sm'} take-btn take-btn--${item.type}`,
      onClick: (e) => {
        if (!hasSession()) {
          goToLogin();
          return;
        }
        openTakeSheet(item, { onTaken, onGone, opener: e.currentTarget });
      },
    },
    icon(item.type === 'need' ? 'heart' : 'hand', { size: 18 }),
    h('span', {}, takeLabel(item.type)),
  );
}

export function openTakeSheet(item, { onTaken, onGone, opener } = {}) {
  const type = item.type === 'need' ? 'need' : 'offer';
  const fieldId = `take-msg-${item.id}`;
  const textarea = h('textarea', {
    class: 'input take-sheet__msg',
    id: fieldId,
    name: 'message',
    rows: '3',
    maxlength: String(MESSAGE_MAX),
    placeholder: PLACEHOLDER[type],
    'aria-describedby': `${fieldId}-count`,
  });
  const counter = h('span', { class: 'counter', id: `${fieldId}-count`, 'aria-live': 'off' }, `0 / ${MESSAGE_MAX}`);
  textarea.addEventListener('input', () => {
    counter.textContent = `${textarea.value.length} / ${MESSAGE_MAX}`;
  });
  const error = h('p', { class: 'field-error take-sheet__error', role: 'alert', hidden: true });
  const confirmBtn = h('button', { type: 'submit', class: `btn btn--primary take-btn take-btn--${type}`, 'aria-describedby': `take-pay-${item.id}` }, icon(type === 'need' ? 'heart' : 'hand', { size: 18 }), h('span', {}, CONFIRM[type]));
  const cancelBtn = h('button', { type: 'button', class: 'btn btn--ghost', onClick: () => close() }, 'Anuluj');

  const titleId = `take-title-${item.id}`;
  const dialog = h(
    'dialog',
    { class: `sheet take-sheet take-sheet--${type}`, 'aria-labelledby': titleId },
    h(
      'form',
      { class: 'sheet__inner', method: 'dialog', onSubmit: submit },
      h('span', { class: 'sheet__grip', 'aria-hidden': 'true' }),
      h(
        'header',
        { class: 'sheet__head' },
        h('h2', { class: 'sheet__title', id: titleId }, SHEET_TITLE[type]),
        h('button', { type: 'button', class: 'icon-btn sheet__close', 'aria-label': 'Zamknij', onClick: () => close() }, icon('x', { size: 20 })),
      ),
      h('p', { class: 'take-sheet__listing' }, h('span', { class: `type-badge type-badge--${type}` }, type === 'offer' ? 'Oferuję' : 'Szukam'), h('strong', {}, item.title)),
      h('p', { class: 'sheet__lead' }, SHEET_LEAD[type]),
      h(
        'div',
        { class: 'field' },
        h('div', { class: 'lform__meta' }, h('label', { class: 'field__label', for: fieldId }, 'Wiadomość do autora ', h('span', { class: 'field__optional' }, '(opcjonalnie)')), counter),
        textarea,
      ),
      scNote(paymentSummary(item, 'taker'), { id: `take-pay-${item.id}` }),
      error,
      h('div', { class: 'sheet__actions' }, cancelBtn, confirmBtn),
    ),
  );

  let sending = false;
  dialog.addEventListener('cancel', (e) => {
    if (sending) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  // Click on the backdrop (outside the form) closes the sheet.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && !sending) close();
  });

  document.body.append(dialog);
  dialog.showModal();
  requestAnimationFrame(() => dialog.classList.add('is-open'));

  function close() {
    if (sending) return;
    dialog.classList.remove('is-open');
    dialog.close();
  }

  async function submit(e) {
    e.preventDefault();
    if (sending) return;
    sending = true;
    error.hidden = true;
    confirmBtn.setAttribute('aria-disabled', 'true');
    cancelBtn.disabled = true;
    dialog.classList.add('is-busy');
    const message = textarea.value.trim();
    try {
      await apiSend('POST', `api/listings/${item.id}/take`, message ? { message } : {});
      sending = false;
      close();
      onTaken?.(item);
    } catch (err) {
      sending = false;
      confirmBtn.removeAttribute('aria-disabled');
      cancelBtn.disabled = false;
      dialog.classList.remove('is-busy');
      if (isAuthError(err)) {
        goToLogin();
        return;
      }
      if (err?.status === 409 || err?.status === 404) {
        close();
        toast(GONE_TOAST, { type: 'error' });
        onGone?.(item);
        return;
      }
      if (err?.code === 'own_listing') {
        close();
        toast('To Twoje ogłoszenie – nie możesz go przyjąć.', { type: 'info' });
        return;
      }
      if (isFundsError(err)) {
        // Offer: the taker is short (link to earning SC). Need: the author cannot pay – server message only.
        showFundsError(error, err?.message, { earnLink: fundsErrorEarnLink(type) });
        confirmBtn.focus({ preventScroll: true });
        return;
      }
      error.textContent = err?.fields?.message || err?.message || 'Nie udało się przyjąć ogłoszenia. Spróbuj ponownie.';
      error.hidden = false;
    }
  }
}
