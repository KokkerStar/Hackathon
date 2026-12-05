// Payment simulation with the Swap it commission on a 390×844 phone: guest redirect keeps the amount, entry from a priced
// listing, every commission tier, invalid input, insufficient funds, simulation that charges nothing, details and wallet link.
// Run: npx playwright test tests/e2e/payment.spec.mjs --trace off (own DB swapit_e2e, see playwright.config.mjs)
import { test, expect } from '@playwright/test';

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'haslo-e2e-123';
const user = (prefix, label) => ({ email: `${prefix}-${run}@e2e.test`, name: `${label} E2E ${run.slice(-4)}` });
const author = user('pa1', 'Autor');
const buyer = user('pa2', 'Kupujący');
const TITLE = `Wycena remontu ${run}`;
let listingId;

test.describe.configure({ mode: 'serial' });

// Formatted SC uses non-breaking spaces: compare with \s (which matches U+00A0 and U+202F).
const sc = (n) => new RegExp(`^${String(n).replace(/(\d)(?=(\d{3})+$)/g, '$1\\s')}\\s*SC$`);
const amountInput = (page) => page.getByLabel('Kwota transakcji (SC)');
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

async function openPayment(page, query) {
  await page.goto(`payment.html${query}`);
  await expect(page.locator('#pay-balance')).not.toHaveAttribute('aria-busy', 'true');
}

test('guest is sent to login and returns to the payment page with the amount kept', async ({ page }) => {
  await register(page, author);
  const id = await page.evaluate(async (title) => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'offer', category_id: 1, title, description: 'Test e2e: oferta z ceną do podsumowania płatności.',
        price_type: 'fixed', price_amount: 2500, city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  }, TITLE);
  expect(id).toEqual(expect.any(Number));
  listingId = id;
  await logout(page);

  await page.goto('payment.html?amount=100');
  await expect(page).toHaveURL(/login\.html\?next=/);
  await page.getByLabel('Adres e-mail').fill(author.email);
  await page.getByLabel('Hasło').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/payment\.html\?amount=100$/);
  await expect(amountInput(page)).toHaveValue('100');
  await expect(page.locator('#pay-fee')).toHaveText(sc(2));
  await page.goto('index.html');
  await logout(page);
});

test('priced listing → payment summary: prefilled 2 500 SC, fee 38 SC, insufficient funds', async ({ page }) => {
  await register(page, buyer);
  await page.goto('index.html');
  await page.getByRole('searchbox').fill(TITLE);
  await page.locator('article', { hasText: TITLE }).getByRole('link').first().click();
  await expect(page).toHaveURL(/listing\.html\?id=\d+/);
  const id = Number(new URL(page.url()).searchParams.get('id'));

  await page.getByRole('link', { name: 'Podsumowanie płatności i prowizji' }).click();
  await expect(page).toHaveURL(new RegExp(`payment\\.html\\?listing=${id}$`));
  await expect(amountInput(page)).toHaveValue('2500');
  await expect(page.locator('#pay-amount')).toHaveText(sc('2500'));
  await expect(page.locator('#pay-fee')).toHaveText(sc(38));
  await expect(page.locator('#pay-rate')).toContainText('1,5%');
  await expect(page.locator('#pay-total')).toHaveText(sc('2538'));
  await expect(page.locator('#pay-balance')).toHaveText(sc(100));

  const active = activeRows(page);
  await expect(active).toHaveCount(1);
  await expect(active).toContainText(/2\s001–3\s000\sSC/);
  await expect(active).toContainText('Twoja kwota');

  const funds = page.locator('#pay-funds');
  await expect(funds).toBeVisible();
  await expect(funds).toContainText(/2\s438\sSC/);
  await expect(page.locator('#pay-submit')).toBeDisabled();
  await expect(funds.getByRole('link', { name: 'Jak zdobyć Swapcoiny' })).toHaveAttribute('href', 'profile.html#wallet');
});

