// The collection's carousel is the angled stack (CrateDig in live mode). It
// has to keep every promise the old flat carousel made, inside a page that
// still scrolls: the records in the user's own order, the parent's arrows,
// dots and keys driving it, a tap on the record in view opening it, and the
// intro played once a visit rather than on every return to the tab.
import { test, expect } from '@playwright/test';
import { resetMock, signIn, stubApi, control, DATA_COVER } from './helpers.mjs';

const USER = { email: 'paul@test.local', password: 'test-password-123' };

// A phone held upright: the angled stack. (Desktop width gets the cover
// flow, guarded in cover-flow.spec.mjs.)
test.use({ viewport: { width: 390, height: 844 } });

async function openCollection(page, count = 30) {
  await resetMock();
  await control('/__test/seed-records', { email: USER.email, records: Array.from({ length: count }, (_, i) => ({
    id: `cc${i}`, discogsId: String(8000 + i), savedAt: Date.UTC(2025, 0, 1) + i * 864e5,
    artist: `Artist ${String.fromCharCode(90 - (i % 26))}`, title: `Album ${String(i).padStart(2, '0')}`,
    coverUrl: DATA_COVER, images: [], tracklist: [], crates: [], tags: [], genres: [],
  })) });
  await signIn(page, USER);
  for (let k = 0; k < 6; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: /collection/i }).first().click();
  const stage = page.getByLabel(/Angled stack: swipe/);
  await expect(stage).toBeVisible({ timeout: 15_000 });
  return stage;
}

const counter = (page, n, total) => page.getByText(new RegExp(`^${n} of ${total}$`));

test('the collection carousel is the angled stack, driven by its arrows and keys, and opens the record in view', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(counter(page, 1, 30)).toBeVisible();
  // no letter row or divider tabs: the order is the user's, not A to Z
  await expect(page.getByRole('tablist', { name: 'Jump to letter' })).toHaveCount(0);

  // The window's own arrow keys move it, once each (the stage does not add a second step).
  await stage.focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter(page, 2, 30)).toBeVisible({ timeout: 5_000 });
  await page.keyboard.press('ArrowRight');
  await expect(counter(page, 3, 30)).toBeVisible({ timeout: 5_000 });
  await page.keyboard.press('ArrowLeft');
  await expect(counter(page, 2, 30)).toBeVisible({ timeout: 5_000 });

  // Quick presses all count. The stack once reported each record it slid past
  // on the way, which pulled the index back behind the presses still coming.
  for (let k = 0; k < 8; k++) await page.keyboard.press('ArrowRight');
  await expect(counter(page, 10, 30)).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(800);
  await expect(counter(page, 10, 30)).toBeVisible();
  for (let k = 0; k < 8; k++) await page.getByRole('button', { name: 'Previous record' }).click();
  await expect(counter(page, 2, 30)).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(800);
  await expect(counter(page, 2, 30)).toBeVisible();

  // A horizontal trackpad swipe steps a record; the vertical wheel scrolls the page.
  // (The arrow clicks scrolled the page to reach the buttons: come back up.)
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(120, 0);
  await expect(counter(page, 3, 30)).toBeVisible({ timeout: 5_000 });
  const y0 = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0);
  await expect(counter(page, 3, 30)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));

  // The caption under the stack names the record a tap on it opens.
  await page.waitForTimeout(700);
  const title = 'Album 02';
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  const cover = await page.locator('[data-dig-i="2"] > div:not([aria-hidden])').boundingBox();
  await page.mouse.click(cover.x + cover.width / 2, cover.y + cover.height / 2);
  await expect(page.getByRole('button', { name: /Remove from collection/ })).toBeVisible({ timeout: 5_000 });

  expect(errors).toEqual([]);
});

test('a sort change starts the list again, and the intro plays once a visit', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 4_000 });

  await stage.focus();
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(counter(page, 5, 30)).toBeVisible({ timeout: 5_000 });

  // Sort by artist: Artist A first, back at the start of the list.
  await page.getByRole('button', { name: /^Sort$/ }).click();
  await page.getByRole('button', { name: /^Artist A.Z$/ }).click();
  await expect(counter(page, 1, 30)).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText('Artist A', { exact: true })).toBeVisible();

  // Away and back: the stack is there at once, no second intro.
  await page.getByRole('button', { name: /^Crates$/ }).first().click();
  await page.getByRole('button', { name: /^Collection$/ }).first().click();
  await expect(page.getByLabel(/Angled stack: swipe/)).toHaveAttribute('data-intro', 'off');

  expect(errors).toEqual([]);
});

