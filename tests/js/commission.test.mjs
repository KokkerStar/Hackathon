import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMISSION_TIERS,
  COMMISSION_MAX_AMOUNT,
  normalizeAmount,
  commissionTierIndex,
  commissionRate,
  commissionFor,
  formatRate,
  paymentBreakdown,
} from '../../public/assets/js/lib/commission.js';

test('COMMISSION_TIERS: frozen, four tiers, contiguous', () => {
  assert.ok(Object.isFrozen(COMMISSION_TIERS));
  assert.equal(COMMISSION_TIERS.length, 4);
  COMMISSION_TIERS.forEach((t, i) => {
    assert.ok(Object.isFrozen(t));
    if (i > 0) assert.equal(t.min, COMMISSION_TIERS[i - 1].max + 1);
  });
  assert.equal(COMMISSION_TIERS[0].min, 1);
  assert.deepEqual(COMMISSION_TIERS.map((t) => t.max), [2000, 3000, 4000, Infinity]);
  assert.deepEqual(COMMISSION_TIERS.map((t) => t.rate), [0.02, 0.015, 0.01, 0.005]);
  assert.deepEqual(COMMISSION_TIERS.map((t) => t.label), [
    'do 2 000 SC',
    '2 001–3 000 SC',
    '3 001–4 000 SC',
    '4 001 SC i więcej',
  ]);
  assert.equal(COMMISSION_MAX_AMOUNT, 1300000);
});

test('normalizeAmount: valid numbers and strings', () => {
  assert.equal(normalizeAmount(1), 1);
  assert.equal(normalizeAmount(2500), 2500);
  assert.equal(normalizeAmount('2500'), 2500);
  assert.equal(normalizeAmount(' 2 500 '), 2500);
  assert.equal(normalizeAmount('2 500'), 2500);
  assert.equal(normalizeAmount(1300000), 1300000);
});

test('normalizeAmount: invalid inputs give null', () => {
  for (const v of [0, '', '   ', null, undefined, -5, 12.5, '12,5', '12.5', 'abc', NaN, Infinity, 1300001]) {
    assert.equal(normalizeAmount(v), null, String(v));
  }
});

test('commissionTierIndex: boundaries', () => {
  const cases = [[1, 0], [2000, 0], [2001, 1], [3000, 1], [3001, 2], [4000, 2], [4001, 3], [5000, 3], [5001, 3], [6000, 3], [10000, 3], [1300000, 3]];
  for (const [a, i] of cases) assert.equal(commissionTierIndex(a), i, String(a));
  assert.equal(commissionTierIndex(null), -1);
  assert.equal(commissionTierIndex(0), -1);
  assert.equal(commissionTierIndex(NaN), -1);
});

test('last tier is open-ended: no upper limit up to COMMISSION_MAX_AMOUNT', () => {
  const last = COMMISSION_TIERS[COMMISSION_TIERS.length - 1];
  assert.equal(last.min, 4001);
  assert.equal(last.max, Infinity);
  for (const a of [4001, 5000, 5001, 10000, 999999, COMMISSION_MAX_AMOUNT]) {
    assert.equal(commissionTierIndex(a), COMMISSION_TIERS.length - 1, String(a));
    assert.equal(commissionRate(a), 0.005, String(a));
  }
  // every other tier is closed
  COMMISSION_TIERS.slice(0, -1).forEach((t) => assert.ok(Number.isFinite(t.max)));
});

test('commissionRate: per tier and 0 without tier', () => {
  assert.equal(commissionRate(1), 0.02);
  assert.equal(commissionRate(2001), 0.015);
  assert.equal(commissionRate(3001), 0.01);
  assert.equal(commissionRate(5001), 0.005);
  assert.equal(commissionRate(null), 0);
  assert.equal(commissionRate(0), 0);
});

test('commissionFor: whole amount x tier rate, rounded half up', () => {
  assert.equal(commissionFor(2500), 38);
  assert.equal(commissionFor(2001), 30);
  assert.equal(commissionFor(4001), 20);
  assert.equal(commissionFor(3001), 30);
  assert.equal(commissionFor(1), 0);
  assert.equal(commissionFor(25), 1);
  assert.equal(commissionFor(2000), 40);
  assert.equal(commissionFor(3000), 45);
  assert.equal(commissionFor(4000), 40);
  assert.equal(commissionFor(5000), 25);
  assert.equal(commissionFor(5001), 25);
  assert.equal(commissionFor(6000), 30);
  assert.equal(commissionFor(10000), 50);
  assert.equal(commissionFor(1300000), 6500);
  assert.equal(commissionFor(null), 0);
  assert.equal(commissionFor(0), 0);
});

test('formatRate: pl-PL percent', () => {
  assert.equal(formatRate(0.02), '2%');
  assert.equal(formatRate(0.015), '1,5%');
  assert.equal(formatRate(0.01), '1%');
  assert.equal(formatRate(0.005), '0,5%');
});

test('paymentBreakdown: sufficient balance', () => {
  assert.deepEqual(paymentBreakdown('2 500', 3000), {
    amount: 2500, tierIndex: 1, rate: 0.015, fee: 38, total: 2538, balance: 3000, balanceAfter: 462, sufficient: true, shortfall: 0,
  });
  assert.equal(paymentBreakdown(2500, 2538).sufficient, true);
  assert.equal(paymentBreakdown(2500, 2538).balanceAfter, 0);
});

test('paymentBreakdown: insufficient balance', () => {
  const b = paymentBreakdown(2500, 2500);
  assert.equal(b.sufficient, false);
  assert.equal(b.shortfall, 38);
  assert.equal(b.balanceAfter, -38);
});

test('paymentBreakdown: unknown balance', () => {
  for (const bal of [null, undefined, NaN]) {
    const b = paymentBreakdown(100, bal);
    assert.equal(b.balance, null);
    assert.equal(b.balanceAfter, null);
    assert.equal(b.sufficient, true);
    assert.equal(b.shortfall, 0);
    assert.equal(b.total, 102);
  }
});

test('paymentBreakdown: invalid amount', () => {
  assert.deepEqual(paymentBreakdown('abc', 500), {
    amount: null, tierIndex: -1, rate: 0, fee: 0, total: 0, balance: 500, balanceAfter: 500, sufficient: true, shortfall: 0,
  });
});
