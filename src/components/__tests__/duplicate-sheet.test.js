// The "Added" date on the duplicate sheet: British order in English, and the
// year only when it is not this one.
import { describe, it, expect } from 'vitest';
import { addedOn } from '../DuplicateSheet.jsx';

describe('addedOn', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  it('drops the year for this year', () => {
    expect(addedOn(new Date('2026-09-29T10:00:00Z').getTime(), now)).toBe('29 Sept');
  });
  it('keeps the year for an earlier one', () => {
    expect(addedOn(new Date('2023-07-22T10:00:00Z').getTime(), now)).toBe('22 Jul 2023');
  });
  it('is null with no date', () => { expect(addedOn(null, now)).toBeNull(); });
});
