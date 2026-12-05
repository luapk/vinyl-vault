// The import loader's time estimate: the run's own pace once it has one, the
// known pace before it does. A file is paced under the shared Discogs limit,
// so its estimate must start in minutes, not seconds.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { etaSeconds, etaLabel } from '../ImportProgress.jsx';

afterEach(() => vi.useRealTimers());

describe('etaSeconds', () => {
  it('starts from the known pace: a 1,000 row file is over twenty minutes', () => {
    const s = etaSeconds({ kind: 'file', done: 0, total: 1000, sample: null });
    expect(s / 60).toBeGreaterThan(20);
  });
  it('a Discogs collection of 1,000 is under a minute', () => {
    expect(etaSeconds({ kind: 'discogs', done: 0, total: 1000, sample: null })).toBeLessThan(60);
  });
  it('switches to the measured pace once a few rows are in', () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    const sample = { done: 0, at: 100_000 };
    vi.setSystemTime(100_000 + 10_000);        // 10 rows in 10 seconds
    expect(etaSeconds({ kind: 'file', done: 10, total: 110, sample })).toBeCloseTo(100, 0);
  });
  it('is zero when done', () => {
    expect(etaSeconds({ kind: 'file', done: 5, total: 5, sample: null })).toBe(0);
  });
});

describe('etaLabel', () => {
  it('says under a minute, then whole minutes', () => {
    expect(etaLabel(20)).toBe('Under a minute left');
    expect(etaLabel(14 * 60)).toBe('About 14 min left');
  });
});
