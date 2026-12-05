// Pure board-filter state <-> URL <-> API params. No DOM access (tested with node --test).

export const SORTS = ['popular', 'newest', 'distance', 'price_asc', 'price_desc'];
// Only these two price types exist; legacy values (exchange, negotiable) in old links are dropped silently.
export const PRICE_TYPES = ['free', 'fixed'];
export const TYPES = ['offer', 'need'];
export const RADII = [5, 10, 20, 50, 100];

export const DEFAULT_FILTERS = Object.freeze({
  q: '',
  type: '',
  categories: [],
  cityId: null,
  lat: null,
  lng: null,
  radiusKm: null,
  priceTypes: [],
  priceMin: null,
  priceMax: null,
  availableFrom: '',
  availableTo: '',
  sort: 'popular',
});

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRealDate(value) {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function toNumber(raw, min, max) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export const SC_MAX = 1300000;

/** Parse a Swapcoin amount: integers 0..SC_MAX only. '' -> null (no value), invalid -> undefined. */
export function parseScInt(raw) {
  const v = String(raw ?? '').trim();
  if (v === '') return null;
  if (!/^\d{1,7}$/.test(v)) return undefined;
  const n = Number(v);
  return n <= SC_MAX ? n : undefined;
}

function toInt(raw, min, max) {
  const n = toNumber(raw, min, max);
  return n !== null && Number.isInteger(n) ? n : null;
}

function list(raw) {
  return raw ? String(raw).split(',').map((s) => s.trim()).filter(Boolean) : [];
}

/** Parse location.search (with or without "?") into a full Filters object; invalid values fall back to defaults. */
export function filtersFromSearch(search) {
  const p = new URLSearchParams(search || '');
  const get = (k) => p.get(k) ?? '';
  const f = { ...DEFAULT_FILTERS, categories: [], priceTypes: [] };

  f.q = get('q').trim().slice(0, 100);
  f.type = TYPES.includes(get('type')) ? get('type') : '';
  f.categories = [...new Set(list(get('category')).map((c) => toInt(c, 1, 65535)).filter((c) => c !== null))];
  f.cityId = toInt(get('city_id'), 1, 65535);
  const lat = toNumber(get('lat'), -90, 90);
  const lng = toNumber(get('lng'), -180, 180);
  if (lat !== null && lng !== null) {
    f.lat = lat;
    f.lng = lng;
  }
  f.radiusKm = toInt(get('radius_km'), 1, 200);
  f.priceTypes = [...new Set(list(get('price_type')).filter((t) => PRICE_TYPES.includes(t)))];
  f.priceMin = parseScInt(get('price_min')) ?? null;
  f.priceMax = parseScInt(get('price_max')) ?? null;
  f.availableFrom = isRealDate(get('available_from')) ? get('available_from') : '';
  f.availableTo = isRealDate(get('available_to')) ? get('available_to') : '';
  f.sort = SORTS.includes(get('sort')) ? get('sort') : 'popular';
  return f;
}

/** Ordered [key, value] pairs of everything that differs from the defaults. Lists are comma-joined. */
function pairs(f) {
  const out = [];
  const add = (key, value) => {
    if (value === null || value === undefined || value === '') return;
    out.push([key, value]);
  };
  add('q', (f.q || '').trim());
  add('type', f.type);
  if (f.categories?.length) add('category', f.categories.join(','));
  add('city_id', f.cityId);
  if (f.lat !== null && f.lat !== undefined && f.lng !== null && f.lng !== undefined) {
    add('lat', f.lat);
    add('lng', f.lng);
  }
  if (hasOrigin(f)) add('radius_km', f.radiusKm); // a radius without a city/point means nothing
  const priceTypes = (f.priceTypes ?? []).filter((t) => PRICE_TYPES.includes(t)); // never send a value the API rejects
  if (priceTypes.length) add('price_type', priceTypes.join(','));
  add('price_min', f.priceMin);
  add('price_max', f.priceMax);
  add('available_from', f.availableFrom);
  add('available_to', f.availableTo);
  if (f.sort && f.sort !== DEFAULT_FILTERS.sort) add('sort', f.sort);
  return out;
}

const LIST_KEYS = new Set(['category', 'price_type']);

/** Filters -> "?a=b&..." in a fixed order, defaults omitted, list commas kept literal; "" for defaults. */
export function filtersToSearch(f) {
  const parts = pairs(f).map(([k, v]) => {
    const value = LIST_KEYS.has(k)
      ? String(v).split(',').map(encodeURIComponent).join(',')
      : encodeURIComponent(String(v));
    return `${k}=${value}`;
  });
  return parts.length ? `?${parts.join('&')}` : '';
}

export function hasOrigin(f) {
  return f.cityId !== null || (f.lat !== null && f.lng !== null);
}

/** Number of active filter groups (search text and sort are not counted). */
export function activeFilterCount(f) {
  let n = 0;
  if (f.type) n++;
  if (f.categories?.length) n++;
  if (hasOrigin(f)) n++;
  if (f.priceTypes?.some((t) => PRICE_TYPES.includes(t))) n++;
  if (f.priceMin !== null || f.priceMax !== null) n++;
  if (f.availableFrom || f.availableTo) n++;
  return n;
}

/** Query params object for GET /api/listings (without page/per_page). A radius without a point is dropped. */
export function toApiParams(f) {
  return Object.fromEntries(pairs(f));
}
