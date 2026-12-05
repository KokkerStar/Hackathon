// Saved listings on a 390×844 phone: save from a board card → "Zapisane" tab → unsave on the listing page →
// save again → someone else takes it → the entry disappears. Guests are sent to login.
// Run: npx playwright test tests/e2e/saved.spec.mjs --trace off (own DB swapit_e2e, see playwright.config.mjs)
import { test, expect } from '@playwright/test';

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'haslo-e2e-123';
const user = (prefix, label) => ({ email: `${prefix}-${run}@e2e.test`, name: `${label} E2E ${run.slice(-4)}` });
const author = user('sv1', 'Autor');
const saver = user('sv2', 'Zapisujący');
const taker = user('sv3', 'Przyjmujący');
const TITLE = `Zapisywalna oferta ${run}`;

test.describe.configure({ mode: 'serial' });

async function register(page, u) {
  await page.goto('register.html');
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Imię lub pseudonim').fill(u.name);
  await page.getByLabel(/^Hasło/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.getByRole('link', { name: /Moje/ })).toBeVisible();
}

async function login(page, u) {
  await page.goto('login.html?next=index.html');
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Hasło').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(page.getByRole('link', { name: /Moje/ })).toBeVisible();
}

async function logout(page) {
  await page.goto('me.html');
  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await expect(page).toHaveURL(/index\.html$/);
}

test('guest clicking save is sent to login', async ({ page }) => {
  await register(page, author);
  const id = await page.evaluate(async (title) => {
    const res = await fetch('api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') },
      body: JSON.stringify({
        type: 'offer', category_id: 1, title, description: 'Test e2e: ogłoszenie do zapisania i przyjęcia.',
        price_type: 'free', city_id: 1,
      }),
    });
    return res.status === 201 ? (await res.json()).id : `status ${res.status}`;
  }, TITLE);
  expect(id).toEqual(expect.any(Number));
  await logout(page);

  await page.goto(`index.html`);
  await page.getByRole('searchbox').fill(TITLE);
  await page.getByRole('button', { name: `Zapisz ogłoszenie: ${TITLE}` }).click();
  await expect(page).toHaveURL(/login\.html/);
});

test('save from a card → Zapisane tab → unsave on the listing page → save again → taken by someone else → gone', async ({ page }) => {
  await register(page, saver);

  // Save from the board card.
  await page.getByRole('searchbox').fill(TITLE);
  const save = page.getByRole('button', { name: `Zapisz ogłoszenie: ${TITLE}` });
  await save.click();
  const saved = page.getByRole('button', { name: `Usuń z zapisanych: ${TITLE}` });
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.toasts')).toContainText('Zapisano ogłoszenie.');

  // It is in the Saved tab.
  await page.goto('me.html?tab=saved');
  const card = page.locator('article', { hasText: TITLE });
  await expect(card).toBeVisible();
  const listingHref = await card.getByRole('link').first().getAttribute('href');
  const id = Number(listingHref.match(/id=(\d+)/)[1]);

  // Unsave on the listing page; after reload the tab is empty.
  await page.goto(`listing.html?id=${id}`);
  await page.getByRole('button', { name: `Zapisane. Usuń z zapisanych: ${TITLE}` }).click();
  const unsaved = page.getByRole('button', { name: `Zapisz ogłoszenie: ${TITLE}` });
  await expect(unsaved).toHaveAttribute('aria-pressed', 'false');
  await expect(unsaved).toContainText('Zapisz');
  await page.goto('me.html?tab=saved');
  await expect(page.getByText('Nie masz zapisanych ogłoszeń')).toBeVisible();
  await expect(page.locator('article', { hasText: TITLE })).toHaveCount(0);

  // Save again, then someone else takes the listing.
  await page.goto(`listing.html?id=${id}`);
  await page.getByRole('button', { name: `Zapisz ogłoszenie: ${TITLE}` }).click();
  await expect(page.getByRole('button', { name: `Zapisane. Usuń z zapisanych: ${TITLE}` })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('me.html?tab=saved');
  await expect(page.locator('article', { hasText: TITLE })).toBeVisible();
  await logout(page);

  await register(page, taker);
  await page.goto(`listing.html?id=${id}`);
  await page.getByRole('button', { name: /^(Przyjmuję|Pomogę)$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Tak,/ }).click();
  await expect(page.locator('#listing-actions .contact')).toBeVisible();
  await logout(page);

  // The saver no longer sees it.
  await login(page, saver);
  await page.goto('me.html?tab=saved');
  await expect(page.getByText('Nie masz zapisanych ogłoszeń')).toBeVisible();
  await expect(page.locator('article', { hasText: TITLE })).toHaveCount(0);
});
