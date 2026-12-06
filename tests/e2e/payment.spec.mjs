// Payment simulation with the Swap it commission on a 390×844 phone: guest redirect keeps the amount, entry from a priced
// listing, every commission tier (typed in SC and in PLN), SC | PLN unit switch, invalid input, insufficient funds,
// free listings without payment (the removed "exchange" type is refused by the API), legacy data without a price, simulation that charges nothing, details and wallet link.
// SC is the primary (bold) value with its PLN equivalent below (1 PLN = 13 SC); the amount field defaults to SC.
// The last tier (4 001 SC i więcej) has no upper limit. Expected PLN values below were computed
// with public/assets/js/lib/money.js (formatScAsPln / parsePlnToSc) and are written out as literals on purpose.
// Run: npx playwright test tests/e2e/payment.spec.mjs --trace off (own DB swapit_e2e, see playwright.config.mjs)
import { test, expect } from '@playwright/test';

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'haslo-e2e-123';
const user = (prefix, label) => ({ email: `${prefix}-${run}@e2e.test`, name: `${label} E2E ${run.slice(-4)}` });
const author = user('pa1', 'Autor');
const buyer = user('pa2', 'Kupujący');
const TITLE = `Wycena remontu ${run}`;
let listingId;
let freeId;

test.describe.configure({ mode: 'serial' });

// Formatted SC uses non-breaking spaces: compare with \s (which matches U+00A0 and U+202F).
// Negative values use the U+2212 minus.
const sc = (n) => new RegExp(`^${String(n).replace(/^-/, '\u2212').replace(/(\d)(?=(\d{3})+$)/g, '$1\\s')}\\s*SC$`);
// "1 234,56 PLN" (pass the text with plain spaces); a leading "-" stands for the U+2212 minus.
const pln = (text) => new RegExp(`^${text.replace(/^-/, '\u2212').replace(/ /g, '\\s')}\\s*PLN$`);
const amountInput = (page) => page.getByRole('textbox', { name: /^Kwota transakcji/ });
const unitRadio = (page, unit) => page.getByRole('radio', { name: unit, exact: true });
const activeRows = (page) => page.locator('#commission-table tbody tr[aria-current="true"]');

async function register(page, u) {
  await page.goto('register.html');
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Imię lub pseudonim').fill(u.name);
  await page.getByLabel(/^Hasło/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.getByRole('link', { name: /Moje/ })).toBeVisible();
}

