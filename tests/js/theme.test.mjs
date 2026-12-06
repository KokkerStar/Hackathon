import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  THEME_KEY,
  THEME_COLORS,
  parseStored,
  resolveTheme,
  nextTheme,
  toggleLabel,
  toggleIcon,
  themeColor,
} from '../../public/assets/js/lib/theme.js';

const read = (path) => readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8');

test('parseStored: only light/dark count as a choice', () => {
  assert.equal(parseStored('light'), 'light');
  assert.equal(parseStored('dark'), 'dark');
  for (const v of [null, undefined, '', 'auto', 'Dark', ' dark', 1, {}]) assert.equal(parseStored(v), null);
});

test('resolveTheme: explicit choice wins, otherwise the system preference', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme('garbage', true), 'dark');
  assert.equal(resolveTheme(undefined, undefined), 'light');
});

test('nextTheme flips, unknown → dark', () => {
  assert.equal(nextTheme('light'), 'dark');
  assert.equal(nextTheme('dark'), 'light');
  assert.equal(nextTheme(null), 'dark');
});

test('toggle label and icon describe the action, not the state', () => {
  assert.equal(toggleLabel('light'), 'Włącz tryb ciemny');
  assert.equal(toggleLabel('dark'), 'Włącz tryb jasny');
  assert.equal(toggleIcon('light'), 'moon');
  assert.equal(toggleIcon('dark'), 'sun');
});

test('themeColor matches the media-based <meta name="theme-color"> values', () => {
  assert.equal(themeColor('dark'), THEME_COLORS.dark);
  assert.equal(themeColor('light'), THEME_COLORS.light);
  assert.equal(themeColor('???'), THEME_COLORS.light);
  const html = read('index.html');
  assert.match(html, new RegExp(`content="${THEME_COLORS.light}" media="\\(prefers-color-scheme: light\\)"`));
  assert.match(html, new RegExp(`content="${THEME_COLORS.dark}" media="\\(prefers-color-scheme: dark\\)"`));
});

test('theme-init.js mirrors the key and colours of lib/theme.js', () => {
  const init = read('assets/js/theme-init.js');
  assert.ok(init.includes(`'${THEME_KEY}'`));
  assert.ok(init.includes(THEME_COLORS.dark) && init.includes(THEME_COLORS.light));
});

test('every page loads theme-init.js synchronously before the stylesheets', () => {
  for (const page of ['index', 'listing', 'login', 'register', 'new', 'me', 'payment', 'profile']) {
    const html = read(`${page}.html`);
    const script = html.indexOf('<script src="assets/js/theme-init.js"></script>');
    assert.ok(script > 0, `${page}.html: theme-init.js missing (or not a plain classic script)`);
    assert.ok(script < html.indexOf('rel="stylesheet"'), `${page}.html: theme-init.js must come before the CSS`);
  }
});

test('tokens.css: explicit dark and system dark use the same token set', () => {
  const css = read('assets/css/tokens.css');
  const block = (re) => {
    const m = css.match(re);
    assert.ok(m, `block not found: ${re}`);
    return m[1].split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
  };
  const explicit = block(/:root\[data-theme="dark"\] \{([^}]*)\}/);
  const system = block(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
  assert.equal(system, explicit);
  assert.match(explicit, /--bg:/);
});
