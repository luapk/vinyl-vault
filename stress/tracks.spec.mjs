// The Tracks view: the mixer-style BPM panel, and filing a track's record into
// a crate from its row.
//
// Two rules under test. The panel's handles are still real range inputs, and
// its presets set the range they name (the list shows only what is in it). And
// "Add to crate" files the RECORD the track is on, because a crate holds
// records: ticking a crate adds exactly that one name to that one record,
// ticking it again takes it off, and a new crate typed in the menu lands on
// the record and nowhere else.
import { test, expect } from '@playwright/test';
import { control, resetMock, mockState, signIn, stubApi, JON, DATA_COVER } from './helpers.mjs';

const rec = (i, bpms, crates) => ({
  id: `trk-rec-${i}`, discogsId: String(7700 + i),
  artist: `Artist ${i}`, title: `Release ${i}`, coverUrl: DATA_COVER,
  identified: true, savedAt: 1700000000000 + i, images: [], tags: [], genres: [],
  crates: crates || [],
  // No previewUrl, so the waveform pump has nothing to fetch.
  tracklist: bpms.map((bpm, k) => ({ position: `A${k + 1}`, title: `Track ${i}-${k + 1}`, bpm, previewUrl: null })),
});

async function openTracks(page) {
  await resetMock();
  // The BPM sorter is what Resident buys.
  await control('/__test/set-tier', { email: JON.email, tier: 'resident' });
  await control('/__test/seed-records', {
    email: JON.email,
    records: [rec(1, [96, 122], ['Warm Up']), rec(2, [124, 172]), rec(3, [131])],
  });
  await signIn(page);
  for (let k = 0; k < 6; k++) {
    const card = page.getByRole('dialog', { name: /^Badge unlocked/ });
    if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Close' }).click();
    else await page.waitForTimeout(200);
  }
  await page.getByRole('button', { name: 'Tracks', exact: true }).click();
  await expect(page.locator('[data-bpm-panel]')).toBeVisible({ timeout: 15_000 });
}

const row = (page, title) => page.locator('div', { has: page.getByText(title, { exact: true }) })
  .filter({ has: page.getByRole('button', { name: 'Add to crate' }) }).last();

test('the mixer panel reads out its range, and a preset sets it', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await stubApi(context);
  await openTracks(page);

  const display = page.locator('[data-bpm-display]');
  // Untouched, the range follows the data's own bounds.
  await expect(display).toContainText('95.0');
  await expect(display).toContainText('175.0');

  await page.getByRole('button', { name: /^House/ }).click();
  await expect(display).toContainText('118.0');
  await expect(display).toContainText('128.0');
  await expect(page.getByRole('button', { name: /^House/ })).toHaveAttribute('aria-pressed', 'true');
  // 122 and 124 are in; 96, 131 and 172 are not.
  await expect(page.getByText('Track 1-2', { exact: true })).toBeVisible();
  await expect(page.getByText('Track 2-1', { exact: true })).toBeVisible();
  await expect(page.getByText('Track 1-1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Track 3-1', { exact: true })).toHaveCount(0);

  // The handles are still range inputs: a key moves the low one.
  const low = page.getByRole('slider', { name: 'Lowest BPM' });
  await low.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(display).toContainText('117.0');
  expect(errors).toEqual([]);
});

test('add to crate files the record, toggles back off, and takes a new crate', async ({ page, context }) => {
  await stubApi(context);
  await openTracks(page);
  const crates = async (id) => ((await mockState()).records.find(r => r.data.id === id) || {}).data?.crates;

  // An existing crate, ticked from a track on record 2.
  await row(page, 'Track 2-1').getByRole('button', { name: 'Add to crate' }).click();
  const menu = page.locator('[data-crate-menu]');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitemcheckbox', { name: /Warm Up/i }).click();
  await expect.poll(() => crates('trk-rec-2'), { timeout: 10_000 }).toEqual(['Warm Up']);
  // Its other track belongs to the same record, so it is filed too.
  await expect(menu.getByRole('menuitemcheckbox', { name: /Warm Up/i })).toHaveAttribute('aria-checked', 'true');

  // Ticking it again takes it off, and touches nothing else.
  await menu.getByRole('menuitemcheckbox', { name: /Warm Up/i }).click();
  await expect.poll(() => crates('trk-rec-2'), { timeout: 10_000 }).toEqual([]);
  expect(await crates('trk-rec-1')).toEqual(['Warm Up']);

  // A new crate, typed in the menu.
  await menu.getByRole('textbox', { name: 'New crate' }).fill('Peak Time');
  await menu.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(() => crates('trk-rec-2'), { timeout: 10_000 }).toEqual(['Peak Time']);
  expect(await crates('trk-rec-3')).toEqual([]);
  // The row names the record's crate on hover, and carries no count badge.
  await expect(row(page, 'Track 2-1').getByRole('button', { name: 'Add to crate' })).toHaveAttribute('title', /Peak Time/);
  await expect(row(page, 'Track 2-1').getByRole('button', { name: 'Add to crate' })).toHaveText('');
});
