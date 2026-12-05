// Session helpers shared by header and auth pages.
import { apiGet, apiSend } from './api.js';

/** Returns a same-origin relative path for post-login redirects, else the fallback (blocks open redirects). */
export function safeNext(raw, fallback = 'index.html') {
  if (typeof raw !== 'string' || raw === '') return fallback;
  if (/[\\\u0000-\u001f]/.test(raw)) return fallback; // backslashes/control chars are treated as slashes by browsers
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) return fallback; // absolute / protocol-relative
  if (raw.startsWith('/')) return raw;
  return /^[\w][\w./-]*(\?[^#]*)?(#.*)?$/.test(raw) ? raw : fallback;
}

export function storeSession({ csrf_token: token }) {
  if (token) sessionStorage.setItem('csrf', token);
}

/** Current user or null; refreshes the stored CSRF token. */
export async function fetchMe() {
  try {
    const me = await apiGet('api/auth/me');
    storeSession(me);
    return me.user;
  } catch (err) {
    if (err.status === 401) sessionStorage.removeItem('csrf');
    return null;
  }
}

export async function logout() {
  try {
    await apiSend('POST', 'api/auth/logout');
  } finally {
    sessionStorage.removeItem('csrf');
  }
}

/** Cheap client-side hint: a CSRF token is only stored while a session exists (set by fetchMe / login). */
export function hasSession() {
  return Boolean(sessionStorage.getItem('csrf'));
}

/** login.html?next=<current page> */
export function loginUrl() {
  const here = location.pathname.split('/').pop() || 'index.html';
  return `login.html?next=${encodeURIComponent(here + location.search)}`;
}

export function goToLogin() {
  location.assign(loginUrl());
}

/** True when the API says there is no (valid) session: 401, or 403 csrf_failed for a request without one. */
export function isAuthError(err) {
  return err?.status === 401 || err?.code === 'csrf_failed';
}
