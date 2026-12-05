// Smoke test of the whole flow on a 390×844 phone with geolocation denied.
// Run: npx playwright test --trace off   (see playwright.config.mjs – uses its own DB swapit_e2e)
import { test, expect } from '@playwright/test';

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'haslo-e2e-123';
const alice = { email: `a-${run}@e2e.test`, name: `Ala E2E ${run.slice(-4)}` };
const bob = { email: `b-${run}@e2e.test`, name: `Bartek E2E ${run.slice(-4)}` };
const TITLE = '<b>Źdźbło</b> test';

test.describe.configure({ mode: 'serial' });

async function register(page, user) {
  await page.goto('register.html');
  await page.getByLabel('Adres e-mail').fill(user.email);
  await page.getByLabel('Imię lub pseudonim').fill(user.name);
  await page.getByLabel(/^Hasło/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.getByRole('link', { name: /Moje/ })).toBeVisible();
}

async function login(page, user) {
  await page.goto('login.html?next=me.html');
  await page.getByLabel('Adres e-mail').fill(user.email);
  await page.getByLabel('Hasło').fill(PASSWORD);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/me\.html/);
}

// On small phones the header has no room for "Wyloguj" – logging out lives on the "Moje" page.
async function logout(page) {
  await page.getByRole('link', { name: /Moje/ }).click();
  await page.getByRole('button', { name: 'Wyloguj się' }).click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.getByRole('link', { name: /Zaloguj/ })).toBeVisible();
}

const cardByTitle = (page, title) => page.locator('#results .card').filter({ has: page.getByRole('link', { name: title, exact: true }) });

