import test from 'node:test';
import assert from 'node:assert/strict';
import { validateListing, parseAmount, effectiveAmount, payloadAmount, PRICE_TYPES } from '../../public/assets/js/lib/listingForm.js';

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

test('form offers exactly two price types: Za darmo and Stała cena', () => {
  assert.deepEqual(PRICE_TYPES.map(([k, label]) => [k, label]), [['free', 'Za darmo'], ['fixed', 'Stała cena']]);
});
test('fixed: amount "80" is valid and sent as a number', () => {
  assert.deepEqual(validateListing({ ...ok, price_type: 'fixed', price_amount: '80' }), {});
  assert.deepEqual(validateListing({ ...ok, price_type: 'fixed', price_amount: '0' }), {});
  assert.equal(effectiveAmount('fixed', '80'), '80');
  assert.equal(payloadAmount('fixed', '80'), 80);
  assert.equal(payloadAmount('fixed', ''), null);
});
test('legacy price types (negotiable, exchange) are rejected by the form', () => {
  for (const t of ['negotiable', 'exchange', '']) {
    assert.equal(validateListing({ ...ok, price_type: t, price_amount: '80' }).price_type, 'Wybierz rodzaj ceny', t);
    assert.equal(effectiveAmount(t, '80'), '', t);
    assert.equal(payloadAmount(t, '80'), null, t);
  }
});
test('free: stale amount is ignored and not sent', () => {
  assert.deepEqual(validateListing({ ...ok, price_type: 'free', price_amount: 'abc' }), {});
  assert.equal(effectiveAmount('free', 'abc'), '');
  assert.equal(payloadAmount('free', '50'), null);
  assert.equal(payloadAmount('fixed', '520'), 520);
});
