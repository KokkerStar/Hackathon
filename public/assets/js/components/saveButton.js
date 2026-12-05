// Bookmark toggle ("Zapisz ogłoszenie"). Optimistic update via toggleSaved(), rollback + toast on API error.
import { apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { toggleSaved, saveLabel, saveVisibleLabel, isExpired } from '../lib/savedState.js';
import { hasSession, goToLogin, isAuthError } from '../lib/auth.js';
import { icon } from './icons.js';
import { toast } from './toast.js';

/**
 * @param item listing with id, title, is_saved, is_mine
 * @param opts.size 'sm' (cards, icon only) | 'lg' (listing page, icon + visible label)
 * @param opts.onChange(item) called after a server-confirmed change (item.is_saved updated)
 * @param opts.onGone(item) the listing is no longer active (409 not_active / 404) – the caller removes or reloads it
 * @returns the button, or null for the viewer's own listing or a listing that is not active / expired
 */
export function saveButton(item, { size = 'sm', onChange, onGone } = {}) {
  if (item.is_mine) return null;
  if (item.status !== undefined && item.status !== 'active') return null;
  if (isExpired(item.available_to)) return null; // the server refuses expired listings (409) and the Saved tab drops them
  let state = { is_saved: Boolean(item.is_saved) };
  let busy = false;

  const label = size === 'lg' ? h('span', { class: 'save-btn__label' }) : null;
  const btn = h(
    'button',
    { type: 'button', class: `save-btn save-btn--${size}`, onClick: toggle },
    icon('bookmark', { size: 20 }),
    label,
  );

  function render() {
    const saved = state.is_saved;
    btn.setAttribute('aria-pressed', String(saved));
    btn.classList.toggle('is-saved', saved);
    const name = saveLabel(item.title, saved);
    if (label) {
      label.textContent = saveVisibleLabel(saved);
      // WCAG 2.5.3 label-in-name: the name must contain the visible text ("Zapisane"), so the pressed name is prefixed with it.
      btn.setAttribute('aria-label', saved ? `${saveVisibleLabel(true)}. ${name}` : name);
    } else {
      btn.setAttribute('aria-label', name);
    }
  }

  async function toggle() {
    if (busy) return;
    if (!hasSession()) {
      goToLogin();
      return;
    }
    const prev = state;
    state = toggleSaved(prev);
    render();
    busy = true;
    btn.setAttribute('aria-disabled', 'true');
    btn.classList.add('is-busy');
    try {
      await apiSend(state.is_saved ? 'PUT' : 'DELETE', `api/listings/${item.id}/save`);
      item.is_saved = state.is_saved;
      toast(state.is_saved ? 'Zapisano ogłoszenie.' : 'Usunięto z zapisanych.', { type: 'success' });
      onChange?.(item);
    } catch (err) {
      state = prev;
      render();
      if (isAuthError(err)) {
        goToLogin();
        return;
      }
      const gone = err?.code === 'not_active' || err?.status === 404;
      if (gone) onGone?.(item);
      toast(gone ? 'To ogłoszenie nie jest już aktywne – nie można go zapisać.' : err?.message || 'Nie udało się zmienić zapisu.', { type: 'error' });
    } finally {
      busy = false;
      btn.removeAttribute('aria-disabled');
      btn.classList.remove('is-busy');
    }
  }

  render();
  return btn;
}
