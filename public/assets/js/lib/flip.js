// FLIP animation helpers (First, Last, Invert, Play) for reordering / removing cards in a grid.
import { prefersReducedMotion } from './dom.js';

const DURATION = 320;
const EASING = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

/**
 * Runs `mutate()` (which moves/removes children of `container`) and animates every child that
 * stays from its old position to its new one. No animation under prefers-reduced-motion.
 */
export function flip(container, mutate) {
  if (prefersReducedMotion() || typeof Element.prototype.animate !== 'function') {
    mutate();
    return;
  }
  const first = new Map();
  for (const el of container.children) first.set(el, el.getBoundingClientRect());
  mutate();
  for (const el of container.children) {
    const before = first.get(el);
    if (!before) continue;
    const after = el.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: DURATION, easing: EASING });
  }
}

/** Fades/shrinks `el` out, then removes it while the siblings slide into the gap. Resolves when done. */
export async function removeWithFlip(el) {
  const container = el.parentElement;
  if (!container) return;
  if (!prefersReducedMotion() && typeof el.animate === 'function') {
    el.style.pointerEvents = 'none';
    await el
      .animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.94)' }], { duration: 220, easing: EASING, fill: 'forwards' })
      .finished.catch(() => {});
  }
  flip(container, () => el.remove());
}