async function login(page, u, next = 'index.html') {
  await page.goto(`login.html?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Hasło').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(new RegExp(`/${next.replace('.', '\\.')}$`));
}

async function logout(page) {
  await page.goto('me.html');
  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await expect(page).toHaveURL(/index\.html$/);
}

async function createListing(page, body) {
  return page.evaluate(async (data) => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({ type: 'offer', category_id: 1, description: 'Test e2e: ogłoszenie do ekranu płatności.', city_id: 1, ...data }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  }, body);
}

/** Main (bold) SC value and the PLN equivalent under it (ids: pay-x-sc and pay-x-pln); SC comes first in the DOM. */
async function expectMoney(page, id, scValue, plnText) {
  const main = page.locator(`#${id}-sc`);
  await expect(main).toHaveText(sc(scValue));
  await expect(page.locator(`#${id}-pln`)).toHaveText(pln(plnText));
  await expect(main).toHaveClass(/\bpay-val__main\b/);
  await expect(page.locator(`#${id}-pln`).locator('xpath=..')).toHaveClass(/\bpay-val__sub\b/);
  const scFirst = await main.evaluate((el, plnId) => Boolean(el.compareDocumentPosition(document.getElementById(plnId)) & Node.DOCUMENT_POSITION_FOLLOWING), `${id}-pln`);
  expect(scFirst, `${id}: SC before PLN`).toBe(true);
}

/** Rendered layout of a visible value: SC is bold, larger and sits above its PLN line. */
async function expectScOnTop(page, id) {
  const box = await page.locator(`#${id}-sc`).evaluate((el, plnId) => {
    const p = document.getElementById(plnId);
    const a = el.getBoundingClientRect();
    const b = p.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const cp = getComputedStyle(p);
    return { below: b.top >= a.bottom - 1, weight: Number(cs.fontWeight), bigger: parseFloat(cs.fontSize) > parseFloat(cp.fontSize) };
  }, `${id}-pln`);
  expect(box.below, `${id}: PLN below SC`).toBe(true);
  expect(box.weight, `${id}: SC bold`).toBeGreaterThanOrEqual(800);
  expect(box.bigger, `${id}: SC larger than PLN`).toBe(true);
}

async function openPayment(page, query) {
  await page.goto(`payment.html${query}`);
  await expect(page.locator('#pay-balance')).not.toHaveAttribute('aria-busy', 'true');
}

test('guest is sent to login and returns to the payment page with the amount kept', async ({ page }) => {
  await register(page, author);
  const id = await createListing(page, { title: TITLE, price_type: 'fixed', price_amount: 2500 });
  expect(id).toEqual(expect.any(Number));
  listingId = id;
  freeId = await createListing(page, { title: `Oddam za darmo ${run}`, price_type: 'free' });
  expect(freeId).toEqual(expect.any(Number));
  // The removed price types can no longer be created.
  expect(await createListing(page, { title: `Wymienię się ${run}`, price_type: 'exchange' })).toBe('status 422');
  expect(await createListing(page, { title: `Do dogadania ${run}`, price_type: 'negotiable', price_amount: 100 })).toBe('status 422');
  await logout(page);

  await page.goto('payment.html?amount=100');
  await expect(page).toHaveURL(/login\.html\?next=/);
  await page.getByLabel('Adres e-mail').fill(author.email);
  await page.getByLabel('Hasło').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/payment\.html\?amount=100$/);
  // ?amount is in SC and the field shows it in SC (default unit, SC listed first in the switch).
  await expect(unitRadio(page, 'SC')).toBeChecked();
  await expect(unitRadio(page, 'PLN')).not.toBeChecked();
  await expect(page.getByRole('radiogroup', { name: 'Jednostka kwoty' }).getByRole('radio').first()).toHaveAccessibleName('SC');
  await expect(page.locator('#pay-amount-unit')).toHaveText('SC');
  await expect(amountInput(page)).toHaveValue('100');
  await expect(page.locator('#pay-convert')).toHaveText(/^≈\s7,69\sPLN$/);
  await expectMoney(page, 'pay-fee', 2, '0,15');
  await expectMoney(page, 'pay-total', 102, '7,85');
  await page.goto('index.html');
  await logout(page);
});

test('priced listing → payment summary: prefilled 2 500 SC (192,31 PLN), fee 38 SC (2,92 PLN), insufficient funds', async ({ page }) => {
  await register(page, buyer);
  await page.goto('index.html');
  await page.getByRole('searchbox').fill(TITLE);
  await page.locator('article', { hasText: TITLE }).getByRole('link').first().click();
  await expect(page).toHaveURL(/listing\.html\?id=\d+/);
  const id = Number(new URL(page.url()).searchParams.get('id'));

  await page.getByRole('link', { name: 'Podsumowanie płatności i prowizji' }).click();
  await expect(page).toHaveURL(new RegExp(`payment\\.html\\?listing=${id}$`));
  await expect(amountInput(page)).toHaveValue('2500');
  await expect(page.locator('#pay-convert')).toHaveText(/^≈\s192,31\sPLN$/);
  await expectMoney(page, 'pay-amount', 2500, '192,31');
  await expectMoney(page, 'pay-fee', 38, '2,92');
  await expect(page.locator('#pay-rate')).toContainText('1,5%');
  await expectMoney(page, 'pay-total', 2538, '195,23');
  await expectMoney(page, 'pay-balance', 100, '7,69');
  await expectMoney(page, 'pay-balance-after', -2438, '-187,54');
  for (const id of ['pay-amount', 'pay-fee', 'pay-total', 'pay-balance', 'pay-balance-after']) await expectScOnTop(page, id);
  await expect(page.locator('#pay-rate-note')).toContainText('1 PLN = 13 SC');

  const active = activeRows(page);
  await expect(active).toHaveCount(1);
  // SC range is the main label, the PLN range sits under it.
  await expect(active.locator('.pay-table__label')).toHaveText(/^2\s001–3\s000\sSC$/);
  await expect(active.locator('th .pay-table__sub')).toHaveText(/^153,92–230,77\sPLN$/);
  await expect(active.locator('.pay-table__pill')).toHaveText('Twoja kwota');
  await expect(page.locator('#pay-calc')).toContainText(/2\s500\sSC × 1,5% = 37,5 →\s38\sSC ≈\s2,92\sPLN/);

  const funds = page.locator('#pay-funds');
  await expect(funds).toBeVisible();
  await expect(funds).toContainText(/Brakuje Ci 2\s438\sSC \(187,54\sPLN\) – na tę płatność potrzebujesz 2\s538\sSC \(195,23\sPLN\)/);
  await expect(funds.locator('strong').first()).toHaveText(/^Brakuje Ci 2\s438\sSC$/);
  await expect(page.locator('#pay-submit')).toBeDisabled();
  await expect(funds.getByRole('link', { name: 'Jak zdobyć Swapcoiny' })).toHaveAttribute('href', 'profile.html#wallet');
});

