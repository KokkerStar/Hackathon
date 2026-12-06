// Light/dark theme – pure logic (no DOM). The DOM glue lives in components/themeToggle.js;
// assets/js/theme-init.js applies a stored choice before first paint (keep its key/colours in sync).

export const THEME_KEY = 'swapit-theme';
export const THEMES = ['light', 'dark'];

/** Browser chrome colour per theme – the values of the two media-based <meta name="theme-color"> tags. */
export const THEME_COLORS = { light: '#1f5c43', dark: '#121815' };

/** A stored value → 'light' | 'dark', or null when nothing (valid) was chosen. */
export function parseStored(value) {
  return THEMES.includes(value) ? value : null;
}

/** The theme in effect: an explicit choice wins, otherwise the system preference. */
export function resolveTheme(stored, systemPrefersDark) {
  return parseStored(stored) ?? (systemPrefersDark ? 'dark' : 'light');
}

export function nextTheme(current) {
  return current === 'dark' ? 'light' : 'dark';
}

/** Accessible name / tooltip of the toggle: says what a click does. */
export function toggleLabel(current) {
  return current === 'dark' ? 'Włącz tryb jasny' : 'Włącz tryb ciemny';
}

/** Icon shown on the toggle: the moon offers dark mode, the sun offers light mode. */
export function toggleIcon(current) {
  return current === 'dark' ? 'sun' : 'moon';
}

export function themeColor(theme) {
  return THEME_COLORS[theme === 'dark' ? 'dark' : 'light'];
}
