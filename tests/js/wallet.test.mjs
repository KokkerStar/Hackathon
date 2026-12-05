import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatScSigned,
  questPercent,
  referralLink,
  balanceLabel,
  formatWeekRange,
} from '../../public/assets/js/lib/wallet.js';

test('formatScSigned: plus sign, U+2212 minus, pl-PL grouping', () => {
  assert.equal(formatScSigned(100), '+100 SC');
  assert.equal(formatScSigned(-520), '−520 SC');
  assert.equal(formatScSigned(1300), '+1 300 SC');
  assert.equal(formatScSigned(-13000), '−13 000 SC');
  assert.equal(formatScSigned(0), '0 SC');
  assert.equal(formatScSigned('15'), '+15 SC');
});

test('questPercent: integer 0–100, clamped, never 100 before done', () => {
  assert.equal(questPercent(0, 3), 0);
  assert.equal(questPercent(1, 3), 33);
  assert.equal(questPercent(2, 3), 66);
  assert.equal(questPercent(3, 3), 100);
  assert.equal(questPercent(5, 3), 100);
  assert.equal(questPercent(-1, 3), 0);
  assert.equal(questPercent(1, 1), 100);
  assert.equal(questPercent(0, 0), 100);
  assert.equal(questPercent(Number.NaN, 3), 0);
  assert.ok(Number.isInteger(questPercent(1, 7)));
});

test('referralLink: origin + register.html?ref=CODE', () => {
  assert.equal(referralLink('http://127.0.0.1:8090', 'ANNA7K2Q'), 'http://127.0.0.1:8090/register.html?ref=ANNA7K2Q');
  assert.equal(referralLink('https://swapit.pl/', 'AB CD'), 'https://swapit.pl/register.html?ref=AB%20CD');
});

test('balanceLabel: Polish plural of Swapcoin', () => {
  assert.equal(balanceLabel(125), 'Saldo: 125 Swapcoinów – przejdź do profilu');
  assert.equal(balanceLabel(1), 'Saldo: 1 Swapcoin – przejdź do profilu');
  assert.equal(balanceLabel(22), 'Saldo: 22 Swapcoiny – przejdź do profilu');
  assert.equal(balanceLabel(12), 'Saldo: 12 Swapcoinów – przejdź do profilu');
  assert.equal(balanceLabel(1300), 'Saldo: 1 300 Swapcoinów – przejdź do profilu');
});

test('formatWeekRange: "Tydzień 30 lis – 6 gru"', () => {
  assert.equal(formatWeekRange('2026-11-30', '2026-12-06'), 'Tydzień 30 lis – 6 gru');
  assert.equal(formatWeekRange('2026-12-07', '2026-12-13'), 'Tydzień 7–13 gru');
  assert.equal(formatWeekRange(null, null), '');
});
