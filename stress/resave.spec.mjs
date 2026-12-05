// Saving a release you already own.
//
// Record identity is the Discogs release id, so saving one already in the
// collection used to merge into that record silently. The merged record stayed
// wherever the first copy had been filed, months back in "recently added", and
// the screen said only "Saved". A user saved, came back, could not find it,
// saved again, and in the end re-identified a different record onto the same
// release to make it stick, which left two rows for one record.
//
// Now Save raises a sheet, "You already have this one", with the owned copy
// beside this scan. "Don't add it" (or a tap outside) saves nothing; "Add a
// second copy" adds one, at the top, and leaves the first one (and its crates)
// exactly as it was.
import { test, expect } from '@playwright/test';
import { control, resetMock, mockState, signIn, stubApi, JON, DATA_COVER, discogsMatch } from './helpers.mjs';

const old = (i, discogsId, savedAt) => ({
  id: `resave-${i}`, discogsId: String(discogsId),
  artist: `Owned Artist ${i}`, title: `Owned Album ${i}`, coverUrl: DATA_COVER,
  identified: true, savedAt, images: [], tags: [], genres: [], crates: i === 1 ? ['Keepers'] : [], tracklist: [],
});

test('saving a release already owned raises the sheet: don\'t add saves nothing, add a second copy does', async ({ page, context }) => {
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
  const save = page.getByRole('button', { name: /Save to collection/i });
  const prompt = page.locator('[data-already-owned]');

  // No: nothing is saved, and the save button comes back.
  await save.click();
  await expect(prompt).toContainText('You already have this one');
  await expect(prompt).toContainText('Yours');
  await expect(prompt).toContainText('This scan');
  await prompt.getByRole('button', { name: "Don't add it" }).click();
  await expect(prompt).toHaveCount(0);
  // A tap outside the sheet is a no as well.
  await save.click();
  await expect(prompt).toBeVisible();
  await page.mouse.click(20, 20);
  await expect(prompt).toHaveCount(0);
  await expect(save).toBeVisible();
  await page.waitForTimeout(1500);
  expect((await mockState()).records).toHaveLength(4);
  expect((await mockState()).records.find(r => r.data.id === 'resave-1').data.title).toBe('Owned Album 1');

  // Yes: a second record, on top, and the first left exactly as it was.
  await save.click();
  await prompt.getByRole('button', { name: 'Add a second copy' }).click();
  await expect(page.getByRole('button', { name: /Saved to collection/i })).toBeVisible();
  await expect.poll(async () => (await mockState()).records.length, { timeout: 10_000 }).toBe(5);
  const first = (await mockState()).records.find(r => r.data.id === 'resave-1').data;
  expect(first.title).toBe('Owned Album 1');
  expect(first.crates).toEqual(['Keepers']);
  const copies = (await mockState()).records.filter(r => String(r.data.discogsId) === '9001');
  expect(copies).toHaveLength(2);
  const copyId = copies.find(r => r.data.id !== 'resave-1').data.id;
  await expect.poll(() => page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('vinylvault_collection:'));
    return key ? JSON.parse(localStorage.getItem(key))[0]?.id : null;
  }), { timeout: 10_000 }).toBe(copyId);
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
  await expect(page.locator('[data-already-owned]')).toHaveCount(0);
  await expect.poll(async () => (await mockState()).records.length, { timeout: 10_000 }).toBe(1);
});
