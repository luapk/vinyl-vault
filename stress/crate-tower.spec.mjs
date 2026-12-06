// The Crates tab is a staggered glass wall of crates (CrateTower). Picked in
// an audition over a list of rows with an icon per action. What it must keep:
// every crate there and named by its pill, the columns staggered, a tap
// opening the crate in the collection, and editing behind ONE icon per crate
// (or a long press): Rename, Colour, Delete, where Delete keeps the records.
import { test, expect } from '@playwright/test';
import { resetMock, signIn, stubApi, control, mockState, DATA_COVER } from './helpers.mjs';

const USER = { email: 'paul@test.local', password: 'test-password-123' };
test.use({ viewport: { width: 390, height: 844 } });

const CRATES = ['Warm Up', 'Detroit Lineage', 'Dub', 'Italo Nights'];

async function openCrates(page) {
  await resetMock();
  await control('/__test/seed-records', { email: USER.email, records: Array.from({ length: 12 }, (_, i) => ({
    id: `ct${i}`, discogsId: String(8300 + i), savedAt: Date.UTC(2025, 0, 1) + i * 864e5,
    artist: `Artist ${i}`, title: `Album ${i}`, coverUrl: DATA_COVER, images: [], tracklist: [], tags: [], genres: [],
    crates: [CRATES[i % 4]],
  })) });
  await signIn(page, USER);
  for (let k = 0; k < 6; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: /collection/i }).first().click();
  await page.getByRole('button', { name: /^crates$/i }).first().click();
  await expect(page.locator('[data-crate-tower]')).toBeVisible({ timeout: 15_000 });
}

const crateRecords = async (name) => (await mockState()).records.filter(r => (r.data.crates || []).includes(name)).length;

test('the crates stand in a staggered wall, each named by its pill, and a tap opens one', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  await openCrates(page);
  for (const name of CRATES) await expect(page.locator(`[data-crate="${name}"] [data-crate-pill]`)).toContainText(name);
  // two columns on a phone, the second dropped by half a crate
  const tops = await page.evaluate(() => [...document.querySelectorAll('[data-crate-tower] [data-crate]')].map(el => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(tops.length);
  await page.locator('[data-crate="Dub"] > button').first().click();
  await expect(page.locator('[data-crate-tower]')).toHaveCount(0, { timeout: 5_000 });
  await expect(page.getByText(/^1 of 3$/)).toBeVisible({ timeout: 5_000 });
  expect(errors).toEqual([]);
});

test('one icon per crate opens rename, colour and delete; delete keeps the records', async ({ page, context }) => {
  await stubApi(context);
  await openCrates(page);
  const crate = (n) => page.locator(`[data-crate="${n}"]`);

  // rename
  await crate('Dub').locator('[data-crate-more]').click();
  await page.locator('[data-crate-menu]').getByRole('menuitem', { name: /rename/i }).click();
  await crate('Dub').locator('input').fill('Dub Plates');
  await page.keyboard.press('Enter');
  await expect.poll(() => crateRecords('Dub Plates'), { timeout: 10_000 }).toBe(3);
  expect(await crateRecords('Dub')).toBe(0);

  // colour: the pill takes it
  await crate('Warm Up').locator('[data-crate-more]').click();
  await page.locator('[data-crate-menu]').getByRole('menuitem', { name: /colour/i }).click();
  await crate('Warm Up').getByRole('button', { name: '#FF5C4D' }).click();
  await expect.poll(() => crate('Warm Up').locator('[data-crate-pill]').evaluate(el => el.style.background)).toContain('255, 92, 77');

  // delete asks, and keeps every record
  const before = (await mockState()).records.length;
  await crate('Italo Nights').locator('[data-crate-more]').click();
  await page.locator('[data-crate-menu]').getByRole('menuitem', { name: /delete/i }).click();
  await expect(crate('Italo Nights')).toContainText('stay in your collection');
  await crate('Italo Nights').getByRole('button', { name: 'Delete crate' }).click();
  await expect(crate('Italo Nights')).toHaveCount(0, { timeout: 5_000 });
  await expect.poll(async () => crateRecords('Italo Nights'), { timeout: 10_000 }).toBe(0);
  expect((await mockState()).records.length).toBe(before);
});

test('a long press opens the menu and does not open the crate', async ({ page, context }) => {
  await stubApi(context);
  await openCrates(page);
  const btn = page.locator('[data-crate="Detroit Lineage"] > button').first();
  const box = await btn.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await expect(page.locator('[data-crate-menu]')).toBeVisible();
  await expect(page.locator('[data-crate-tower]')).toBeVisible();
  // a tap elsewhere closes it
  await page.mouse.click(5, 5);
  await expect(page.locator('[data-crate-menu]')).toHaveCount(0);
});

test('on desktop: four columns at most, and a wheel notch turns the crates smoothly, not in a step', async ({ page, context }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await stubApi(context);
  await openCrates(page);
  const lefts = await page.evaluate(() => new Set([...document.querySelectorAll('[data-crate-tower] [data-crate]')].map(el => Math.round(el.getBoundingClientRect().left))).size);
  expect(lefts).toBeLessThanOrEqual(4);
  // The crate's angle keeps moving for several frames after one wheel notch:
  // it eases toward its new angle rather than snapping there.
  const el = '[data-crate="Warm Up"] [style*="preserve-3d"]';
  const ry = () => page.locator(el).first().evaluate(n => parseFloat(/rotateY\(([-\d.]+)deg\)/.exec(n.style.transform)[1]));
  const before = await ry();
  await page.mouse.move(800, 450);
  await page.mouse.wheel(0, 200);
  const samples = [];
  for (let i = 0; i < 8; i++) { samples.push(await ry()); await page.waitForTimeout(30); }
  await page.waitForTimeout(600);
  const after = await ry();
  expect(after).not.toBe(before);
  const between = samples.filter(v => Math.abs(v - before) > 0.05 && Math.abs(v - after) > 0.05);
  expect(between.length).toBeGreaterThan(0);
});
