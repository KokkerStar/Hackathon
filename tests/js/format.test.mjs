import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPrice,
  formatDistance,
  formatRelative,
  formatDateRange,
  pluralPl,
  formatSc,
} from '../../public/assets/js/lib/format.js';

test('formats prices', () => {
  assert.equal(formatPrice({ price_type: 'fixed', price_amount: 520 }), '520 SC');
  assert.equal(formatPrice({ price_type: 'free', price_amount: null }), 'Za darmo');
  assert.equal(formatPrice({ price_type: 'free', price_amount: 50 }), 'Za darmo');
  assert.equal(formatPrice({ price_type: 'fixed', price_amount: 0 }), '0 SC');
  assert.equal(formatPrice({ price_type: 'fixed', price_amount: 1300 }), '1\u00a0300 SC');
});

test('formatPrice: legacy or unknown types never crash – amount if present, otherwise "—"', () => {
  assert.equal(formatPrice({ price_type: 'negotiable', price_amount: 520 }), '520 SC');
  assert.equal(formatPrice({ price_type: 'negotiable', price_amount: null }), '—');
  assert.equal(formatPrice({ price_type: 'exchange', price_amount: null }), '—');
  assert.equal(formatPrice({ price_type: 'fixed', price_amount: null }), '—');
  assert.equal(formatPrice({ price_type: undefined, price_amount: '' }), '—');
  assert.equal(formatPrice({}), '—');
  assert.equal(formatPrice(), '—');
  for (const t of ['exchange', 'negotiable']) {
    assert.ok(!/wymian|negocj/i.test(formatPrice({ price_type: t, price_amount: null })), t);
  }
});

test('formats distances', () => {
  assert.equal(formatDistance(12.43), '12,4 km');
  assert.equal(formatDistance(0.8), '800 m');
  assert.equal(formatDistance(252.4), '252 km');
});

test('formats distances at unit boundaries and ignores missing values', () => {
  assert.equal(formatDistance(0.996), '1,0 km'); // not "1000 m"
  assert.equal(formatDistance(0.994), '990 m');
  assert.equal(formatDistance(99.96), '100 km'); // not "100,0 km"
  assert.equal(formatDistance(null), '');
  assert.equal(formatDistance(undefined), '');
  assert.equal(formatDistance(''), '');
});

test('formats relative time', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  assert.equal(formatRelative('2026-12-05 10:00:00', now), '2 godz. temu');
  assert.equal(formatRelative('2026-12-05 11:59:40', now), 'przed chwilą');
  assert.equal(formatRelative('2026-12-05 11:35:00', now), '25 min temu');
  assert.equal(formatRelative('2026-12-04 09:00:00', now), 'wczoraj');
  assert.equal(formatRelative('2026-12-01 09:00:00', now), '4 dni temu');
  assert.equal(formatRelative('2026-11-12 09:00:00', now), '12 lis');
});

test('formats availability ranges', () => {
  assert.equal(formatDateRange('2026-12-12', '2026-12-14'), '12–14 gru');
  assert.equal(formatDateRange('2026-12-12', null), 'od 12 gru');
  assert.equal(formatDateRange(null, '2026-12-14'), 'do 14 gru');
  assert.equal(formatDateRange(null, null), '');
  assert.equal(formatDateRange('2026-11-28', '2026-12-03'), '28 lis – 3 gru');
  assert.equal(formatDateRange('2026-12-12', '2026-12-12'), '12 gru');
  assert.equal(formatDateRange('2026-12-11', '2027-01-13'), '11 gru – 13 sty 2027');
});

test('picks Polish plural forms', () => {
  const f = (n) => pluralPl(n, 'ogłoszenie', 'ogłoszenia', 'ogłoszeń');
  assert.equal(f(1), 'ogłoszenie');
  assert.equal(f(3), 'ogłoszenia');
  assert.equal(f(5), 'ogłoszeń');
  assert.equal(f(12), 'ogłoszeń');
  assert.equal(f(22), 'ogłoszenia');
});

test('formatSc groups with a non-breaking space', () => {
  assert.equal(formatSc(1300), '1\u00a0300 SC');
  assert.equal(formatSc(5), '5 SC');
  assert.equal(formatSc(1300000), '1\u00a0300\u00a0000 SC');
  assert.equal(formatSc(999), '999 SC');
});

test('formatScRange: grouped Swapcoin ranges for the price filter chip', async () => {
  const { formatScRange } = await import('../../public/assets/js/lib/format.js');
  const nb = ' ';
  assert.equal(formatScRange(1000, 5000), `1${nb}000–5${nb}000 SC`);
  assert.equal(formatScRange(1000, null), `od 1${nb}000 SC`);
  assert.equal(formatScRange(null, 13000), `do 13${nb}000 SC`);
  assert.equal(formatScRange(0, 520), `0–520 SC`);
  assert.equal(formatScRange(null, null), '');
});
