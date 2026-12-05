// Client-side mirror of the API's listing limits (src/Listings/ListingService.php). The API stays authoritative.

export const LIMITS = { title: [5, 100], description: [20, 2000], amountMax: 100000 };

export const PRICE_TYPES = [
  ['free', 'Za darmo'],
  ['exchange', 'Wymiana'],
  ['fixed', 'Kwota'],
  ['negotiable', 'Do negocjacji'],
];

/** Parses "50", "50,5" or "50.5"; returns NaN for anything else. */
export function parseAmount(raw) {
  const s = String(raw ?? '').trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}

/** Raw amount text that counts for a price type (free/exchange ignore stale text). */
export function effectiveAmount(priceType, raw) {
  return priceType === 'fixed' || priceType === 'negotiable' ? String(raw ?? '') : '';
}

/** Amount to send to the API: number for fixed/negotiable with a value, otherwise null. */
export function payloadAmount(priceType, raw) {
  const s = effectiveAmount(priceType, raw).trim();
  return s === '' ? null : parseAmount(s);
}

/**
 * values: { type, category_id, title, description, price_type, price_amount, city_id, available_from, available_to }
 * Returns { field: message } – empty when valid.
 */
export function validateListing(v) {
  const errors = {};
  const title = (v.title ?? '').trim();
  const desc = (v.description ?? '').trim();
  if (!['offer', 'need'].includes(v.type)) errors.type = 'Wybierz, czy oferujesz, czy szukasz';
  if (!v.category_id) errors.category_id = 'Wybierz kategorię';
  if (title.length < LIMITS.title[0]) errors.title = `Tytuł musi mieć co najmniej ${LIMITS.title[0]} znaków`;
  else if (title.length > LIMITS.title[1]) errors.title = `Maksimum ${LIMITS.title[1]} znaków`;
  if (desc.length < LIMITS.description[0]) errors.description = `Opis musi mieć co najmniej ${LIMITS.description[0]} znaków`;
  else if (desc.length > LIMITS.description[1]) errors.description = `Maksimum ${LIMITS.description[1]} znaków`;
  if (!PRICE_TYPES.some(([k]) => k === v.price_type)) errors.price_type = 'Wybierz rodzaj ceny';
  const raw = String(v.price_amount ?? '').trim();
  if (v.price_type === 'fixed' || (v.price_type === 'negotiable' && raw !== '')) {
    const n = parseAmount(raw);
    if (raw === '') errors.price_amount = 'Podaj kwotę';
    else if (Number.isNaN(n) || n > LIMITS.amountMax) errors.price_amount = `Kwota od 0 do ${LIMITS.amountMax} zł`;
  }
  if (!v.city_id) errors.city_id = 'Wybierz miasto z listy';
  if (v.available_from && v.available_to && v.available_to < v.available_from) {
    errors.available_to = 'Data „do” nie może być wcześniejsza niż „od”';
  }
  return errors;
}
