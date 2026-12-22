import { describe, it, expect } from 'vitest';
import { backfillTracklists, mergeBpms, savedTrack, LOW_BUDGET } from '../tracklistBackfill.js';

function fakeDb(rows, { batchError = null } = {}) {
  const applied = [];
  return {
    applied,
    rpc: async (name, args) => {
      if (name === 'tracklist_backfill_batch') return batchError ? { error: batchError } : { data: rows };
      if (name === 'tracklist_backfill_apply') { applied.push(args); return { data: true }; }
      throw new Error(name);
    },
  };
}
const reply = (status, body = {}, remaining = 50) => ({
  status, ok: status >= 200 && status < 300,
  headers: { get: (h) => (h.toLowerCase() === 'x-discogs-ratelimit-remaining' ? String(remaining) : null) },
  json: async () => body,
});
const release = {
  id: 1, title: 'Acid Eiffel', country: 'France', artists: [{ name: 'Choice' }],
  images: [{ type: 'primary', uri: 'https://i.discogs.com/a.jpg' }, { type: 'secondary', uri: 'https://i.discogs.com/b.jpg' }],
  tracklist: [{ position: 'A', title: 'Acid Eiffel', duration: '13:34', type_: 'track' }, { position: '', title: 'Side B', type_: 'heading' }, { position: 'B', title: 'How Do You Plead?', type_: 'track' }],
};
const opts = (fetchImpl, extra = {}) => ({
  fetchImpl, sleep: async () => {}, headers: {}, deadline: Date.now() + 120_000,
  enrich: async (tracks) => tracks.map((t, i) => (i === 0 ? { ...t, bpm: 126, bpmSource: 'deezer', previewUrl: 'https://p/1.mp3' } : t)),
  ...extra,
});

describe('tracklist backfill', () => {
  it('writes the tracklist in the saved track shape, with the BPMs it found, plus country and images', async () => {
    const db = fakeDb([{ id: 'a', discogs_id: '1', artist: 'Choice' }]);
    const out = await backfillTracklists(db, opts(async () => reply(200, release)));
    expect(out.filled).toBe(1);
    const { p_id, p_patch } = db.applied[0];
    expect(p_id).toBe('a');
    expect(p_patch.tracklist).toHaveLength(2);                  // the heading is not a track
    expect(p_patch.tracklist[0]).toEqual(savedTrack({ position: 'A', title: 'Acid Eiffel', duration: '13:34', bpm: 126, bpmSource: 'deezer', previewUrl: 'https://p/1.mp3' }));
    expect(Object.keys(p_patch.tracklist[1]).sort()).toEqual(Object.keys(savedTrack({})).sort());
    expect(p_patch.country).toBe('France');
    expect(p_patch.images).toEqual(['https://i.discogs.com/a.jpg', 'https://i.discogs.com/b.jpg']);
  });

  it('stops at the first 429 and writes nothing for that record', async () => {
    const db = fakeDb([{ id: 'a', discogs_id: '1' }, { id: 'b', discogs_id: '2' }]);
    let calls = 0;
    const out = await backfillTracklists(db, opts(async () => { calls++; return reply(429); }));
    expect(calls).toBe(1);
    expect(db.applied).toEqual([]);
    expect(out.reason).toBe('ratelimited');
  });

  it('leaves the rest of the window to live scanning once the budget runs low', async () => {
    const db = fakeDb([{ id: 'a', discogs_id: '1' }, { id: 'b', discogs_id: '2' }]);
    const out = await backfillTracklists(db, opts(async () => reply(200, release, LOW_BUDGET)));
    expect(db.applied).toHaveLength(1);
    expect(out.reason).toBe('low-budget');
  });

  it('marks a release Discogs no longer has, and leaves a transient failure for another tick', async () => {
    const db = fakeDb([{ id: 'gone', discogs_id: '1' }, { id: 'down', discogs_id: '2' }, { id: 'net', discogs_id: '3' }]);
    const out = await backfillTracklists(db, opts(async (url) => {
      if (url.endsWith('/1')) return reply(404);
      if (url.endsWith('/2')) return reply(502);
      throw new Error('timeout');
    }));
    expect(db.applied).toEqual([{ p_id: 'gone', p_patch: { tracklist: [] } }]);
    expect(out.gone).toBe(1);
  });

  it('paces Discogs requests at least two seconds apart', async () => {
    const db = fakeDb([{ id: 'a', discogs_id: '1' }, { id: 'b', discogs_id: '2' }]);
    const waits = [];
    await backfillTracklists(db, opts(async () => reply(200, release), { sleep: async (ms) => { waits.push(ms); } }));
    expect(waits.length).toBe(1);
    expect(waits[0]).toBeGreaterThan(1500);
  });

  it('does nothing, quietly, on a database without the migration', async () => {
    const out = await backfillTracklists(fakeDb([], { batchError: { message: 'no function' } }), opts(async () => reply(200, release)));
    expect(out).toMatchObject({ ran: false, reason: 'unavailable' });
  });
});

