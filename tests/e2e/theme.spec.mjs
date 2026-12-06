// Light/dark toggle in the header (where the "Twój profil" link used to be) on a 390×844 phone.
// Run: npx playwright test tests/e2e/theme.spec.mjs --trace off (own DB swapit_e2e, see playwright.config.mjs)
import { test, expect } from '@playwright/test';

const ANNA = { email: 'anna.kowalska@example.pl', password: 'demo1234' };
const LIGHT_BG = 'rgb(248, 243, 234)'; // --bg #f8f3ea
const DARK_BG = 'rgb(18, 24, 21)'; // --bg #121815

const header = (page) => page.locator('#site-header');
const toggle = (page) => header(page).getByRole('button', { name: /Włącz tryb (ciemny|jasny)/ });
const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const htmlTheme = (page) => page.locator('html');
const themeColors = (page) =>
  page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content));

async function login(page, u, next = 'index.html') {
  await page.goto(`login.html?next=${next}`);
  await page.getByLabel('Adres e-mail').fill(u.email);
  await page.getByLabel('Hasło').fill(u.password);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(new RegExp(`/${next.replace('.', '\\.')}$`));
}

async function noHorizontalOverflow(page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client);
}

test('guest: toggle sits next to "Zaloguj się"; no stored choice follows the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('index.html');
  await expect(toggle(page)).toHaveAccessibleName('Włącz tryb ciemny');
  await expect(toggle(page)).toHaveAttribute('title', 'Włącz tryb ciemny');
  await expect(htmlTheme(page)).not.toHaveAttribute('data-theme', /.+/);
  expect(await bodyBg(page)).toBe(LIGHT_BG);

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(htmlTheme(page)).not.toHaveAttribute('data-theme', /.+/);
  expect(await bodyBg(page)).toBe(DARK_BG);
  await expect(toggle(page)).toHaveAccessibleName('Włącz tryb jasny');

  // tap target and placement
  const box = await toggle(page).boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const login = header(page).getByRole('link', { name: /Zaloguj/ });
  expect(box.x).toBeLessThan((await login.boundingBox()).x);
  await noHorizontalOverflow(page);
});

test('logged in: the toggle replaces the profile link; the balance chip still leads to the profile', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await login(page, ANNA);
  const chip = header(page).locator('.balance-chip');
  await expect(chip).toBeVisible();
  await expect(header(page).getByRole('link', { name: /Twój profil/ })).toHaveCount(0);
  await expect(toggle(page)).toBeVisible();
  // order: balance chip, "Moje", toggle (where the profile link was)
  const mine = header(page).getByRole('link', { name: /Moje/ });
  expect((await toggle(page).boundingBox()).x).toBeGreaterThan((await mine.boundingBox()).x);
  await noHorizontalOverflow(page);

  expect(await bodyBg(page)).toBe(LIGHT_BG);
  await toggle(page).click();
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => bodyBg(page)).toBe(DARK_BG);
  await expect(toggle(page)).toHaveAccessibleName('Włącz tryb jasny');
  expect(await themeColors(page)).toEqual(['#121815', '#121815']);
  expect(await page.evaluate(() => localStorage.getItem('swapit-theme'))).toBe('dark');
  await noHorizontalOverflow(page);

  // survives a reload (applied before paint by theme-init.js) and navigation via the chip
  await page.reload();
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBg(page)).toBe(DARK_BG);
  await chip.click();
  await expect(page).toHaveURL(/\/profile\.html$/);
  await expect(chip).toHaveAttribute('aria-current', 'page');
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBg(page)).toBe(DARK_BG);
  expect(await themeColors(page)).toEqual(['#121815', '#121815']);

  // an explicit light choice beats a dark system preference
  await page.emulateMedia({ colorScheme: 'dark' });
  await toggle(page).click();
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => bodyBg(page)).toBe(LIGHT_BG);
  await page.goto('me.html');
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'light');
  expect(await bodyBg(page)).toBe(LIGHT_BG);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light');
  await expect(toggle(page)).toHaveAccessibleName('Włącz tryb ciemny');
});

test('storage blocked: the toggle still switches for the session', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('blocked', 'SecurityError'); },
    });
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('index.html');
  await toggle(page).click();
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => bodyBg(page)).toBe(DARK_BG);
  await toggle(page).click();
  await expect(htmlTheme(page)).toHaveAttribute('data-theme', 'light');
});

test('header fits at 360 px with the toggle (logged in)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, ANNA);
  await expect(toggle(page)).toBeVisible();
  await noHorizontalOverflow(page);
  const inner = await header(page).locator('.site-header__inner').boundingBox();
  const t = await toggle(page).boundingBox();
  expect(t.x + t.width).toBeLessThanOrEqual(inner.x + inner.width);
});
