// Thumbs up / down with counters. Optimistic update via applyVote(), rollback + toast on API error.
import { apiSend } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { applyVote } from '../lib/voteState.js';
import { hasSession, goToLogin, isAuthError } from '../lib/auth.js';
import { icon } from './icons.js';
import { toast } from './toast.js';

const OWN_HINT = 'To Twoje ogłoszenie – głosują sąsiedzi';
const INACTIVE_HINT = 'Głosowanie jest zamknięte – ogłoszenie nie jest już aktywne';

/**
 * @param item listing with id, upvotes, downvotes, my_vote, is_mine, status?
 * @param opts.onChange(item) called with the server-confirmed item after a successful vote
 * @param opts.onGone(item)   the listing is no longer active (409 not_active / 404) – the caller removes or reloads it
 * @param opts.size 'sm' (cards) | 'lg' (listing page)
 */
export function voteButtons(item, { onChange, onGone, size = 'sm' } = {}) {
  let state = { upvotes: item.upvotes, downvotes: item.downvotes, my_vote: item.my_vote || 0 };
  let busy = false;
  const inactive = item.status !== undefined && item.status !== 'active';
  const locked = item.is_mine || inactive;
  const hint = item.is_mine ? OWN_HINT : inactive ? INACTIVE_HINT : null;

  const count = (cls) => h('span', { class: `vote-btn__count ${cls}` });
  const upCount = count('vote-btn__count--up');
  const downCount = count('vote-btn__count--down');
  const up = h('button', { type: 'button', class: 'vote-btn vote-btn--up', onClick: () => vote(1) }, icon('thumbUp', { size: size === 'lg' ? 20 : 18 }), upCount);
  const down = h('button', { type: 'button', class: 'vote-btn vote-btn--down', onClick: () => vote(-1) }, icon('thumbDown', { size: size === 'lg' ? 20 : 18 }), downCount);
  const hintId = hint ? `vote-hint-${item.id}-${Math.random().toString(36).slice(2, 7)}` : null;
  const root = h(
    'div',
    { class: `votes votes--${size}${locked ? ' is-locked' : ''}`, role: 'group', 'aria-label': 'Głosowanie', title: hint },
    up,
    down,
    hint ? h('span', { class: 'visually-hidden', id: hintId }, hint) : null,
  );
  if (locked) {
    for (const b of [up, down]) {
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-describedby', hintId);
    }
  }

  function render(prev) {
    up.setAttribute('aria-pressed', String(state.my_vote === 1));
    down.setAttribute('aria-pressed', String(state.my_vote === -1));
    up.setAttribute('aria-label', `Głos za – ${state.upvotes}`);
    down.setAttribute('aria-label', `Głos przeciw – ${state.downvotes}`);
    upCount.textContent = String(state.upvotes);
    downCount.textContent = String(state.downvotes);
    if (prev) {
      if (prev.upvotes !== state.upvotes) bump(upCount);
      if (prev.downvotes !== state.downvotes) bump(downCount);
    }
  }

  function setBusy(on) {
    busy = on;
    root.classList.toggle('is-busy', on);
    root.setAttribute('aria-busy', String(on));
    // aria-disabled instead of the disabled attribute keeps keyboard focus on the pressed button.
    for (const b of [up, down]) {
      if (on) b.setAttribute('aria-disabled', 'true');
      else if (!locked) b.removeAttribute('aria-disabled');
    }
  }

  async function vote(clicked) {
    if (busy) return;
    if (locked) {
      toast(hint, { type: 'info' });
      return;
    }
    if (!hasSession()) {
      goToLogin();
      return;
    }
    const prev = state;
    state = applyVote(prev, clicked);
    render(prev);
    setBusy(true);
    try {
      const res = await apiSend('PUT', `api/listings/${item.id}/vote`, { value: state.my_vote });
      const shown = state;
      state = { upvotes: res.upvotes, downvotes: res.downvotes, my_vote: res.my_vote };
      render(shown);
      Object.assign(item, state, { score: res.score });
      onChange?.(item);
    } catch (err) {
      const shown = state;
      state = prev;
      render(shown);
      if (isAuthError(err)) {
        goToLogin();
        return;
      }
      const gone = err?.code === 'not_active' || err?.status === 404;
      toast(gone ? 'To ogłoszenie nie jest już aktywne – nie można na nie głosować.' : err?.message || 'Nie udało się zapisać głosu.', { type: 'error' });
      if (gone) onGone?.(item);
    } finally {
      setBusy(false);
    }
  }

  render(null);
  return root;
}

function bump(el) {
  el.classList.remove('is-bumped');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('is-bumped');
}