// Opening a record is one move: the cover lifts out of the stack and flies
// onto the detail's cover. The copy in the air must always be cleaned up, the
// detail's own cover shown, and the stack's cover put back.
test('opening a record flies its cover into the detail, and leaves nothing behind', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 4_000 });
  await page.waitForTimeout(600);
  const cover = await page.locator('[data-dig-i="0"] > div:not([aria-hidden])').boundingBox();
  await page.mouse.click(cover.x + cover.width / 2, cover.y + cover.height / 2);
  await expect(page.locator('[data-cover-flight]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Remove from collection/ })).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('[data-cover-flight]')).toHaveCount(0, { timeout: 3_000 });
  expect(await page.locator('[data-detail-cover]').evaluate(el => getComputedStyle(el).visibility)).toBe('visible');
  expect(await page.locator('[data-dig-i="0"] > div:not([aria-hidden])').evaluate(el => el.style.visibility)).toBe('');
  expect(errors).toEqual([]);
});

// The record in view does not hang out of the row forever. Left alone, its
// disc shows for a moment and goes home, then the sleeve slots back into the
// stack; the next touch, key or arrow pulls the record in view out again.
test('left alone, the disc goes home and the record slots back; a move pulls the next one out', async ({ page, context }) => {
  await stubApi(context);
  const stage = await openCollection(page);
  // The intro hands over with the record pulled out.
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 5_000 });
  const lift = () => page.evaluate(() => {
    // the most any record is raised out of the row, in px (translate y is negative)
    let most = 0;
    for (const el of document.querySelectorAll('[data-dig-i]')) {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      most = Math.max(most, -m.m42);
    }
    return most;
  });
  const discOut = () => page.evaluate(() =>
    [...document.querySelectorAll('[data-dig-i] [aria-hidden="true"]')].some((el) => new DOMMatrix(getComputedStyle(el).transform).m42 < -2));

  await page.waitForTimeout(300);
  expect(await lift()).toBeGreaterThan(2);
  // the disc comes out, briefly
  await expect.poll(discOut, { timeout: 2_000 }).toBe(true);
  await expect.poll(discOut, { timeout: 3_000 }).toBe(false);
  // and with nobody touching it, the record goes back into the row
  await expect.poll(lift, { timeout: 4_000 }).toBeLessThan(0.5);

  // A key moves on and pulls the next record out.
  await stage.focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter(page, 2, 30)).toBeVisible({ timeout: 5_000 });
  await expect.poll(lift, { timeout: 2_000 }).toBeGreaterThan(2);
});

// The stack stands on glass. Each cover carries the browser's own reflection
// (box-reflect, so no second copy of every cover in the 3D scene: that made
// records flicker on phones), showing only the strip nearest the glass. The
// stage's floor is sized so not one is cut off by the stage's edge, pulled
// out or slotted back, while the arrows still sit above the fold.
test('the reflections under the stack are never cut off by the stage', async ({ page, context }) => {
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 5_000 });
  // Measured in the cover's own units, before the camera tilts and
  // foreshortens it: the reflection hangs `gap` below the sleeve's foot and
  // shows its nearest 28%, and the floor under the records is 0.41 of a
  // sleeve (0.3 + ISO_FLOOR). Screen boxes of a tilted cover overstate it.
  const fit = () => page.evaluate(() => {
    let worst = -1e9, n = 0, reflecting = 0;
    for (const cover of document.querySelectorAll('[data-dig-i] [data-cover]')) {
      if (getComputedStyle(cover.closest('[data-dig-i]')).visibility === 'hidden') continue;
      n += 1;
      const reflect = cover.style.webkitBoxReflect || getComputedStyle(cover).webkitBoxReflect || '';
      if (reflect && reflect !== 'none') reflecting += 1;
      const S = cover.offsetHeight;
      const gap = parseFloat((reflect.match(/below\s+(-?[\d.]+)px/) || [0, 0])[1]);
      const strip = 1 - parseFloat((reflect.match(/transparent\s+([\d.]+)%/) || [0, 66])[1]) / 100;
      worst = Math.max(worst, gap + strip * S - 0.41 * S);
    }
    return { n, reflecting, overhang: worst };
  });
  await stage.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(700);
  const pulled = await fit();
  expect(pulled.n).toBeGreaterThan(0);
  expect(pulled.reflecting).toBe(pulled.n);
  expect(pulled.overhang).toBeLessThanOrEqual(0);
  await expect.poll(async () => (await fit()).overhang, { timeout: 4_000 }).toBeLessThanOrEqual(0);
  const next = await page.getByRole('button', { name: 'Next record' }).boundingBox();
  expect(next.y + next.height).toBeLessThanOrEqual(844);
});

