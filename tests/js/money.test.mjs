import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SC_PER_PLN,
  scToPlnGrosze,
  scToPln,
  formatPln,
  formatScAsPln,
  parsePlnToSc,
  tierPlnLabel,
  paymentBreakdownPln,
  isNonMonetary,
} from '../../public/assets/js/lib/money.js';
import { COMMISSION_TIERS, paymentBreakdown } from '../../public/assets/js/lib/commission.js';

const N = ' ';

test('SC_PER_PLN is 13', () => assert.equal(SC_PER_PLN, 13));

test('scToPlnGrosze: tier boundaries and halves', () => {
  const cases = [[2000, 15385], [2001, 15392], [3000, 23077], [3001, 23085], [4000, 30769], [4001, 30777], [5000, 38462], [13, 100], [1, 8], [0, 0], [6.5, 50], [26, 200]];
  for (const [sc, g] of cases) assert.equal(scToPlnGrosze(sc), g, String(sc));
  assert.equal(scToPlnGrosze(-2000), -15385);
  assert.equal(scToPlnGrosze(null), null);
  assert.equal(scToPlnGrosze(NaN), null);
  assert.equal(scToPlnGrosze(Infinity), null);
  assert.equal(scToPlnGrosze('abc'), null);
});

test('scToPln', () => {
  assert.equal(scToPln(2000), 153.85);
  assert.equal(scToPln(13), 1);
  assert.equal(scToPln(undefined), null);
});

test('formatPln', () => {
  assert.equal(formatPln(153.85), `153,85${N}PLN`);
  assert.equal(formatPln(20), `20,00${N}PLN`);
  assert.equal(formatPln(1234.5), `1${N}234,50${N}PLN`);
  assert.equal(formatPln(123450, { fromGrosze: true }), `1${N}234,50${N}PLN`);
  assert.equal(formatPln(100000000, { fromGrosze: true }), `1${N}000${N}000,00${N}PLN`);
  assert.equal(formatPln(0), `0,00${N}PLN`);
  assert.equal(formatPln(-1234.5), `−1${N}234,50${N}PLN`);
  assert.equal(formatPln(-5, { fromGrosze: true }), `−0,05${N}PLN`);
  assert.equal(formatPln(null), '—');
  assert.equal(formatPln('x'), '—');
  assert.equal(formatPln(NaN), '—');
});

test('formatScAsPln', () => {
  assert.equal(formatScAsPln(2000), `153,85${N}PLN`);
  assert.equal(formatScAsPln(null), '—');
});

test('parsePlnToSc: valid', () => {
  assert.equal(parsePlnToSc('153,85'), 2000);
  assert.equal(parsePlnToSc('153.85'), 2000);
  assert.equal(parsePlnToSc('1 234,5'), 16049);
  assert.equal(parsePlnToSc(`1${N}234,5`), 16049);
  assert.equal(parsePlnToSc('  20 '), 260);
});

test('parsePlnToSc: rounding and limits', () => {
  assert.equal(parsePlnToSc('0,08'), 1);
  assert.equal(parsePlnToSc('0,04'), 1); // 0.52 SC -> 1
  assert.equal(parsePlnToSc('0,02'), null); // 0.26 SC -> 0 -> invalid
  assert.equal(parsePlnToSc('0,03'), null); // 0.39 SC -> 0 -> invalid
  assert.equal(parsePlnToSc('100000'), 1300000);
  assert.equal(parsePlnToSc('100000,04'), null);
});

test('parsePlnToSc: invalid', () => {
  for (const t of ['abc', '', '0', '-5', '1,234', '0,00', '1,2,3', null, undefined, 5]) {
    assert.equal(parsePlnToSc(t), null, String(t));
  }
});

test('tierPlnLabel', () => {
  assert.equal(tierPlnLabel(COMMISSION_TIERS[0]), `do 153,85${N}PLN`);
  assert.equal(tierPlnLabel(COMMISSION_TIERS[1]), `153,92–230,77${N}PLN`);
  assert.equal(tierPlnLabel(COMMISSION_TIERS[2]), `230,85–307,69${N}PLN`);
  // open-ended last tier: no upper limit
  assert.equal(tierPlnLabel(COMMISSION_TIERS[3]), `od 307,77${N}PLN`);
  assert.equal(tierPlnLabel({ min: 4001, max: Infinity }), `od 307,77${N}PLN`);
  for (const t of COMMISSION_TIERS) assert.doesNotMatch(tierPlnLabel(t), /Infinity|NaN|—/);
});

test('paymentBreakdownPln: converts SC total, not sum of parts', () => {
  const b = paymentBreakdownPln(paymentBreakdown(2000, 5000));
  assert.equal(b.amount, 2000);
  assert.equal(b.amountPln, 15385);
  assert.equal(b.feePln, scToPlnGrosze(40));
  assert.equal(b.totalPln, scToPlnGrosze(2040));
  assert.equal(b.balancePln, scToPlnGrosze(5000));
  assert.equal(b.balanceAfterPln, scToPlnGrosze(2960));
  assert.equal(b.shortfallPln, 0);
});

test('paymentBreakdownPln: unknown balance', () => {
  const b = paymentBreakdownPln(paymentBreakdown(2000, null));
  assert.equal(b.balancePln, null);
  assert.equal(b.balanceAfterPln, null);
  assert.equal(b.totalPln, scToPlnGrosze(2040));
  const inv = paymentBreakdownPln(paymentBreakdown('x', null));
  assert.equal(inv.amountPln, null);
});

test('isNonMonetary', () => {
  assert.equal(isNonMonetary({ price_type: 'free' }), true);
  assert.equal(isNonMonetary({ price_type: 'fixed' }), false);
  // legacy types are not "free": the payment page falls back to its "no price" notice instead
  assert.equal(isNonMonetary({ price_type: 'exchange' }), false);
  assert.equal(isNonMonetary({ price_type: 'negotiable' }), false);
  assert.equal(isNonMonetary(null), false);
});
