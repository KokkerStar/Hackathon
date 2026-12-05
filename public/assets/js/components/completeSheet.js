// "Potwierdź realizację": confirmation sheet (native <dialog>) for the payer of a takeover.
import { apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { goToLogin, isAuthError } from '../lib/auth.js';
import { completionSummary } from '../lib/wallet.js';
import { formatSc } from '../lib/format.js';
import { icon } from './icons.js';
import { toast } from './toast.js';
import { scNote, showFundsError, isFundsError } from './scNotes.js';

export const COMPLETE_LABEL = 'Potwierdź realizację';
export const DONE_LABEL = 'Zrealizowane';

/**
 * Opens the sheet. The payer is the taker of an offer or the author of a need.
 * @param opts.provider     display name of the person who did the job (may be empty)
 * @param opts.opener       element that gets focus back when the sheet is dismissed
 * @param opts.onCompleted({ listing_id, amount, balance })  200 – after the sheet has closed
 * @param opts.onStale(err) 403/404/409 – the takeover can no longer be confirmed; the caller reloads and moves focus
 */
export function openCompleteSheet(item, { provider = '', opener, onCompleted, onStale } = {}) {
  const type = item.type === 'need' ? 'need' : 'offer';
  const titleId = `complete-title-${item.id}`;
  const bodyId = `complete-body-${item.id}`;
  const error = h('p', { class: 'field-error take-sheet__error', role: 'alert', hidden: true });
  const confirmBtn = h('button', { type: 'submit', class: 'btn btn--primary', 'aria-describedby': bodyId }, icon('check', { size: 18 }), h('span', {}, 'Tak, potwierdzam'));
  const cancelBtn = h('button', { type: 'button', class: 'btn btn--ghost', onClick: () => close() }, 'Anuluj');

  const dialog = h(
    'dialog',
    { class: `sheet complete-sheet take-sheet--${type}`, 'aria-labelledby': titleId, 'aria-describedby': bodyId },
    h(
      'form',
      { class: 'sheet__inner', method: 'dialog', onSubmit: submit },
      h('span', { class: 'sheet__grip', 'aria-hidden': 'true' }),
      h(
        'header',
        { class: 'sheet__head' },
        h('h2', { class: 'sheet__title', id: titleId }, 'Potwierdzić realizację?'),
        h('button', { type: 'button', class: 'icon-btn sheet__close', 'aria-label': 'Zamknij', onClick: () => close() }, icon('x', { size: 20 })),
      ),
      h('p', { class: 'take-sheet__listing' }, h('span', { class: `type-badge type-badge--${type}` }, type === 'offer' ? 'Oferuję' : 'Szukam'), h('strong', {}, item.title)),
      scNote(completionSummary(item, provider), { id: bodyId }),
      h('p', { class: 'sheet__lead' }, 'Potwierdź dopiero wtedy, gdy wszystko zostało zrobione – tego kroku nie można cofnąć.'),
      error,
      h('div', { class: 'sheet__actions' }, cancelBtn, confirmBtn),
    ),
  );

  let sending = false;
  let restoreFocus = true;
  dialog.addEventListener('cancel', (e) => {
    if (sending) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && !sending) close();
  });

  document.body.append(dialog);
  dialog.showModal();
  // Start on "Anuluj": the confirming action moves Swapcoins and cannot be undone.
  cancelBtn.focus();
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
    try {
      const res = await apiSend('POST', `api/listings/${item.id}/complete`, {});
      sending = false;
      restoreFocus = false; // the caller re-renders the row and moves focus itself
      close();
      if (Number.isFinite(Number(res?.balance))) {
        window.dispatchEvent(new CustomEvent('swapit:balance', { detail: { balance: Number(res.balance) } }));
        toast(`Zrealizowano. Saldo: ${formatSc(res.balance)}`, { type: 'success', timeout: 6000 });
      } else {
        toast('Zrealizowano.', { type: 'success' });
      }
      onCompleted?.(res);
    } catch (err) {
      sending = false;
      confirmBtn.removeAttribute('aria-disabled');
      cancelBtn.disabled = false;
      dialog.classList.remove('is-busy');
      if (isAuthError(err)) {
        goToLogin();
        return;
      }
      if (isFundsError(err)) {
        showFundsError(error, err?.message);
        confirmBtn.focus({ preventScroll: true });
        return;
      }
      if (err?.status === 403 || err?.status === 404 || err?.status === 409) {
        restoreFocus = false; // the caller reloads the list and moves focus to a stable element
        close();
        toast(err?.message || 'Tego zlecenia nie można teraz potwierdzić.', { type: 'error' });
        onStale?.(err);
        return;
      }
      error.textContent = err?.message || 'Nie udało się potwierdzić realizacji. Spróbuj ponownie.';
      error.hidden = false;
      confirmBtn.focus({ preventScroll: true });
    }
  }
}