test('board → sort fallback → add listing → vote → take → author sees taker', async ({ page }) => {
  // 1. Board shows listings.
  await page.goto('/');
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();
  expect(await page.locator('#results .card:not(.card--skeleton)').count()).toBeGreaterThanOrEqual(1);
  await expect(page.locator('#result-count')).toHaveText(/\d+ ogłosze/);

  // 1b. Geolocation is denied → friendly message, no crash.
  await page.getByRole('button', { name: /^Filtry/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Filtry' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Użyj mojej lokalizacji' }).click();
  await expect(page.locator('.toasts')).toContainText('Nie udało się ustalić lokalizacji');
  await sheet.getByRole('button', { name: 'Zamknij filtry' }).click();
  await expect(sheet).toBeHidden();

  // 2. "Najbliżej" without a city → notice + "Popularne" applied.
  await page.getByLabel('Sortuj:').selectOption('distance');
  const notice = page.locator('#notice .notice');
  await expect(notice).toContainText('Najbliżej');
  await expect(notice).toContainText('Popularne');
  await expect(page).toHaveURL(/sort=distance/);
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();

  // 3. Register A and add a listing whose title looks like HTML.
  await register(page, alice);
  await page.getByRole('link', { name: /Dodaj/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Dodaj ogłoszenie' })).toBeVisible();
  await page.locator('label.opt', { hasText: 'Oferuję' }).click();
  await page.locator('label.opt', { hasText: /Naprawy/i }).click();
  await page.getByLabel('Tytuł').fill(TITLE);
  await page.getByLabel('Opis').fill('Test e2e: tytuł z tagami HTML musi pokazać się dosłownie.');
  await page.locator('label.opt', { hasText: 'Za darmo' }).click();
  await page.getByLabel('Miasto').fill('Warszawa');
  await page.getByRole('button', { name: 'Opublikuj ogłoszenie' }).click();

  await expect(page).toHaveURL(/listing\.html\?id=\d+/);
  const listingUrl = page.url();
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toHaveText(TITLE); // literal text, tags included
  expect(await h1.locator('b').count()).toBe(0); // …and nothing was parsed as HTML

  // 4. Log out, register B.
  await logout(page);
  await register(page, bob);

  // 5. B votes up on the board card – counter goes 0 → 1.
  await page.goto('index.html?sort=newest');
  const card = cardByTitle(page, TITLE);
  await expect(card).toBeVisible();
  const up = card.getByRole('button', { name: /Głos za/ });
  await expect(up).toHaveAttribute('aria-pressed', 'false');
  await expect(up.locator('.vote-btn__count')).toHaveText('0');
  await up.click();
  await expect(up).toHaveAttribute('aria-pressed', 'true');
  await expect(up.locator('.vote-btn__count')).toHaveText('1');
  await expect(card.locator('.votes')).not.toHaveAttribute('aria-busy', 'true');

  // 6. "Przejmuję" → confirm → the card disappears from the board (and stays gone after reload).
  await card.getByRole('button', { name: 'Przejmuję' }).click();
  const takeSheet = page.getByRole('dialog', { name: 'Przejmujesz ogłoszenie' });
  await expect(takeSheet).toBeVisible();
  await takeSheet.getByLabel(/Wiadomość do autora/).fill('Odbiorę jutro po 18.');
  await takeSheet.getByRole('button', { name: 'Tak, przejmuję' }).click();
  await expect(page.locator('.toasts')).toContainText('Przejęte!');
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();
  await expect(cardByTitle(page, TITLE)).toHaveCount(0);

  // 7. A sees B as the taker in "Moje → Przejęte".
  await logout(page);
  await login(page, alice);
  await page.getByRole('group', { name: 'Status ogłoszeń' }).getByRole('button', { name: /^Przejęte/ }).click();
  const row = page.locator('#me-list .act').filter({ hasText: TITLE });
  await expect(row).toBeVisible();
  await expect(row.locator('.contact')).toContainText(bob.name);
  await expect(row.locator('.contact')).toContainText(bob.email);
  await expect(row.locator('.contact')).toContainText('Odbiorę jutro po 18.');

  // The listing page shows the same to the author.
  await page.goto(listingUrl);
  await expect(page.locator('.contact')).toContainText(bob.name);
});

test('polish: installable, local fonts, network-error retry, stale vote, focus after take, reduced motion', async ({ page, request, baseURL }) => {
  const origin = new URL(baseURL).origin;
  const external = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) external.push(r.url());
  });

  // Manifest with PNG icons (192, 512, maskable).
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toContain('Swap it');
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  const sizes = manifest.icons.map((i) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i) => (i.purpose || '').includes('maskable'))).toBe(true);
  for (const icon of manifest.icons) {
    const img = await request.get(new URL(icon.src, new URL(href, page.url())).href);
    expect(img.ok(), icon.src).toBe(true);
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);

  // Heading font is self-hosted – nothing is fetched from third parties.
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('600 20px Fraunces'))).toBe(true);
  expect(external).toEqual([]);

  // Live regions for the result count and toasts.
  await expect(page.locator('#result-count')).toHaveAttribute('aria-live', 'polite');

  // Network error on the board → message + "Spróbuj ponownie" that recovers; stale notice/chips are cleared.
  await page.goto('index.html?sort=distance&type=offer');
  await expect(page.locator('#notice .notice')).toBeVisible();
  await page.route('**/api/listings?*', (route) => route.abort('internetdisconnected'));
  await page.getByRole('button', { name: 'Potrzeby', exact: true }).click(); // new query → request fails
  const error = page.locator('.state--error');
  await expect(error).toContainText('Nie udało się wczytać ogłoszeń');
  await expect(page.locator('#notice')).toBeEmpty();
  await expect(page.locator('#chips')).toBeHidden();
  await page.unroute('**/api/listings?*');
  await error.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();

  // Logged-in edge cases: a vote on a listing that is no longer active removes its card,
  // and after "Przejmuję" on the listing page focus moves to the new contact card.
  await register(page, { email: `c-${run}@e2e.test`, name: `Cezary E2E ${run.slice(-4)}` });
  // Both price types together: the URL is kept as is and the board lists cards.
  await page.goto('index.html?sort=newest&price_type=free,fixed');
  await expect(page.locator('#results .card:not(.card--skeleton)').first()).toBeVisible();
  await expect(page).toHaveURL(/\?sort=newest&price_type=free,fixed$/);

  // An old link with a removed price type ("exchange") still works: the value is dropped from the URL and from
  // the API request (the API would answer 422), and the board shows free offers – no payment needed for a
  // fresh 100 SC account.
  const apiQueries = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/listings?')) apiQueries.push(new URL(req.url()).searchParams.get('price_type'));
  });
  await page.goto('index.html?sort=newest&type=offer&price_type=free,exchange');
  const first = page.locator('#results .card:not(.card--skeleton)').first();
  await expect(first).toBeVisible();
  await expect(page).toHaveURL(/\?type=offer&price_type=free&sort=newest$/);
  await expect(page.locator('#chips')).toContainText('Za darmo');
  expect(apiQueries.length).toBeGreaterThan(0);
  expect(apiQueries.every((v) => v === 'free')).toBe(true);
  await expect(page.locator('#results .card:not(.card--skeleton) .price').first()).toHaveText('Za darmo');
  const staleId = await first.getAttribute('data-id');
  const status = await page.evaluate(async (id) => {
    const res = await fetch(`api/listings/${id}/take`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': sessionStorage.getItem('csrf') }, body: '{}' });
    return res.status;
  }, staleId);
  expect(status).toBe(201); // taken behind the board's back – the card on screen is now stale
  await first.getByRole('button', { name: /Głos za/ }).click();
  await expect(page.locator('.toasts')).toContainText('nie jest już aktywne');
  await expect(page.locator(`#results .card[data-id="${staleId}"]`)).toHaveCount(0);

  const nextHref = await page.locator('#results .card:not(.card--skeleton) .card__link').first().getAttribute('href');
  await page.goto(nextHref);
  await page.getByRole('button', { name: /^(Przejmuję|Pomogę)$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Tak,/ }).click();
  await expect(page.locator('#listing-actions .contact')).toBeVisible();
  await expect(page.locator('#listing-actions .contact')).toBeFocused();

  // prefers-reduced-motion: no card entrance animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('index.html');
  const card = page.locator('#results .card:not(.card--skeleton)').first();
  await expect(card).toBeVisible();
  const duration = await card.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration) || 0);
  expect(duration).toBeLessThan(0.05);
});
