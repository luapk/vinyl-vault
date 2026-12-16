import { describe, it, expect } from 'vitest';
import { pickTone, spineInk, NEUTRAL } from '../spineTone.js';

// The spine colour is read from the cover in the browser. The rule worth
// holding: the most strongly coloured of the cover's COMMON colours wins, so a
// black sleeve with a red logo gets a red spine, not a black one.
const fill = (parts) => {
  const out = [];
  for (const [n, rgb] of parts) for (let k = 0; k < n; k++) out.push(...rgb, 255);
  return new Uint8ClampedArray(out);
};

describe('pickTone', () => {
  it('picks the colour over the black it sits on', () => {
    const [r, g, b] = pickTone(fill([[400, [8, 8, 8]], [120, [210, 30, 40]]]));
    expect(r).toBeGreaterThan(150); expect(g).toBeLessThan(80); expect(b).toBeLessThan(80);
  });
  it('keeps a grey sleeve grey', () => {
    const [r, , b] = pickTone(fill([[576, [128, 128, 130]]]));
    expect(Math.abs(r - b)).toBeLessThan(8); expect(r).toBeGreaterThan(100);
  });
  it('is neutral for nothing at all', () => {
    expect(pickTone(new Uint8ClampedArray(0))).toEqual(NEUTRAL);
  });
  it('sets dark type on a light spine and light type on a dark one', () => {
    expect(spineInk([240, 230, 40])).toBe('#141412');
    expect(spineInk([30, 30, 60])).toBe('#f7f8f2');
  });
});