describe('mergeBpms', () => {
  it('takes Deezer first, fills gaps from the cache, and flags agreement or disagreement', () => {
    const tracks = [{ title: 'a' }, { title: 'b' }, { title: 'c' }];
    const out = mergeBpms(tracks,
      [{ bpm: 120, bpmSource: 'deezer', previewUrl: 'p' }, { bpm: 128, bpmSource: 'deezer' }, null],
      [{ bpm: 121, source: 'waveform', confidence: 'medium' }, { bpm: 140, source: 'waveform' }, { bpm: 95, source: 'getsongbpm', confidence: 'medium' }]);
    expect(out[0]).toMatchObject({ bpm: 120, bpmConfidence: 'high', previewUrl: 'p' });
    expect(out[1]).toMatchObject({ bpm: 128, bpmConfidence: 'low' });
    expect(out[2]).toMatchObject({ bpm: 95, bpmSource: 'cache:getsongbpm' });
  });
});

import { backfillPreviews, ITUNES_GAP_MS } from '../tracklistBackfill.js';

function fakePreviewDb(rows) {
  const applied = [];
  return {
    applied,
    rpc: async (name, args) => {
      if (name === 'itunes_backfill_batch') return { data: rows };
      if (name === 'itunes_backfill_apply') { applied.push(args); return { data: args.p_tracklist !== null }; }
      throw new Error(name);
    },
  };
}
const tl = [{ position: 'A', title: 'Sex Machine', bpm: 112, bpmSource: 'cache:waveform', hot: true }, { position: 'B', title: 'Part 2', previewUrl: 'https://dz/2.mp3' }];

describe('iTunes preview pass', () => {
  it('writes the previews the album supplied, keeping BPMs and hot flags, against the tracklist it read', async () => {
    const db = fakePreviewDb([{ id: 'a', artist: 'James Brown', title: 'Sex Machine', year: '1970', tracklist: tl }]);
    const out = await backfillPreviews(db, {
      sleep: async () => {},
      album: async (tracks) => tracks.map((t, i) => (i === 0 ? { ...t, previewUrl: 'https://itunes/1.m4a' } : t)),
    });
    expect(out).toMatchObject({ filled: 1, tracks: 1 });
    const { p_expected, p_tracklist } = db.applied[0];
    expect(p_expected).toBe(tl);
    expect(p_tracklist[0]).toMatchObject({ previewUrl: 'https://itunes/1.m4a', bpm: 112, hot: true });
    expect(p_tracklist[1].previewUrl).toBe('https://dz/2.mp3');
  });

  it('stamps a record iTunes has nothing for without touching its tracklist', async () => {
    const db = fakePreviewDb([{ id: 'a', artist: 'x', title: 'y', tracklist: tl }]);
    const out = await backfillPreviews(db, { sleep: async () => {}, album: async () => null });
    expect(db.applied).toEqual([{ p_id: 'a', p_expected: tl, p_tracklist: null }]);
    expect(out.filled).toBe(0);
  });

  it('spaces records two iTunes requests apart, so the pass stays under half the per-IP limit', async () => {
    const db = fakePreviewDb([{ id: 'a', tracklist: tl }, { id: 'b', tracklist: tl }, { id: 'c', tracklist: tl }]);
    const waits = [];
    await backfillPreviews(db, { sleep: async (ms) => { waits.push(ms); }, album: async () => null });
    expect(waits).toHaveLength(2);
    for (const w of waits) expect(w).toBeGreaterThan(2 * ITUNES_GAP_MS - 200);
    expect(60_000 / ITUNES_GAP_MS).toBeLessThan(10);   // requests a minute
  });
});

import { backfillVersions, baseTitle, inheritVersionBpms, sameArtist } from '../tracklistBackfill.js';