test('own priced offer: the author is not the payer, so no shortfall is shown', async ({ page }) => {
  await login(page, author, 'index.html');
  await openPayment(page, `?listing=${listingId}`);
  await expect(amountInput(page)).toHaveValue('2500');
  await expect(page.locator('#pay-context')).toContainText('To Twoja oferta');
  await expectMoney(page, 'pay-total', 2538, '195,23');
  await expectMoney(page, 'pay-balance', 100, '7,69');
  await expect(page.locator('#pay-balance-after-sc')).toHaveText('—');
  await expect(page.locator('#pay-balance-after-pln')).toBeHidden();
  await expect(page.locator('#pay-funds')).toBeHidden();
  await expect(page.locator('#pay-submit')).toBeEnabled();
});

test('every commission tier gives the right fee, total and active row (amount typed in SC)', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  await expect(unitRadio(page, 'SC')).toBeChecked(); // SC is the default unit
  // [SC amount, SC fee, row, fee PLN, total PLN]
  const cases = [
    [2000, 40, 0, '3,08', '156,92'], [2001, 30, 1, '2,31', '156,23'], [3000, 45, 1, '3,46', '234,23'], [3001, 30, 2, '2,31', '233,15'],
    [4000, 40, 2, '3,08', '310,77'], [4001, 20, 3, '1,54', '309,31'], [5000, 25, 3, '1,92', '386,54'], [6000, 30, 3, '2,31', '463,85'],
    [10000, 50, 3, '3,85', '773,08'], [1300000, 6500, 3, '500,00', '100 500,00'],
  ];
  for (const [amount, fee, row, feePln, totalPln] of cases) {
    await amountInput(page).fill(String(amount));
    await expectMoney(page, 'pay-fee', fee, feePln);
    await expectMoney(page, 'pay-total', amount + fee, totalPln);
    await expect(activeRows(page)).toHaveCount(1);
    await expect(page.locator('#commission-table tbody tr').nth(row)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#pay-calc')).not.toContainText('null'); // fees here need no rounding (no optional note)
    // The last tier is open-ended: any amount from 4 001 SC gets the plain "Twoja kwota" pill.
    await expect(activeRows(page).locator('.pay-table__pill')).toHaveText('Twoja kwota');
    if (row === 3) {
      await expect(activeRows(page).locator('.pay-table__label')).toHaveText(/^4\s001\sSC i więcej$/);
      await expect(activeRows(page)).not.toContainText('powyżej');
      await expect(page.locator('#pay-tier-live')).toContainText('0,5%');
      await expect(page.locator('#pay-tier-live')).toContainText(/4\s001\sSC i więcej \(od 307,77\sPLN\)/);
    }
  }
});

test('every tier boundary typed in PLN converts to whole SC with the right fee and one active row', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  await unitRadio(page, 'PLN').check();
  await expect(page.locator('#pay-amount-unit')).toHaveText('PLN');
  // [PLN typed, SC amount, row, SC fee, fee PLN, total PLN]
  const cases = [
    ['153,85', 2000, 0, 40, '3,08', '156,92'],
    ['153,92', 2001, 1, 30, '2,31', '156,23'],
    ['230,77', 3000, 1, 45, '3,46', '234,23'],
    ['230,85', 3001, 2, 30, '2,31', '233,15'],
    ['307,69', 4000, 2, 40, '3,08', '310,77'],
    ['307,77', 4001, 3, 20, '1,54', '309,31'],
    ['384,62', 5000, 3, 25, '1,92', '386,54'],
  ];
  for (const [typed, amount, row, fee, feePln, totalPln] of cases) {
    await amountInput(page).fill(typed);
    await expect(page.locator('#pay-convert')).toHaveText(new RegExp(`^=\\s${sc(amount).source.slice(1)}`));
    await expect(page.locator('#pay-convert strong')).toHaveText(sc(amount)); // SC is bold in the pill
    await expectMoney(page, 'pay-amount', amount, typed);
    await expectMoney(page, 'pay-fee', fee, feePln);
    await expectMoney(page, 'pay-total', amount + fee, totalPln);
    await expect(activeRows(page)).toHaveCount(1);
    await expect(page.locator('#commission-table tbody tr').nth(row)).toHaveAttribute('aria-current', 'true');
  }
  // A dot works as the decimal separator too.
  await amountInput(page).fill('153.92');
  await expect(page.locator('#pay-amount-sc')).toHaveText(sc(2001));
  await expect(page.locator('#commission-table tbody tr').nth(1)).toHaveAttribute('aria-current', 'true');
});

