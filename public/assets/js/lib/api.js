// JSON API client. Errors are thrown as ApiError { status, code, message, fields }.

export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

function buildUrl(path, params) {
  const url = new URL(path.replace(/^\//, ''), document.baseURI);
  for (const [k, v] of Object.entries(params || {})) {
    if (v === null || v === undefined || v === '') continue;
    url.searchParams.set(k, String(v));
  }
  return url;
}

async function request(method, url, { body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    const csrf = sessionStorage.getItem('csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(0, 'network_error', 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error || {};
    throw new ApiError(res.status, e.code || 'http_error', e.message || 'Coś poszło nie tak. Spróbuj ponownie.', e.fields);
  }
  return data;
}

/** GET api path (relative, e.g. "api/listings") with optional query params. */
export function apiGet(path, params, { signal } = {}) {
  return request('GET', buildUrl(path, params), { signal });
}

/** POST/PUT/PATCH/DELETE with a JSON body; sends X-CSRF-Token from sessionStorage['csrf']. */
export function apiSend(method, path, body) {
  return request(method, buildUrl(path), { body });
}
