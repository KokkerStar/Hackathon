// Pure Polish formatters. No DOM access (tested with node --test).

const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

export function pluralPl(n, one, few, many) {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  const d = abs % 10;
  const dd = abs % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}

/** Whole Swapcoins with pl-PL grouping (always, even for 4 digits) and non-breaking spaces: "1 300 SC". */
export function formatSc(amount) {
  const n = Math.round(Number(amount));
  const text = n.toLocaleString('pl-PL', { maximumFractionDigits: 0, useGrouping: 'always' });
  return `${text.replace(/[\s\u00a0\u202f]/g, '\u00a0')} SC`;
}

/** Price filter range in whole Swapcoins: "1 000–5 000 SC", "od 1 000 SC", "do 5 000 SC" ("" when open on both ends). */
export function formatScRange(min, max) {
  const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  if (has(min) && has(max)) return `${formatSc(min).replace(/\s*SC$/, '')}–${formatSc(max)}`;
  if (has(min)) return `od ${formatSc(min)}`;
  if (has(max)) return `do ${formatSc(max)}`;
  return '';
}

export function formatPrice({ price_type: type, price_amount: amount }) {
  const hasAmount = amount !== null && amount !== undefined && amount !== '' && Number.isFinite(Number(amount));
  switch (type) {
    case 'free':
      return 'Za darmo';
    case 'exchange':
      return 'Wymiana';
    case 'fixed':
      return hasAmount ? formatSc(amount) : 'Do negocjacji';
    default:
      return hasAmount ? `ok. ${formatSc(amount)} · do negocjacji` : 'Do negocjacji';
  }
}

export function formatDistance(km) {
  if (km === null || km === undefined || km === '') return '';
  const n = Number(km);
  if (!Number.isFinite(n)) return '';
  if (n < 0.1) return 'w pobliżu';
  // Round first, then pick the unit, so 0.996 km is "1,0 km" (not "1000 m") and 99.96 km is "100 km".
  const metres = Math.round(n * 100) * 10;
  if (metres < 1000) return `${metres} m`;
  const tenths = Math.round(n * 10) / 10;
  if (tenths >= 100) return `${Math.round(n)} km`;
  return `${tenths.toFixed(1).replace('.', ',')} km`;
}

/** Parses API datetimes ("YYYY-MM-DD HH:MM:SS", UTC) and ISO strings. */
export function parseApiDate(iso) {
  if (!iso) return null;
  const s = String(iso);
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s.replace(' ', 'T')}Z` : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dayMonth(d, withYear) {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

export function formatRelative(iso, now = new Date()) {
  const d = parseApiDate(iso);
  if (!d) return '';
  const sec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (sec < 60) return 'przed chwilą';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min temu`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} godz. temu`;
  const days = Math.floor(hours / 24);
  if (days < 2) return 'wczoraj';
  if (days < 7) return `${days} ${pluralPl(days, 'dzień', 'dni', 'dni')} temu`;
  return dayMonth(d, d.getFullYear() !== now.getFullYear());
}

function parseDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
}

const label = (p, withYear) => `${p.d} ${MONTHS[p.m]}${withYear ? ` ${p.y}` : ''}`;

export function formatDateRange(from, to) {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a && b) {
    if (a.y !== b.y) return `${label(a)} – ${label(b, true)}`;
    if (a.m === b.m) return a.d === b.d ? label(a) : `${a.d}–${b.d} ${MONTHS[a.m]}`;
    return `${label(a)} – ${label(b)}`;
  }
  if (a) return `od ${label(a)}`;
  if (b) return `do ${label(b)}`;
  return '';
}
