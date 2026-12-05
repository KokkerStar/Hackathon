// Swapcoiny v2 end to end on a 390×844 phone: referral → welcome bonus → listing earns nothing → a free first transaction
// pays nothing (quest claim still works) → the first priced transaction with a third party pays the referrer 150 SC, then a priced offer taken and confirmed in "Moje". Fresh users keep every balance assertion exact.
// Run: npx playwright test tests/e2e/swapcoins.spec.mjs --trace off (own DB swapit_e2e, see playwright.config.mjs)
import { test, expect } from '@playwright/test';

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'haslo-e2e-123';
const user = (prefix, label) => ({ email: `${prefix}-${run}@e2e.test`, name: `${label} E2E ${run.slice(-4)}` });
const referred = user('sc1', 'Zaproszona');
const author = user('sc2', 'Autor');
const taker = user('sc3', 'Przejmujący');
const third = user('sc6', 'Trzecia');
const PRICE = 80;

test.describe.configure({ mode: 'serial' });

const chip = (page) => page.locator('.balance-chip');
const expectBalance = (page, sc) => expect(chip(page)).toHaveText(new RegExp(`^${sc}\\s*SC$`));

async function register(page, u, url = 'register.html') {
  await page.goto(url);
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Imię lub pseudonim').fill(u.name);
  await page.getByLabel(/^Hasło/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.getByRole('link', { name: /Moje/ })).toBeVisible();
}

async function login(page, u, next = 'me.html') {
  await page.goto(`login.html?next=${next}`);
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Hasło').fill(u.password ?? PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  // Anchor on '/' so the login page itself (login.html?next=…) does not already match.
  await expect(page).toHaveURL(new RegExp(`/${next.replace('.', '\\.')}$`));
}

async function logout(page) {
  await page.goto('me.html');
  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await expect(page).toHaveURL(/index\.html$/);
}

test('logged out: no balance chip on the board, profile redirects to login', async ({ page }) => {
  await page.goto('index.html');
  await expect(page.getByRole('link', { name: /Zaloguj/ }).first()).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  await page.goto('profile.html');
  await expect(page).toHaveURL(/login\.html\?next=profile\.html/);
  await expect(chip(page)).toHaveCount(0);
});

