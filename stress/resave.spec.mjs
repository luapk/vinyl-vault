// Saving a release you already own.
//
// Record identity is the Discogs release id, so saving one already in the
// collection updates that record rather than adding a second. That rule is
// right; what went wrong was everything around it. The merged record stayed
// wherever the first copy had been filed, months back in "recently added", and
// the result screen said nothing but "Saved". A user saved, came back, could
// not find it, saved again, and in the end re-identified a different record
// onto the same release to make it stick, which left two rows for one record.
//
// Under test: the save says the record was already there, it does not add a
// row, and the record comes to the top of the collection order.
import { test, expect } from '@playwright/test';
import { control, resetMock, mockState, signIn, stubApi, JON, DATA_COVER, discogsMatch } from './helpers.mjs';

const old = (i, discogsId, savedAt) => ({
  id: `resave-${i}`, discogsId: String(discogsId),
  artist: `Owned Artist ${i}`, title: `Owned Album ${i}`, coverUrl: DATA_COVER,
  identified: true, savedAt, images: [], tags: [], genres: [], crates: i === 1 ? ['Keepers'] : [], tracklist: [],
});

test('saving a release already owned says so, adds no row, and moves it to the top', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await resetMock();
  // The owned copy of 9001 is the OLDEST record; three newer ones sit above it.
  await control('/__test/seed-records', {
    email: JON.email,
    records: [old(1, 9001, 1690000000000), old(2, 7001, 1700000000000), old(3, 7002, 1700000001000), old(4, 7003, 1700000002000)],
  });
  await stubApi(context);
  await context.route('**/api/discogs-search', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ matches: [discogsMatch(1), discogsMatch(2)], remaining: 55, requests: 1 }),
  }));
  const m = discogsMatch(1);
  await context.route('**/api/scan', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ status: 'complete', release: { ...m, title: m.recordTitle, tracklist: [], images: [] } }),
  }));
  await signIn(page);
  for (let k = 0; k < 6; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(150);
  }

  await page.getByRole('button', { name: 'Search for a record by artist and title' }).click();
  await page.getByPlaceholder('e.g. Nelly Furtado').fill('Stress Artist 1');
  await page.getByRole('button', { name: /Search Discogs/i }).click();
  await page.getByText('Stress Album 1').first().click();
  await page.getByRole('button', { name: /Save to collection/i }).click();

  await expect(page.locator('[data-saved-existing]')).toContainText(/Already in your collection/);
  // Still four rows: the save updated the owned record, and kept its crate.
  await expect.poll(async () => (await mockState()).records.length, { timeout: 10_000 }).toBe(4);
  await expect.poll(async () => (await mockState()).records.find(r => r.data.id === 'resave-1')?.data?.title, { timeout: 10_000 })
    .toBe('Stress Album 1');
  expect((await mockState()).records.find(r => r.data.id === 'resave-1').data.crates).toEqual(['Keepers']);

  // And it is now the first record in the collection order, which is what
  // "recently added" shows, rather than parked where it was first filed.
  await expect.poll(() => page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('vinylvault_collection:'));
    return key ? JSON.parse(localStorage.getItem(key))[0]?.id : null;
  }), { timeout: 10_000 }).toBe('resave-1');
  expect(errors).toEqual([]);
});

test('a release that is new to the collection says nothing about owning it', async ({ page, context }) => {
  await resetMock();
  await stubApi(context);
  await context.route('**/api/discogs-search', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ matches: [discogsMatch(1), discogsMatch(2)], remaining: 55, requests: 1 }),
  }));
  const m = discogsMatch(2);
  await context.route('**/api/scan', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ status: 'complete', release: { ...m, title: m.recordTitle, tracklist: [], images: [] } }),
  }));
  await signIn(page);
  await page.getByRole('button', { name: 'Search for a record by artist and title' }).click();
  await page.getByPlaceholder('e.g. Nelly Furtado').fill('Stress Artist 2');
  await page.getByRole('button', { name: /Search Discogs/i }).click();
  await page.getByText('Stress Album 2').first().click();
  await page.getByRole('button', { name: /Save to collection/i }).click();
  await expect(page.getByRole('button', { name: /Saved to collection/i })).toBeVisible();
  await expect(page.locator('[data-saved-existing]')).toHaveCount(0);
  await expect.poll(async () => (await mockState()).records.length, { timeout: 10_000 }).toBe(1);
});