// The flip. One swipe is one record whatever its length, left or right
// alike; only a deliberately fast flick takes more. Scrubbing was fiddly on
// the 45 degree stack and easy to overshoot, and going back was harder than
// going forward. Records flipped past slide off the left, solid: one stack.
test('a swipe flips exactly one record, the same both ways, and a long slow drag is still one', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 5_000 });
  const box = await stage.boundingBox();
  const y = box.y + box.height * 0.45;
  const swipe = async (from, to, steps) => {
    await page.mouse.move(box.x + from, y);
    await page.mouse.down();
    await page.mouse.move(box.x + to, y, { steps });
    await page.mouse.up();
  };
  await expect(counter(page, 1, 30)).toBeVisible();
  await swipe(300, 180, 12);                      // left: forward one
  await expect(counter(page, 2, 30)).toBeVisible({ timeout: 3_000 });
  await swipe(60, 340, 40);                       // a long, slow drag right: still one
  await expect(counter(page, 1, 30)).toBeVisible({ timeout: 3_000 });
  await swipe(300, 180, 12);
  await swipe(300, 180, 12);
  await expect(counter(page, 3, 30)).toBeVisible({ timeout: 3_000 });
  await swipe(200, 212, 3);                       // a twitch is not a flip
  await page.waitForTimeout(600);
  await expect(counter(page, 3, 30)).toBeVisible();
  // the record flipped past is off the stage, not hanging about on the left
  const left = await page.locator('[data-dig-i="1"]').evaluate(el =>
    getComputedStyle(el).visibility === 'hidden' || el.getBoundingClientRect().right <= el.closest('[data-intro]').getBoundingClientRect().left + 1);
  expect(left).toBe(true);
  expect(errors).toEqual([]);
});

// The collection's stack does not turn with the phone: the tilt moved the
// camera as a hand moved, and read as the stack wobbling. (The Lab keeps it.)
test('tilting the phone does not move the collection stack', async ({ page, context }) => {
  await stubApi(context);
  const stage = await openCollection(page);
  await expect(stage).toHaveAttribute('data-intro', 'off', { timeout: 5_000 });
  const cam = () => page.evaluate(() => document.querySelector('[data-dig-scene]').style.transform);
  const before = await cam();
  for (const g of [10, -20, 35]) {
    await page.evaluate((gamma) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 40, gamma })), g);
    await page.waitForTimeout(250);
  }
  expect(await cam()).toBe(before);
});

// A crate chip under the carousel opens that crate: the collection filtered to
// it, still in the carousel. It was a plain label, so a tap did nothing.
test('tapping a crate chip under the carousel opens that crate', async ({ page, context }) => {
  await stubApi(context);
  await resetMock();
  await control('/__test/seed-records', { email: USER.email, records: Array.from({ length: 12 }, (_, i) => ({
    id: `cr${i}`, discogsId: String(8100 + i), savedAt: Date.UTC(2025, 0, 1) + (12 - i) * 864e5,
    artist: `Artist ${i}`, title: `Album ${i}`, coverUrl: DATA_COVER, images: [], tracklist: [], tags: [], genres: [],
    crates: i % 3 === 0 ? ['Warm Up'] : [],
  })) });
  await signIn(page, USER);
  for (let k = 0; k < 6; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: /collection/i }).first().click();
  const stage = page.getByLabel(/Angled stack: swipe/);
  await expect(stage).toBeVisible({ timeout: 15_000 });
  await expect(counter(page, 1, 12)).toBeVisible();
  // record 0 is in Warm Up (four records: 0, 3, 6, 9)
  await page.locator('[data-crate-chip="Warm Up"]').click();
  await expect(counter(page, 1, 4)).toBeVisible({ timeout: 5_000 });
  await expect(page.getByLabel(/Angled stack: swipe/)).toBeVisible();
});