test('referral link → 100 SC → listing earns nothing → free deal pays nothing, quest +20 → priced deal pays the referrer 150 SC', async ({ page }) => {
  // Anna (demo user) has a referral link on her profile; the wallet tiles explain how SC are earned.
  await login(page, { email: 'anna.kowalska@example.pl', password: 'demo1234' }, 'profile.html');
  const earn = page.getByRole('list', { name: 'Jak zdobyć Swapcoiny' });
  await expect(earn).toContainText('+150 SC');
  await expect(earn).toContainText('Cena zlecenia');
  await expect(page.getByRole('heading', { name: 'Poleć znajomym' })).toBeVisible();
  await expect(page.locator('#referral')).toContainText('pierwszą płatną transakcję z kimś innym niż Ty');
  const link = await page.locator('#ref-link').inputValue();
  expect(link).toMatch(/register\.html\?ref=[A-Z2-9]{8}$/);
  const code = link.split('ref=')[1];
  await page.getByRole('button', { name: 'Kopiuj link' }).click();
  await expect(chip(page)).toHaveText(/^\d+\s*SC$/);
  const annaBefore = Number((await chip(page).innerText()).replace(/\D/g, ''));
  await logout(page);

  // The link pre-fills the code; the new account starts with 100 SC.
  await page.goto(link.replace(/^https?:\/\/[^/]+\//, ''));
  await expect(page.getByLabel('Kod polecający (opcjonalnie)')).toHaveValue(code);
  await register(page, referred, link.replace(/^https?:\/\/[^/]+\//, ''));
  await expectBalance(page, 100);

  // Adding a listing earns nothing.
  await page.getByRole('link', { name: /Dodaj/ }).first().click();
  await page.locator('label.opt', { hasText: 'Szukam' }).click();
  await page.locator('label.opt', { hasText: /Naprawy/i }).click();
  await page.getByLabel('Tytuł').fill(`Pomoc z półką ${run}`);
  await page.getByLabel('Opis').fill('Test e2e: potrzebuję pomocy przy wieszaniu półek.');
  await page.locator('label.opt', { hasText: 'Za darmo' }).click();
  await page.getByLabel('Miasto').fill('Warszawa');
  await page.getByRole('button', { name: 'Opublikuj ogłoszenie' }).click();
  await expect(page).toHaveURL(/listing\.html\?id=\d+/);
  await page.goto('profile.html');
  await expectBalance(page, 100);
  const history = page.locator('#history-list');
  await expect(history).toContainText('Bonus powitalny za założenie konta');
  await expect(history.locator('li')).toHaveCount(1);
  await expect(history).not.toContainText('Za wystawienie ogłoszenia');
  await logout(page);

  // A third, fresh user publishes a free offer...
  await register(page, third);
  const offerId = await page.evaluate(async () => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'offer', category_id: 1, title: 'Darmowa pomoc e2e', description: 'Test e2e: darmowa oferta do pierwszej transakcji.',
        price_type: 'free', city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  });
  expect(typeof offerId).toBe('number');
  // ...and a priced offer (80 SC) for later.
  const pricedId = await page.evaluate(async (price) => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'offer', category_id: 1, title: 'Płatna pomoc e2e', description: 'Test e2e: płatna oferta, pierwsza płatna transakcja poleconej.',
        price_type: 'fixed', price_amount: price, city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  }, PRICE);
  expect(pricedId).toEqual(expect.any(Number));

  await logout(page);

  // The referred user takes it and confirms in "Moje": their first transaction, but free, so no referral bonus yet.
  await login(page, referred);
  await expect(page.getByRole('heading', { name: 'Moje' })).toBeVisible();
  await page.goto(`listing.html?id=${offerId}`);
  await expect(page).toHaveURL(new RegExp(`listing\\.html\\?id=${offerId}$`));
  await page.getByRole('button', { name: /^(Przejmuję|Pomogę)$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Tak,/ }).click();
  await expect(page.locator('#listing-actions .contact')).toBeVisible();
  await page.goto('me.html');
  await page.getByRole('button', { name: /^Przejęte przeze mnie/ }).click();
  const row = page.locator('#me-list .act').filter({ hasText: 'Darmowa pomoc e2e' });
  await row.getByRole('button', { name: 'Potwierdź realizację' }).click();
  await page.getByRole('dialog', { name: 'Potwierdzić realizację?' }).getByRole('button', { name: 'Tak, potwierdzam' }).click();
  await expect(row).toContainText('Zrealizowane');

  // Weekly quest "Skorzystaj z 1 oferty" is now claimable: +20 SC.
  await page.goto('profile.html');
  await expectBalance(page, 100);
  const quest = page.locator('#quests .quest').filter({ hasText: 'Skorzystaj z 1 oferty' });
  await quest.getByRole('button', { name: 'Odbierz 20 SC' }).click();
  await expect(page.locator('.toasts')).toContainText('+20 SC');
  await expect(quest).toContainText('Odebrano');
  await expectBalance(page, 120);
  await expect(history).toContainText('Zadanie: Skorzystaj z 1 oferty');
  await logout(page);

  // The free deal paid Anna nothing.
  await login(page, { email: 'anna.kowalska@example.pl', password: 'demo1234' }, 'profile.html');
  await expectBalance(page, annaBefore);
  await expect(page.locator('#history-list')).not.toContainText(`Polecenie: ${referred.name}`);
  await logout(page);

  // ...the referred user takes it and confirms: 120 − 80 = 40 SC, and this is the first qualifying transaction.
  await login(page, referred);
  await page.goto(`listing.html?id=${pricedId}`);
  await page.getByRole('button', { name: /^(Przejmuję|Pomogę)$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Tak,/ }).click();
  await expect(page.locator('#listing-actions .contact')).toBeVisible();
  await page.goto('me.html');
  await page.getByRole('button', { name: /^Przejęte przeze mnie/ }).click();
  const paidRow = page.locator('#me-list .act').filter({ hasText: 'Płatna pomoc e2e' });
  await paidRow.getByRole('button', { name: 'Potwierdź realizację' }).click();
  await page.getByRole('dialog', { name: 'Potwierdzić realizację?' }).getByRole('button', { name: 'Tak, potwierdzam' }).click();
  await expect(paidRow).toContainText('Zrealizowane');
  await expectBalance(page, 120 - PRICE);
  await logout(page);

  // Anna got exactly 150 SC for the referral.
  await login(page, { email: 'anna.kowalska@example.pl', password: 'demo1234' }, 'profile.html');
  await expectBalance(page, annaBefore + 150);
  await expect(page.locator('#history-list')).toContainText(`Polecenie: ${referred.name} dołącza do Swap it`);
  await expect(page.locator('#history-list')).toContainText('+150 SC');
});

test('priced offer: take, confirm in "Moje", balances move by exactly the price', async ({ page }) => {
  // Author: 100 SC (a listing earns nothing); the offer costs 80 SC.
  await register(page, author);
  const listingId = await page.evaluate(async (price) => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'offer', category_id: 1, title: 'Płatna usługa e2e', description: 'Test e2e: płatna oferta za osiemdziesiąt Swapcoinów.',
        price_type: 'fixed', price_amount: price, city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  }, PRICE);
  expect(typeof listingId).toBe('number');
  await page.goto('profile.html');
  await expectBalance(page, 100);
  await logout(page);

  // Taker: 100 SC → takes the offer → still 100 until the job is confirmed.
  await register(page, taker);
  await page.goto(`listing.html?id=${listingId}`);
  await page.getByRole('button', { name: /^(Przejmuję|Pomogę)$/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText(`${PRICE} SC`);
  await sheet.getByRole('button', { name: /^Tak,/ }).click();
  await expect(page.locator('#listing-actions .contact')).toBeVisible();
  await logout(page);

  // Author (provider) sees the order waiting for the payer's confirmation.
  await login(page, author);
  await page.getByRole('button', { name: /^Przejęte(\s+\d+)?$/ }).click();
  const waiting = page.locator('#me-list .act').filter({ hasText: 'Płatna usługa e2e' });
  await expect(waiting.locator('.status-pill')).toHaveText('Czeka na potwierdzenie');
  await expect(waiting.getByRole('button', { name: 'Potwierdź realizację' })).toHaveCount(0);
  await logout(page);
  await login(page, taker);

  await page.goto('me.html');
  await page.getByRole('button', { name: /^Przejęte przeze mnie/ }).click();
  const row = page.locator('#me-list .act').filter({ hasText: 'Płatna usługa e2e' });
  await row.getByRole('button', { name: 'Potwierdź realizację' }).click();
  const confirm = page.getByRole('dialog', { name: 'Potwierdzić realizację?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Tak, potwierdzam' }).click();
  await expect(page.locator('.toasts')).toContainText('Zrealizowano. Saldo: 20 SC');
  await expect(row).toContainText('Zrealizowane');
  await expectBalance(page, 100 - PRICE);
  await logout(page);

  // Author: 100 + 80, no bonus.
  await login(page, author, 'profile.html');
  await expectBalance(page, 100 + PRICE);
  const history = page.locator('#history-list');
  await expect(history).toContainText('Zapłata za realizację „Płatna usługa e2e”');
  await expect(history).not.toContainText('Bonus za zrealizowanie');
});

test('priced need: the form warns the author, a take is refused while the author cannot pay', async ({ page }) => {
  const poor = user('sc4', 'Autor potrzeby');
  const helper = user('sc5', 'Pomocnik');
  await register(page, poor); // 100 SC
  await page.goto('new.html');
  await page.locator('label.opt', { hasText: 'Szukam' }).click();
  // Only two price types: "Za darmo" (default for a new listing) and "Stała cena".
  const priceOptions = page.locator('#price_type-group input[name="price_type"]');
  await expect(priceOptions).toHaveCount(2);
  expect(await priceOptions.evaluateAll((els) => els.map((e) => e.value))).toEqual(['free', 'fixed']);
  await expect(page.locator('#price_type-group')).toHaveText(/^\s*Za darmo\s*Stała cena\s*$/);
  await expect(page.getByRole('radio', { name: 'Za darmo' })).toBeChecked();
  await expect(page.locator('#amount-field')).toBeHidden();
  await page.locator('label.opt', { hasText: 'Stała cena' }).click();
  await page.getByLabel('Kwota (SC)').fill('5000');
  const warn = page.locator('#need-funds-warning');
  await expect(warn).toHaveAttribute('aria-live', 'polite');
  await expect(warn).toHaveText(/^Masz 100\sSC\. Żeby zapłacić za pomoc, potrzebujesz 5\s000\sSC w chwili, gdy ktoś podejmie zlecenie\.$/);
  await page.getByLabel('Kwota (SC)').fill('50');
  await expect(warn).toHaveText('');

  const listingId = await page.evaluate(async () => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'need', category_id: 1, title: 'Droga potrzeba e2e', description: 'Test e2e: potrzeba za więcej, niż autor ma na koncie.',
        price_type: 'fixed', price_amount: 5000, city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  });
  expect(typeof listingId).toBe('number');
  await logout(page);

  await register(page, helper);
  await page.goto(`listing.html?id=${listingId}`);
  await page.getByRole('button', { name: 'Pomogę' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Tak, pomogę' }).click();
  const alert = sheet.getByRole('alert');
  await expect(alert).toHaveText('Autor tego ogłoszenia nie ma teraz wystarczająco Swapcoinów, żeby zapłacić za pomoc.');
  await expect(alert.getByRole('link')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Tak, pomogę' })).toBeFocused();
});
