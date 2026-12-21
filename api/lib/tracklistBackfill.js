// Fills in tracklists, previews and BPMs on records a Discogs collection
// import saved without them.
//
// The Discogs collection import saves each record from the collection list,
// which carries no tracklist, and stamps it `source: 'discogs_import'`. The
// record detail fetched the tracklist lazily the first time a record was
// opened, so a 700-record import had seven hundred records with nothing in the
// Tracks view, and no BPM for anything, until each one was opened by hand.
// 3,945 records across five accounts were in that state when this was written.
//
// This drains them from the import worker's cron, after the genre backfill,
// with the same rules that one keeps about Discogs quota:
// - only on a cron tick with no import locked;
// - one Discogs request per record, paced at least GAP_MS apart;
// - stop at the first 429, or once Discogs reports LOW_BUDGET or fewer left.
//
// Per record it does what a scan does after identification, minus the two
// lookups that would compete with live scanning: Deezer (previews and BPM)
// and the shared BPM cache, and fresh Deezer BPMs go back into that cache.
// Spotify is skipped. iTunes, where a scan gets most of its previews, has a
// limit of about twenty requests a minute per IP, so it runs as a SEPARATE,
// slower pass (backfillPreviews, below): the album lookup only, two requests a
// record, ITUNES_GAP_MS apart. Without it most backfilled tracks had no
// preview, and a preview is what the Tracks view measures a BPM from; the
// first run filled 2,326 tracks and found previews for 13% of them.
//
// The write (tracklist_backfill_apply, supabase/tracklist-backfill.sql) lands
// only while the record still has no tracklist, so it can never overwrite one
// the user's own device fetched in the meantime. It patches only what it adds:
// the tracklist, `source`, and a country, cover or images where the record had
// none. A release Discogs no longer has is stamped checked and left as it was.
import { authHeaders, releaseFromDiscogs } from './discogs.js';
import { enrichWithDeezer } from './deezer.js';
import { lookupBpms, storeBpms } from './bpm-cache.js';
import { itunesAlbumPreviews } from './itunes.js';

export const BATCH = 40;
export const GAP_MS = 2000;
export const LOW_BUDGET = 15;
const ENRICH_MS = 15_000;
const BASE = 'https://api.discogs.com';

const defaultSleep = (ms) => new Promise(r => setTimeout(r, ms));
const race = (p, ms, fallback) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);

// The saved track shape: recordFromRelease's whitelist (useCollection.js).
// A field missing here is a field that never reaches the record.
export function savedTrack(t) {
  return {
    position: t.position,
    title: t.title,
    artist: t.artist || null,
    duration: t.duration || null,
    bpm: t.bpm || null,
    bpmSource: t.bpmSource || null,
    bpmConfidence: t.bpmConfidence || null,
    key: t.key || null,
    previewUrl: t.previewUrl || null,
    hot: false,
  };
}

// Deezer first, then the shared cache: the same merge as a scan's
// buildRelease, without Spotify and iTunes (see the top of the file).
export function mergeBpms(tracks, deezer, cached) {
  return tracks.map((t, i) => {
    let out = { ...t };
    const dz = deezer?.[i];
    if (dz?.previewUrl && !out.previewUrl) out.previewUrl = dz.previewUrl;
    if (dz?.bpm != null) { out.bpm = dz.bpm; out.bpmSource = dz.bpmSource; }
    const c = cached?.[i];
    if (c?.bpm != null) {
      if (out.bpm == null) {
        out = { ...out, bpm: c.bpm, bpmSource: `cache:${c.source}`, bpmConfidence: c.confidence };
      } else {
        out.bpmConfidence = Math.abs(out.bpm - c.bpm) <= Math.max(out.bpm, c.bpm) * 0.02 ? 'high' : 'low';
      }
    }
    return out;
  });
}

async function enrichTracks(tracks, artist) {
  const [deezer, cached] = await race(Promise.all([
    enrichWithDeezer(tracks, artist).catch(() => null),
    lookupBpms(artist, tracks).catch(() => null),
  ]), ENRICH_MS, [null, null]);
  const merged = mergeBpms(tracks, deezer, cached);
  const fresh = merged.filter(t => t.bpm != null && t.bpmSource && !t.bpmSource.startsWith('cache'))
    .map(t => ({ artist: t.artist || artist, title: t.title, duration: t.duration, bpm: t.bpm, source: t.bpmSource, confidence: t.bpmConfidence || 'medium' }));
  if (fresh.length) await race(storeBpms(fresh).catch(() => null), 2000, null);
  return merged;
}

