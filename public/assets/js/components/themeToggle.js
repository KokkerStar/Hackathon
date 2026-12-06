// Header button switching light/dark mode. The choice is kept in localStorage (key swapit-theme);
// without one the page follows the system (tokens.css media query). theme-init.js re-applies it on load.
import { h } from '../lib/dom.js';
import { icon } from './icons.js';
import { THEME_KEY, parseStored, resolveTheme, nextTheme, toggleLabel, toggleIcon, themeColor } from '../lib/theme.js';

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let sessionChoice = null; // used when localStorage throws (private mode): the toggle still works for this page

function readStored() {
  try {
    return parseStored(localStorage.getItem(THEME_KEY)) ?? sessionChoice;
  } catch {
    return sessionChoice;
  }
}

function writeStored(theme) {
  sessionChoice = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch { /* storage blocked – keep the session choice */ }
}

export function currentTheme() {
  const explicit = parseStored(document.documentElement.dataset.theme);
  return explicit ?? resolveTheme(readStored(), systemDark());
}

/** Sets html[data-theme] and the browser chrome colour; animates colours briefly unless motion is reduced. */
export function applyTheme(theme, { animate = false } = {}) {
  const root = document.documentElement;
  if (animate && !reducedMotion()) {
    root.classList.add('theme-anim');
    clearTimeout(applyTheme.timer);
    applyTheme.timer = setTimeout(() => root.classList.remove('theme-anim'), 320);
  }
  root.dataset.theme = theme;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', themeColor(theme));
  syncButtons();
}

function syncButton(btn) {
  const theme = currentTheme();
  const label = toggleLabel(theme);
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.dataset.state = theme;
  btn.replaceChildren(icon(toggleIcon(theme), { size: 20 }));
}

function syncButtons() {
  for (const btn of document.querySelectorAll('.theme-toggle')) syncButton(btn);
}

let listening = false;
function listenToSystem() {
  if (listening || typeof matchMedia !== 'function') return;
  listening = true;
  // no explicit choice → the page follows the system live; keep the button's icon/label in step
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', syncButtons);
}

export function themeToggle() {
  const btn = h('button', {
    class: 'icon-btn theme-toggle',
    type: 'button',
    onClick: () => {
      const next = nextTheme(currentTheme());
      writeStored(next);
      applyTheme(next, { animate: true });
    },
  });
  syncButton(btn);
  listenToSystem();
  return btn;
}