test('SC | PLN switch converts the amount and keeps the same calculation', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  await expect(page.getByRole('radiogroup', { name: 'Jednostka kwoty' })).toBeVisible();
  await expect(unitRadio(page, 'SC')).toBeChecked();
  await amountInput(page).fill('2500');
  await expect(page.locator('#pay-amount-unit')).toHaveText('SC');
  await expect(page.locator('#pay-convert')).toHaveText(/^≈\s192,31\sPLN$/);
  await expectMoney(page, 'pay-amount', 2500, '192,31');
  await expectMoney(page, 'pay-fee', 38, '2,92');
  await expect(page.locator('#commission-table tbody tr').nth(1)).toHaveAttribute('aria-current', 'true');

  await unitRadio(page, 'PLN').check();
  await expect(amountInput(page)).toHaveValue('192,31');
  await expect(page.locator('#pay-amount-unit')).toHaveText('PLN');
  await expect(page.locator('#pay-convert')).toHaveText(/^=\s2\s500\sSC$/);
  await expectMoney(page, 'pay-amount', 2500, '192,31');
  await expectMoney(page, 'pay-fee', 38, '2,92');
  await expectMoney(page, 'pay-total', 2538, '195,23');
  await expect(activeRows(page)).toHaveCount(1);
  await expect(page.locator('#commission-table tbody tr').nth(1)).toHaveAttribute('aria-current', 'true');

  await amountInput(page).fill('153,92');
  await unitRadio(page, 'SC').check();
  await expect(amountInput(page)).toHaveValue('2001');
  await expect(page.locator('#pay-amount-unit')).toHaveText('SC');
  await expectMoney(page, 'pay-amount', 2001, '153,92');
  await expectMoney(page, 'pay-fee', 30, '2,31');
  await expect(page.locator('#commission-table tbody tr').nth(1)).toHaveAttribute('aria-current', 'true');
});

