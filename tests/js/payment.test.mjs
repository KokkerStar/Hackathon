import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentSummary, isPriced, referralFromSearch, completionSummary } from '../../public/assets/js/lib/wallet.js';

const NO_MOVE = 'Swapcoiny nie zmieniają właściciela – potwierdzasz tylko wykonanie.';
const NO_SC = 'To ogłoszenie nie przenosi Swapcoinów – rozliczacie się bez SC.';

test('paymentSummary: priced offer – the taker pays after completion', () => {
  assert.equal(paymentSummary({ type: 'offer', price_type: 'fixed', price_amount: 520 }, 'taker'), 'Zapłacisz 520 SC po potwierdzeniu realizacji.');
  assert.equal(paymentSummary({ type: 'offer', price_type: 'fixed', price_amount: 1300 }, 'taker'), 'Zapłacisz 1 300 SC po potwierdzeniu realizacji.');
});

test('paymentSummary: priced need – the taker receives the amount', () => {
  assert.equal(paymentSummary({ type: 'need', price_type: 'fixed', price_amount: 520 }, 'taker'), 'Otrzymasz 520 SC po potwierdzeniu realizacji.');
});

test('paymentSummary: unpriced offer (free, or legacy data without a fixed price)', () => {
  for (const l of [
    { type: 'offer', price_type: 'free', price_amount: null },
    { type: 'offer', price_type: 'fixed', price_amount: null },
    { type: 'offer', price_type: 'negotiable', price_amount: 520 },
  ]) {
    assert.equal(paymentSummary(l, 'taker'), NO_SC, l.price_type);
  }
});

test('paymentSummary: unpriced need – no SC moves', () => {
  assert.equal(paymentSummary({ type: 'need', price_type: 'free', price_amount: null }, 'taker'), NO_SC);
  assert.equal(paymentSummary({ type: 'need', price_type: 'exchange' }, 'taker'), NO_SC);
});

test('isPriced: only fixed with an amount', () => {
  assert.equal(isPriced({ price_type: 'fixed', price_amount: 13 }), true);
  assert.equal(isPriced({ price_type: 'fixed', price_amount: 0 }), true);
  assert.equal(isPriced({ price_type: 'fixed', price_amount: null }), false);
  assert.equal(isPriced({ price_type: 'free', price_amount: null }), false);
  assert.equal(isPriced({ price_type: 'free', price_amount: 20 }), false);
  // legacy types never count as paid, even with an amount
  assert.equal(isPriced({ price_type: 'negotiable', price_amount: 520 }), false);
  assert.equal(isPriced({ price_type: 'exchange', price_amount: 20 }), false);
  assert.equal(isPriced(), false);
});

test('referralFromSearch: upper-cased trimmed ?ref= or empty', () => {
  assert.equal(referralFromSearch('?ref=ab12'), 'AB12');
  assert.equal(referralFromSearch(''), '');
  assert.equal(referralFromSearch('?ref=%20x%20'), 'X');
  assert.equal(referralFromSearch('?next=me.html&ref=anna7k2q'), 'ANNA7K2Q');
  assert.equal(referralFromSearch('?next=me.html'), '');
  assert.equal(referralFromSearch(undefined), '');
});

test('completionSummary: confirm-dialog body for the payer', () => {
  assert.equal(
    completionSummary({ type: 'offer', price_type: 'fixed', price_amount: 520 }, 'Anna'),
    'Anna otrzyma 520 SC z Twojego portfela.',
  );
  assert.equal(
    completionSummary({ type: 'need', price_type: 'fixed', price_amount: 1300 }, ''),
    'Wykonawca otrzyma 1\u00a0300 SC z Twojego portfela.',
  );
  assert.equal(completionSummary({ type: 'offer', price_type: 'free', price_amount: null }, 'Anna'), NO_MOVE);
  assert.equal(completionSummary({ type: 'need', price_type: 'negotiable', price_amount: 1300 }), NO_MOVE);
});

test('needFundsWarning: priced need above the author balance warns, otherwise empty', async () => {
  const { needFundsWarning } = await import('../../public/assets/js/lib/wallet.js');
  const nb = ' ';
  assert.equal(
    needFundsWarning({ type: 'need', price_type: 'fixed', price_amount: 1300 }, 190),
    `Masz 190 SC. Żeby zapłacić za pomoc, potrzebujesz 1${nb}300 SC w chwili, gdy ktoś podejmie zlecenie.`,
  );
  assert.ok(needFundsWarning({ type: 'need', price_type: 'fixed', price_amount: 200 }, 190));
  assert.equal(needFundsWarning({ type: 'need', price_type: 'fixed', price_amount: 190 }, 190), '');
  assert.equal(needFundsWarning({ type: 'offer', price_type: 'fixed', price_amount: 5000 }, 190), '');
  assert.equal(needFundsWarning({ type: 'need', price_type: 'free', price_amount: 5000 }, 190), '');
  assert.equal(needFundsWarning({ type: 'need', price_type: 'negotiable', price_amount: 200 }, 190), '');
  assert.equal(needFundsWarning({ type: 'need', price_type: 'fixed', price_amount: 5000 }, null), '');
});

test('fundsErrorEarnLink: the "how to earn" link only for the taker of an offer (own shortage)', async () => {
  const { fundsErrorEarnLink } = await import('../../public/assets/js/lib/wallet.js');
  assert.equal(fundsErrorEarnLink('offer'), true);
  assert.equal(fundsErrorEarnLink('need'), false);
});

test('awaitingConfirmation: provider side of a taken, not completed order', async () => {
  const { awaitingConfirmation } = await import('../../public/assets/js/lib/wallet.js');
  assert.equal(awaitingConfirmation({ can_complete: false, completed_at: null }, 'taken'), true);
  assert.equal(awaitingConfirmation({ can_complete: false, completed_at: null }, 'takeovers'), true);
  assert.equal(awaitingConfirmation({ can_complete: true, completed_at: null }, 'takeovers'), false);
  assert.equal(awaitingConfirmation({ can_complete: false, completed_at: '2026-12-01 10:00:00' }, 'taken'), false);
  assert.equal(awaitingConfirmation({ can_complete: false, completed_at: null }, 'active'), false);
  assert.equal(awaitingConfirmation({ can_complete: false, completed_at: null }, 'closed'), false);
});
