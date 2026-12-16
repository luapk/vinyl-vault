// A record's spine colour, read from its own cover, in the browser.
//
// The cover flow draws every record as a sleeve with a spine in its own
// colour. That colour costs nothing per record: it is read from the cover the
// page has already loaded, once, from a 24px copy, and kept on this device
// (vv_spine_tones, device-wide: a cover's colour is not anybody's data). No
// server call, no storage on the record, nothing for records never shown.
//
// Reading pixels needs the image served with CORS. Covers cached in our own
// bucket are; a cover still hot-linked from Discogs may not be, and then the
// read fails and the spine takes the neutral tone instead. A failed read is
// remembered too, so a cover is never asked twice.
const KEY = 'vv_spine_tones';
const MAX = 3000;
export const NEUTRAL = [58, 58, 64];

let cache = null;
const pending = new Map();
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cache = {}; }
  return cache;
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const keys = Object.keys(cache);
      if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete cache[k];
      localStorage.setItem(KEY, JSON.stringify(cache));
    } catch { /* storage full or blocked: the colours are re-read next visit */ }
  }, 400);
}

/** The tone already known for a cover, or null. 0 means a read that failed. */
export function knownTone(url) {
  if (!url) return 0;
  const t = load()[url];
  return t === undefined ? null : t;
}

/**
 * The pick: the most strongly coloured of the cover's common colours, so a
 * black sleeve with a red logo gets a red spine rather than a black one, and
 * an all-grey sleeve gets its grey. Pure, for the unit test.
 */
export function pickTone(rgba) {
  const buckets = new Map();
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const key = (rgba[i] >> 5) << 6 | (rgba[i + 1] >> 5) << 3 | (rgba[i + 2] >> 5);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++; b.r += rgba[i]; b.g += rgba[i + 1]; b.b += rgba[i + 2];
    buckets.set(key, b);
  }
  const common = [...buckets.values()].sort((p, q) => q.n - p.n).slice(0, 8);
  if (!common.length) return NEUTRAL;
  let best = null, bestScore = -1;
  for (const c of common) {
    const r = c.r / c.n, g = c.g / c.n, b = c.b / c.n;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    // weight colour by how much of the cover it covers; a near-black or
    // near-white bucket only wins when nothing on the cover has colour
    const score = c.n * (0.15 + sat) * (max < 28 || min > 235 ? 0.3 : 1);
    if (score > bestScore) { bestScore = score; best = [Math.round(r), Math.round(g), Math.round(b)]; }
  }
  return best;
}

/** Resolves to [r, g, b], or 0 when the cover cannot be read. */
export function readTone(url) {
  const known = knownTone(url);
  if (known !== null) return Promise.resolve(known);
  if (pending.has(url)) return pending.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const done = (tone) => { load()[url] = tone; save(); pending.delete(url); resolve(tone); };
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 24;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 24, 24);
        done(pickTone(ctx.getImageData(0, 0, 24, 24).data));
      } catch { done(0); }                     // a tainted canvas: no CORS on this cover
    };
    img.onerror = () => done(0);
    img.src = url;
  });
  pending.set(url, p);
  return p;
}

/** Dark text on a light spine, light on a dark one. */
export const spineInk = ([r, g, b]) => ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55 ? '#141412' : '#f7f8f2');