test('invalid amounts are flagged and show dashes with no active row', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  const cases = [
    ['PLN', 'abc', 'w złotych'], ['PLN', '0', /co najmniej 0,08\sPLN/], ['PLN', '0,03', /co najmniej 0,08\sPLN/],
    ['PLN', '12,345', 'najwyżej 2 cyfry'], ['PLN', '100000,01', /Maksymalna kwota to 100\s000,00\sPLN/],
    ['SC', 'abc', 'pełnych Swapcoinów'], ['SC', '0', /co najmniej 1\sSC/], ['SC', '1300001', /Maksymalna kwota to 1\s300\s000\sSC/],
  ];
  for (const [unit, bad, message] of cases) {
    await amountInput(page).fill('');
    await unitRadio(page, unit).check();
    await amountInput(page).fill(bad);
    await expect(page.locator('#pay-amount-error')).toContainText(message);
    await expect(amountInput(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#pay-amount-error')).toBeVisible();
    for (const id of ['pay-amount', 'pay-fee', 'pay-total', 'pay-balance-after']) {
      await expect(page.locator(`#${id}-sc`)).toHaveText('—');
      await expect(page.locator(`#${id}-pln`)).toBeHidden();
    }
    await expect(page.locator('#pay-convert')).toBeHidden();
    await expect(activeRows(page)).toHaveCount(0);
    await expect(page.locator('#pay-submit')).toBeDisabled();
  }
  await amountInput(page).fill('50');
  await expect(amountInput(page)).not.toHaveAttribute('aria-invalid', 'true');
  await unitRadio(page, 'PLN').check();
  await expect(amountInput(page)).toHaveValue('3,85');
  await amountInput(page).fill('100 000,00');
  await expect(amountInput(page)).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#pay-amount-sc')).toHaveText(sc(1300000));
});

test('the largest amount fits a 360 px phone: summary and tier table stay inside their cards', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await page.setViewportSize({ width: 360, height: 780 });
  await openPayment(page, '?amount=1300000');
  await expectMoney(page, 'pay-total', 1306500, '100 500,00');
  await expect(page.locator('#pay-calc')).not.toContainText('null');
  const overflow = await page.evaluate(() =>
    ['pay-form', 'pay-summary', 'pay-tiers'].map((id) => {
      const el = document.getElementById(id);
      const card = el.closest('.pay-card') ?? el;
      return { id, over: card.scrollWidth - card.clientWidth };
    }),
  );
  for (const { id, over } of overflow) expect(over, id).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('simulation with enough funds shows a receipt and charges nothing', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '?amount=50');
  await expect(amountInput(page)).toHaveValue('50');
  await expectMoney(page, 'pay-fee', 1, '0,08');
  await expectMoney(page, 'pay-total', 51, '3,92');
  await expectMoney(page, 'pay-balance', 100, '7,69');
  await expectMoney(page, 'pay-balance-after', 49, '3,77');
  await expect(page.locator('#pay-funds')).toBeHidden();

  await page.getByRole('button', { name: 'Symuluj płatność' }).click();
  const title = page.getByRole('heading', { name: 'Symulacja zakończona' });
  await expect(title).toBeVisible();
  await expect(title).toBeFocused();
  await expect(page.locator('#pay-done')).toContainText('Swapcoiny nie zostały pobrane');
  await expectMoney(page, 'pay-done-amount', 50, '3,85');
  await expectMoney(page, 'pay-done-fee', 1, '0,08');
  await expectMoney(page, 'pay-done-total', 51, '3,92');
  await expectMoney(page, 'pay-done-after', 49, '3,77');
  for (const id of ['pay-done-amount', 'pay-done-fee', 'pay-done-total', 'pay-done-after']) await expectScOnTop(page, id);

  // Nothing was charged: the wallet still holds 100 SC.
  const balance = await page.evaluate(async () => (await (await fetch('api/me/wallet')).json()).balance);
  expect(Number(balance)).toBe(100);
  await page.goto('profile.html');
  await expect(page.locator('.balance-chip')).toHaveText(sc(100));

  await openPayment(page, '?amount=50');
  await page.getByRole('button', { name: 'Symuluj płatność' }).click();
  await page.getByRole('button', { name: 'Zmień kwotę' }).click();
  await expect(page.locator('#pay-done')).toBeHidden();
  await expect(amountInput(page)).toBeFocused();
});

test('free listing shows "Bez płatności": 0,00 PLN, no fee, nothing to simulate', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, `?listing=${freeId}`);
  await expect(page.locator('#pay-context')).toBeVisible();
  const notice = page.locator('#pay-listing-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('To ogłoszenie jest za darmo – nie ma płatności ani prowizji.');
  await expect(page.locator('#pay-context')).toContainText('za darmo');
  await expect(page.locator('#pay-context')).not.toContainText(/wymian|negocj/i);
  await expectMoney(page, 'pay-amount', 0, '0,00');
  await expect(page.locator('#pay-fee-sc')).toHaveText('nie dotyczy');
  await expect(page.locator('#pay-fee-pln')).toBeHidden();
  await expect(page.locator('#pay-rate')).toHaveText('');
  await expectMoney(page, 'pay-total', 0, '0,00');
  await expectMoney(page, 'pay-balance-after', 100, '7,69');
  await expect(amountInput(page)).toBeDisabled();
  await expect(unitRadio(page, 'PLN')).toBeDisabled();
  await expect(unitRadio(page, 'SC')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Symuluj płatność' })).toBeDisabled();
  await expect(page.locator('#pay-submit-note')).toContainText('nie wymaga płatności');
  await expect(activeRows(page)).toHaveCount(0);
  await expect(page.locator('#pay-funds')).toBeHidden();
  await expect(page.locator('#pay-back')).toHaveAttribute('href', `listing.html?id=${freeId}`);
});

