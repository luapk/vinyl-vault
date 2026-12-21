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
