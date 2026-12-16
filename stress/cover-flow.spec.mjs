// The cover flow: a phone on its side gets it full screen, a desktop-width
// window gets it in the page, and a phone held upright keeps the angled stack.
// What has to hold: exactly one carousel on screen whatever the shape, the
// index surviving a turn of the phone, the arrows and keys driving it, a tap
// on the record in view opening it (cover flight included), and on desktop
// the page still scrolling past it.
import { test, expect } from '@playwright/test';
import { resetMock, signIn, stubApi, control, DATA_COVER } from './helpers.mjs';

const USER = { email: 'paul@test.local', password: 'test-password-123' };
test.use({ isMobile: true, hasTouch: true, viewport: { width: 844, height: 390 } });

async function openCollection(page, count = 30) {
  await resetMock();
  await control('/__test/seed-records', { email: USER.email, records: Array.from({ length: count }, (_, i) => ({
    id: `cf${i}`, discogsId: String(8600 + i), savedAt: Date.UTC(2025, 0, 1) + i * 864e5,
    artist: `Artist ${i}`, title: `Album ${String(i).padStart(2, '0')}`,
    coverUrl: DATA_COVER, images: [], tracklist: [], crates: [], tags: [], genres: [],
  })) });
  await signIn(page, USER);
  for (let k = 0; k < 8; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: /collection/i }).first().click();
}

test('a phone on its side gets the cover flow full screen, and turning it upright keeps the place', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  await openCollection(page);
  const full = page.locator('[data-immersive-flow]');
  await expect(full).toBeVisible({ timeout: 15_000 });
  // one carousel, not the full-screen one over a hidden copy
  await expect(page.getByLabel(/: swipe or use the arrow keys/)).toHaveCount(1);
  await expect(full.getByLabel(/Cover flow: swipe/)).toBeVisible();

  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(full.getByText(/^5 of 30$/)).toBeVisible({ timeout: 5_000 });

  // Turn the phone upright: the full screen goes, the stack comes back on the same record.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(full).toHaveCount(0);
  await expect(page.getByLabel(/Angled stack: swipe/)).toBeVisible();
  await expect(page.getByText(/^5 of 30$/)).toBeVisible();

  // And back on its side. The records are sleeves, and one leaving to the
  // left rolls over on the way, so the record just passed rests back edge
  // out (rotateY past -180) while the one in view is face up. A single tap
  // on the record in view opens it: there is no tap to turn over.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(full).toBeVisible();
  await page.waitForTimeout(800);
  const ry = (i) => page.locator(`[data-immersive-flow] [data-dig-i="${i}"]`).evaluate((el) => {
    const m = /rotateY\((-?[\d.]+)deg\)/.exec(el.style.transform); return m ? +m[1] : NaN;
  });
  expect(await ry(3)).toBeLessThan(-180);
  expect(await ry(4)).toBeGreaterThan(-90);
  const sleeve = page.locator('[data-immersive-flow] [data-dig-i="4"] > div:not([aria-hidden])');
  const box = await sleeve.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('button', { name: /Remove from collection/ })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText('Album 04').first()).toBeVisible();
  await expect(page.locator('[data-cover-flight]')).toHaveCount(0, { timeout: 3_000 });
  expect(errors).toEqual([]);
});

test.describe('desktop', () => {
  test('a desktop window gets the cover flow in the page, and the page still scrolls past it', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await stubApi(context);
    await openCollection(page);
    const stage = page.getByLabel(/Cover flow: swipe/);
    await expect(stage).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-immersive-flow]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Next record' }).click();
    await page.getByRole('button', { name: 'Next record' }).click();
    await expect(page.getByText(/^3 of 30$/)).toBeVisible({ timeout: 5_000 });

    await page.evaluate(() => window.scrollTo(0, 0));
    const b = await stage.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(120, 0);                       // a sideways trackpad swipe steps a record
    await expect(page.getByText(/^4 of 30$/)).toBeVisible({ timeout: 5_000 });
    const y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 300);                       // the wheel scrolls the page
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0);
    expect(errors).toEqual([]);
    await context.close();
  });
});