test('legacy listing without a fixed price (old data) shows the "no price" notice and lets you type an amount', async ({ page }) => {
  await login(page, buyer, 'index.html');
  // Old rows (negotiable without an amount) cannot be created any more – serve one from a mocked API response.
  await page.route('**/api/listings/987654', (route) =>
    route.fulfill({ json: { id: 987654, type: 'offer', title: 'Stare ogłoszenie', price_type: 'negotiable', price_amount: null, is_mine: false, author: { display_name: 'Ktoś' } } }),
  );
  await openPayment(page, '?listing=987654');
  const notice = page.locator('#pay-listing-notice');
  await expect(notice).toHaveText('To ogłoszenie nie ma podanej ceny. Wpisz uzgodnioną kwotę, żeby policzyć prowizję.');
  await expect(page.locator('#pay-context')).toBeHidden();
  await expect(amountInput(page)).toBeEnabled();
  await expect(amountInput(page)).toHaveValue('');
  await expect(page.locator('#pay-back')).toHaveAttribute('href', 'listing.html?id=987654');
});

test('"Dowiedz się więcej o prowizjach" opens and explains that it is a simulation', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  const more = page.locator('#pay-more');
  await expect(more).not.toHaveAttribute('open', '');
  await page.getByText('Dowiedz się więcej o prowizjach').click();
  await expect(more).toHaveAttribute('open', '');
  await expect(more).toContainText('To jest symulacja');
  await expect(more).toContainText('nic nie znika z Twojego portfela');
  await expect(more).toContainText('Kwoty w złotówkach');
  await expect(more).toContainText(/1\sPLN = 13\sSC/);
  // The last tier has no upper limit any more.
  await expect(more).toContainText('Najwyższy próg');
  await expect(more).toContainText(/nie ma górnej granicy: każda kwota od 4\s001\sSC \(307,77\sPLN\) wzwyż ma najniższą stawkę – 0,5%/);
  await expect(more).toContainText(/Maksymalna kwota transakcji to 1\s300\s000\sSC \(100\s000,00\sPLN\)/);
  await expect(more).not.toContainText('Kwoty powyżej');
});

test('tier table: SC ranges first with PLN below, open last tier "4 001 SC i więcej", no footnote about 5 000 SC', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  const rows = page.locator('#commission-table tbody tr');
  await expect(rows).toHaveCount(4);
  // [SC range, PLN range, rate, SC example, PLN example]
  const expected = [
    [/^do 2\s000\sSC$/, /^do 153,85\sPLN$/, '2%', /^2\s000\sSC →\s40\sSC$/, /^153,85\sPLN →\s3,08\sPLN$/],
    [/^2\s001–3\s000\sSC$/, /^153,92–230,77\sPLN$/, '1,5%', /^3\s000\sSC →\s45\sSC$/, /^230,77\sPLN →\s3,46\sPLN$/],
    [/^3\s001–4\s000\sSC$/, /^230,85–307,69\sPLN$/, '1%', /^4\s000\sSC →\s40\sSC$/, /^307,69\sPLN →\s3,08\sPLN$/],
    [/^4\s001\sSC i więcej$/, /^od 307,77\sPLN$/, '0,5%', /^10\s000\sSC →\s50\sSC$/, /^769,23\sPLN →\s3,85\sPLN$/],
  ];
  for (const [i, [range, plnRange, rate, ex, exPln]] of expected.entries()) {
    const row = rows.nth(i);
    await expect(row.locator('.pay-table__label')).toHaveText(range);
    await expect(row.locator('th .pay-table__sub')).toHaveText(plnRange);
    await expect(row.locator('.pay-table__rate')).toHaveText(rate);
    await expect(row.locator('.pay-table__ex')).toHaveText(ex);
    await expect(row.locator('.pay-table__example .pay-table__sub')).toHaveText(exPln);
    // SC label comes before the PLN line in the range cell.
    const labelFirst = await row.locator('th').evaluate((th) => th.firstElementChild.classList.contains('pay-table__label'));
    expect(labelFirst).toBe(true);
  }
  await expect(page.locator('#commission-table')).not.toContainText(/5\s000/);
  await expect(page.locator('#commission-table')).not.toContainText(/384,62/);
  const foot = page.locator('#pay-tiers-foot');
  await expect(foot).toHaveText(/^Przelicznik: 1\sPLN = 13\sSC\.$/);
  await expect(foot).not.toContainText('powyżej');
});

test('wallet link "Kalkulator prowizji" leads to the payment page', async ({ page }) => {
  await login(page, buyer, 'profile.html');
  await page.getByRole('link', { name: 'Kalkulator prowizji' }).click();
  await expect(page).toHaveURL(/\/payment\.html/);
  await expect(page.getByRole('heading', { name: 'Płatność Swapcoinami' })).toBeVisible();
});