describe('baseTitle', () => {
  it('strips version descriptors but never a remix', () => {
    expect(baseTitle('Joy & Pain (Mix 1)')).toBe('Joy & Pain');
    expect(baseTitle('Blow Your Mind (Part 1 & 2)')).toBe('Blow Your Mind');
    expect(baseTitle('My Baby Just Cares For Me (Special Extended Smoochtime Version)')).toBe('My Baby Just Cares For Me');
    expect(baseTitle('No Smoke (Original Mix)')).toBe('No Smoke');
    expect(baseTitle('Music (Instrumental Version)')).toBe('Music');
    expect(baseTitle('Walking On Thin Ice (1981 Re-edit)')).toBe('Walking On Thin Ice');
    expect(baseTitle('No Smoke (Bushwaka! Remix)')).toBe('No Smoke (Bushwaka! Remix)');
    expect(baseTitle('School Bell / Tree House (Walter Gibbons Mix)')).toBe('School Bell / Tree House (Walter Gibbons Mix)');
    expect(baseTitle('Kiss')).toBe('Kiss');
  });
});

describe('inheritVersionBpms', () => {
  it('gives a version on the same record its sibling BPM, and leaves remixes alone', () => {
    const out = inheritVersionBpms([
      { title: 'Music', bpm: 112 },
      { title: 'Music (Instrumental Version)', bpm: null },
      { title: 'Music (Larry Levan Remix)', bpm: null },
      { title: 'En Mélodie', bpm: 118 },
      { title: 'Melodie Dub', bpm: null },
      { title: 'Something Else', bpm: null },
    ]);
    expect(out[1]).toMatchObject({ bpm: 112, bpmSource: 'version' });
    expect(out[2].bpm).toBe(null);
    expect(out[5].bpm).toBe(null);
  });
});

describe('sameArtist', () => {
  it('agrees on shared words, ignores accents and filler', () => {
    expect(sameArtist('Prince And The Revolution', 'Prince')).toBe(true);
    expect(sameArtist('Rinôçérôse', 'Rinocerose')).toBe(true);
    expect(sameArtist('D-Train', 'Kylie Minogue')).toBe(false);
  });
});

describe('version pass', () => {
  const db = (rows) => {
    const applied = [];
    return { applied, rpc: async (name, args) => {
      if (name === 'version_backfill_batch') return { data: rows };
      if (name === 'version_backfill_apply') { applied.push(args); return { data: args.p_tracklist !== null }; }
      throw new Error(name);
    } };
  };
  const tl = [{ position: 'A', title: 'Music' }, { position: 'B', title: 'Music (Instrumental Version)' }, { position: 'C', title: 'Already', previewUrl: 'p', bpm: 100, hot: true }];

  it('searches by base title, Deezer first then iTunes, and shares the BPM with the version', async () => {
    const d = db([{ id: 'r', artist: 'D-Train', tracklist: tl }]);
    const asked = [];
    const out = await backfillVersions(d, {
      sleep: async () => {},
      deezer: async (a, t) => { asked.push(['dz', t]); return t === 'Music' ? { previewUrl: 'dz', bpm: 112 } : null; },
      itunes: async (a, t) => { asked.push(['it', t]); return null; },
    });
    // both tracks share the base title "Music"; the already-filled one is never searched
    expect(asked).toEqual([['dz', 'Music'], ['dz', 'Music'], ['it', 'Music']].slice(0, asked.length));
    const { p_tracklist, p_expected } = d.applied[0];
    expect(p_expected).toBe(tl);
    expect(p_tracklist[0]).toMatchObject({ previewUrl: 'dz', bpm: 112, bpmSource: 'deezer' });
    expect(p_tracklist[1]).toMatchObject({ previewUrl: 'dz', bpm: 112 });
    expect(p_tracklist[2]).toMatchObject({ previewUrl: 'p', bpm: 100, hot: true });
    expect(out.records).toBe(1);
  });

  it('falls back to iTunes, and stamps a record nothing was found for without rewriting it', async () => {
    const d = db([{ id: 'a', artist: 'x', tracklist: [{ title: 'Kiss' }] }, { id: 'b', artist: 'y', tracklist: [{ title: 'Nothing' }] }]);
    await backfillVersions(d, {
      sleep: async () => {},
      deezer: async () => null,
      itunes: async (a, t) => (t === 'Kiss' ? { previewUrl: 'it' } : null),
    });
    expect(d.applied[0].p_tracklist[0].previewUrl).toBe('it');
    expect(d.applied[1].p_tracklist).toBe(null);
  });
});