test('own priced offer: the author is not the payer, so no shortfall is shown', async ({ page }) => {
  await login(page, author, 'index.html');
  await openPayment(page, `?listing=${listingId}`);
  await expect(amountInput(page)).toHaveValue('2500');
  await expect(page.locator('#pay-context')).toContainText('To Twoja oferta');
  await expect(page.locator('#pay-total')).toHaveText(sc('2538'));
  await expect(page.locator('#pay-balance')).toHaveText(sc(100));
  await expect(page.locator('#pay-balance-after')).toHaveText('—');
  await expect(page.locator('#pay-funds')).toBeHidden();
  await expect(page.locator('#pay-submit')).toBeEnabled();
});

test('every commission tier gives the right fee, total and active row', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  const cases = [
    [2000, 40, 0], [2001, 30, 1], [3000, 45, 1], [3001, 30, 2],
    [4000, 40, 2], [4001, 20, 3], [5000, 25, 3], [6000, 30, 3],
  ];
  for (const [amount, fee, row] of cases) {
    await amountInput(page).fill(String(amount));
    await expect(page.locator('#pay-fee')).toHaveText(sc(fee));
    await expect(page.locator('#pay-total')).toHaveText(sc(amount + fee));
    await expect(activeRows(page)).toHaveCount(1);
    await expect(page.locator('#commission-table tbody tr').nth(row)).toHaveAttribute('aria-current', 'true');
    if (amount === 6000) {
      await expect(activeRows(page)).toContainText(/powyżej 5\s000\sSC/);
      await expect(page.locator('#pay-tier-live')).toContainText('0,5%');
    }
  }
});

test('invalid amounts are flagged and show dashes with no active row', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  for (const bad of ['abc', '0']) {
    await amountInput(page).fill(bad);
    await expect(amountInput(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#pay-amount-error')).toBeVisible();
    for (const id of ['pay-amount', 'pay-fee', 'pay-total', 'pay-balance-after']) {
      await expect(page.locator(`#${id}`)).toHaveText('—');
    }
    await expect(activeRows(page)).toHaveCount(0);
    await expect(page.locator('#pay-submit')).toBeDisabled();
  }
  await amountInput(page).fill('50');
  await expect(amountInput(page)).not.toHaveAttribute('aria-invalid', 'true');
});

test('simulation with enough funds shows a receipt and charges nothing', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '?amount=50');
  await expect(page.locator('#pay-fee')).toHaveText(sc(1));
  await expect(page.locator('#pay-total')).toHaveText(sc(51));
  await expect(page.locator('#pay-balance')).toHaveText(sc(100));
  await expect(page.locator('#pay-balance-after')).toHaveText(sc(49));
  await expect(page.locator('#pay-funds')).toBeHidden();

  await page.getByRole('button', { name: 'Symuluj płatność' }).click();
  const title = page.getByRole('heading', { name: 'Symulacja zakończona' });
  await expect(title).toBeVisible();
  await expect(title).toBeFocused();
  await expect(page.locator('#pay-done')).toContainText('Swapcoiny nie zostały pobrane');
  await expect(page.locator('#pay-done-total')).toHaveText(sc(51));
  await expect(page.locator('#pay-done-after')).toHaveText(sc(49));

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

test('"Dowiedz się więcej o prowizjach" opens and explains that it is a simulation', async ({ page }) => {
  await login(page, buyer, 'index.html');
  await openPayment(page, '');
  const more = page.locator('#pay-more');
  await expect(more).not.toHaveAttribute('open', '');
  await page.getByText('Dowiedz się więcej o prowizjach').click();
  await expect(more).toHaveAttribute('open', '');
  await expect(more).toContainText('To jest symulacja');
  await expect(more).toContainText('nic nie znika z Twojego portfela');
});

test('wallet link "Kalkulator prowizji" leads to the payment page', async ({ page }) => {
  await login(page, buyer, 'profile.html');
  await page.getByRole('link', { name: 'Kalkulator prowizji' }).click();
  await expect(page).toHaveURL(/\/payment\.html/);
  await expect(page.getByRole('heading', { name: 'Płatność Swapcoinami' })).toBeVisible();
});
