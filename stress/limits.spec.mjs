// The free-tier limit card (LimitCard). /api/scan refuses a free account's
// scan past FREE_SCANS a month, and any record past FREE_RECORDS, with a 402
// naming which; the server side is covered by api/__tests__/scan-limits.test.js.
// What has to hold here is the app's half: the card says WHICH limit, offers
// the upgrade, the upgrade opens the plans, and Not now leaves the user where
// they were with nothing saved.
import { test, expect } from '@playwright/test';
import { resetMock, signIn, stubApi, discogsMatch } from './helpers.mjs';

async function searchAndPick(page, context, error) {
  await resetMock();
  await stubApi(context);
  await context.route('**/api/discogs-search', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ matches: [discogsMatch(1), discogsMatch(2)], remaining: 55, requests: 1 }),
  }));
  // Registered after stubApi, so it wins: a pick from results is refused.
  await context.route('**/api/scan', (route) => route.fulfill({
    status: 402, contentType: 'application/json', body: JSON.stringify({ error, tier: 'digger' }),
  }));
  await signIn(page);
  await page.getByRole('button', { name: 'Search for a record by artist and title' }).click();
  await page.getByPlaceholder('e.g. Nelly Furtado').fill('Kraftwerk');
  await page.getByRole('button', { name: /Search Discogs/i }).click();
  await page.getByText('Stress Album 1').first().click();
}

test('a full collection shows the crate card, and Upgrade opens the plans', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await searchAndPick(page, context, 'collection_limit_reached');
  const card = page.locator('[data-limit-card="collection"]');
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toContainText("Crate's full");
  await expect(card).toContainText('100');
  await expect(card).toContainText('Everything you');
  await card.locator('[data-limit-upgrade]').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.vv-pricing-wrap')).toBeVisible();
  expect(errors).toEqual([]);
});

test('used-up scans name the limit and when it comes back; Not now closes it', async ({ page, context }) => {
  await searchAndPick(page, context, 'scan_limit_reached');
  const card = page.locator('[data-limit-card="scan"]');
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toContainText('50 / 50');
  await expect(card).toContainText('wait for');
  await card.getByRole('button', { name: 'Not now' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.vv-pricing-wrap')).toHaveCount(0);
});

test('Escape closes the card', async ({ page, context }) => {
  await searchAndPick(page, context, 'scan_limit_reached');
  await expect(page.locator('[data-limit-card]')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-limit-card]')).toHaveCount(0);
});
