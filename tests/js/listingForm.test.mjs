import test from 'node:test';
import assert from 'node:assert/strict';
import { validateListing, parseAmount, effectiveAmount, payloadAmount } from '../../public/assets/js/lib/listingForm.js';

const ok = { type: 'offer', category_id: 1, title: 'Korepetycje', description: 'x'.repeat(30), price_type: 'free', price_amount: '', city_id: 1, available_from: '', available_to: '' };

test('valid listing has no errors', () => assert.deepEqual(validateListing(ok), {}));
test('fixed price needs an amount', () => assert.ok(validateListing({ ...ok, price_type: 'fixed' }).price_amount));
test('fixed price rejects out-of-range and junk', () => {
  assert.ok(validateListing({ ...ok, price_type: 'fixed', price_amount: '1300001' }).price_amount);
  assert.equal(validateListing({ ...ok, price_type: 'fixed', price_amount: '12,5' }).price_amount, 'Kwota od 0 do 1 300 000 SC (liczba całkowita)');
  assert.ok(validateListing({ ...ok, price_type: 'fixed', price_amount: 'abc' }).price_amount);
  assert.deepEqual(validateListing({ ...ok, price_type: 'fixed', price_amount: '1300000' }), {});
});
test('free ignores a leftover amount', () => assert.deepEqual(validateListing({ ...ok, price_amount: 'abc' }), {}));
test('title and description limits', () => {
  const e = validateListing({ ...ok, title: 'abc', description: 'krótki' });
  assert.ok(e.title && e.description);
  assert.ok(validateListing({ ...ok, title: 'x'.repeat(101) }).title);
});
test('dates must be ordered', () => assert.ok(validateListing({ ...ok, available_from: '2026-12-10', available_to: '2026-12-01' }).available_to));
test('parseAmount', () => { assert.equal(parseAmount('125'), 125); assert.ok(Number.isNaN(parseAmount('-1'))); });

const neg = { ...ok, price_type: 'negotiable' };
test('negotiable: empty amount is valid', () => assert.deepEqual(validateListing(neg), {}));
test('negotiable: amount "80" is valid and kept', () => {
  assert.deepEqual(validateListing({ ...neg, price_amount: '80' }), {});
  assert.equal(effectiveAmount('negotiable', '80'), '80');
  assert.equal(payloadAmount('negotiable', '80'), 80);
  assert.equal(payloadAmount('negotiable', ''), null);
});
test('negotiable: junk amount errors on price_amount', () => assert.ok(validateListing({ ...neg, price_amount: 'abc' }).price_amount));
test('free/exchange: stale amount is ignored and not sent', () => {
  for (const t of ['free', 'exchange']) {
    assert.deepEqual(validateListing({ ...ok, price_type: t, price_amount: 'abc' }), {});
    assert.equal(effectiveAmount(t, 'abc'), '');
    assert.equal(payloadAmount(t, '50'), null);
  }
  assert.equal(payloadAmount('fixed', '520'), 520);
});
