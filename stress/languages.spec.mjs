// The five languages: picked from the browser, switched in place, remembered,
// and still fitting the tightest row in the app.
//
// Translations run longer than English (German by about a third), and the
// header is the place where that bites: home.spec.mjs holds the line with four
// tabs in English, and nothing would notice a language pushing the nav row
// into scrolling sideways. So the same measurement runs here in every
// language.
import { test, expect } from '@playwright/test';
import { resetMock, signIn, stubApi, csvFile, discogsMatch, fileImportInput, allowImport } from './helpers.mjs';

test.beforeEach(async () => { await resetMock(); });

test.describe('a German browser', () => {
  test.use({ locale: 'de-DE' });

  test('opens in German on a first visit, before anybody has an account', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('de');
    // The reel is a new visitor's first screen; its button is the first words
    // anybody reads.
    await expect(page.getByRole('button', { name: 'Demo ansehen' })).toBeVisible({ timeout: 15_000 });
  });
});

test('the language switches in place from the account panel and survives a reload', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await stubApi(context);
  await signIn(page);
  await expect(page.getByText('Your vinyl, sorted')).toBeVisible();

  await page.locator('button[title="Account settings"]').click();
  await page.getByLabel('Language').selectOption('it');
  // No reload: the whole tree follows the language store.
  await expect(page.getByText('I tuoi vinili, in ordine')).toBeVisible({ timeout: 5_000 });
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('it');

  await page.reload();
  await expect(page.locator('button[title="Impostazioni account"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('I tuoi vinili, in ordine')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the header fits logo and every tab in every language', async ({ page, context }) => {
  await allowImport();
  await stubApi(context);
  let n = 0;
  await context.route('**/api/discogs-search', (route) => {
    n += 1;
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ matches: [discogsMatch(n)] }) });
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page);
  // Tracks only appears once there are records, so give it some: four tabs.
  await fileImportInput(page).setInputFiles(csvFile(
    Array.from({ length: 3 }, (_, i) => ({ artist: `Artist ${i + 1}`, title: `Album ${i + 1}` }))));
  await page.getByText(/Added \d+ records/).waitFor({ timeout: 40_000 });

  for (const lang of ['de', 'fr', 'es', 'it']) {
    await page.evaluate((l) => localStorage.setItem('vv_lang', l), lang);
    await page.reload();
    await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe(lang);
    await expect(page.locator('header nav')).toBeVisible({ timeout: 15_000 });
    for (const width of [360, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(300);
      const fit = await page.evaluate(() => {
        const h = document.querySelector('header');
        const cs = getComputedStyle(h);
        const kids = [...h.children];
        const content = kids.reduce((a, k) => a + k.scrollWidth, 0)
          + parseFloat(cs.columnGap || 0) * (kids.length - 1);
        const nav = h.querySelector('nav');
        return {
          tabs: nav.children.length,
          navScrolls: nav.scrollWidth > nav.clientWidth + 1,
          spare: Math.round(h.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - content),
        };
      });
      expect(fit.tabs, `four tabs in ${lang} at ${width}px`).toBe(4);
      expect(fit.navScrolls, `nav scrolls sideways in ${lang} at ${width}px`).toBe(false);
      expect(fit.spare, `header has no room left in ${lang} at ${width}px`).toBeGreaterThanOrEqual(0);
    }
  }
});