export async function backfillTracklists(db, {
  deadline = Date.now() + 120_000,
  max = BATCH,
  fetchImpl = fetch,
  sleep = defaultSleep,
  headers = null,
  enrich = enrichTracks,
} = {}) {
  const { data: rows, error } = await db.rpc('tracklist_backfill_batch', { p_limit: max });
  if (error) return { ran: false, reason: 'unavailable', filled: 0, gone: 0 };
  if (!rows?.length) return { ran: true, reason: 'done', filled: 0, gone: 0 };

  const hdrs = headers || authHeaders();
  let filled = 0, gone = 0, stop = null, lastCall = 0;

  for (const row of rows) {
    if (Date.now() > deadline - 20_000) { stop = 'deadline'; break; }
    const id = String(row.discogs_id || '');
    let patch = null, remaining = NaN;

    if (!/^\d+$/.test(id)) {
      patch = { tracklist: [] };                          // nothing will ever answer
    } else {
      const wait = lastCall + GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastCall = Date.now();
      let res = null;
      try {
        res = await fetchImpl(`${BASE}/releases/${id}`, { headers: hdrs, signal: AbortSignal.timeout(6000) });
      } catch { /* timeout or network: another tick */ }
      if (res) {
        remaining = Number(res.headers?.get?.('x-discogs-ratelimit-remaining'));
        if (res.status === 429) { stop = 'ratelimited'; break; }
        if (res.status === 404) patch = { tracklist: [] };
        else if (res.ok) {
          const doc = await res.json().catch(() => null);
          if (doc) {
            const rel = releaseFromDiscogs(doc);
            const tracks = rel.tracklist.length ? await enrich(rel.tracklist, rel.artist || row.artist || '') : [];
            patch = {
              tracklist: tracks.map(savedTrack),
              country: rel.country || null,
              coverUrl: rel.coverUrl || null,
              images: rel.images || [],
            };
          }
        }
      }
    }

    if (patch) {
      const { data: applied } = await db.rpc('tracklist_backfill_apply', { p_id: row.id, p_patch: patch });
      if (applied) { if (patch.tracklist.length) filled++; else gone++; }
    }
    if (Number.isFinite(remaining) && remaining <= LOW_BUDGET) { stop = 'low-budget'; break; }
  }
  return { ran: true, reason: stop || 'batch', filled, gone, batch: rows.length };
}

// ---- The iTunes preview pass ------------------------------------------------

export const ITUNES_BATCH = 12;
export const ITUNES_GAP_MS = 7000;   // about 8.5 a minute: under half of iTunes' limit, the rest for live scans

// Records the tracklist pass filled that still have tracks without a preview,
// and no previous iTunes check. Each gets the album path (two requests); the
// tracklist is written back only if nobody has changed it since it was read,
// and the record is stamped itunesCheckedAt either way.
export async function backfillPreviews(db, {
  deadline = Date.now() + 100_000,
  max = ITUNES_BATCH,
  sleep = defaultSleep,
  album = itunesAlbumPreviews,
} = {}) {
  const { data: rows, error } = await db.rpc('itunes_backfill_batch', { p_limit: max });
  if (error) return { ran: false, reason: 'unavailable', filled: 0, tracks: 0 };
  if (!rows?.length) return { ran: true, reason: 'done', filled: 0, tracks: 0 };

  let filled = 0, tracks = 0, stop = null, lastCall = 0;
  for (const row of rows) {
    if (Date.now() > deadline - 2 * ITUNES_GAP_MS - 5000) { stop = 'deadline'; break; }
    const before = Array.isArray(row.tracklist) ? row.tracklist : [];
    const wait = lastCall + 2 * ITUNES_GAP_MS - Date.now();   // two requests a record
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const year = Number(row.year) || null;
    const after = await race(album(before, row.artist || '', { releaseYear: year, releaseTitle: row.title || '' }).catch(() => null), 8000, null);
    const gained = after ? after.filter((t, i) => t.previewUrl && !before[i]?.previewUrl).length : 0;
    const { data: applied } = await db.rpc('itunes_backfill_apply', {
      p_id: row.id, p_expected: before, p_tracklist: gained ? after.map(savedTrack).map((t, i) => ({ ...t, hot: !!before[i]?.hot })) : null,
    });
    if (applied && gained) { filled++; tracks += gained; }
  }
  return { ran: true, reason: stop || 'batch', filled, tracks, batch: rows.length };
}
