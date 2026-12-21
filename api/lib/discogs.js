const BASE = 'https://api.discogs.com';
const UA = 'VinylVault/1.0';

export function authHeaders() {
  const token = process.env.DISCOGS_PERSONAL_ACCESS_TOKEN;
  if (!token) throw new Error('DISCOGS_PERSONAL_ACCESS_TOKEN not configured');
  return {
    Authorization: `Discogs token=${token}`,
    'User-Agent': UA,
    Accept: 'application/json',
  };
}

// Per-request read timeout. Without this, a Discogs response that is slow but
// never errors (no 429, just hanging) blocks indefinitely -- the main cause of
// the "pulling release data" hang, since fetchWithRetry only retried on 429 and
// had no ceiling on a slow-but-200 response.
async function fetchWithRetry(url, opts, maxRetries = 3, timeoutMs = 6000) {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      // Timeout/abort: don't keep waiting -- on the last attempt surface it,
      // otherwise fall through to the backoff and retry.
      if (attempt === maxRetries) throw err;
      await new Promise(r => setTimeout(r, delay));
      delay *= 2;
      continue;
    }
    if (res.status !== 429 || attempt === maxRetries) return res;
    await new Promise(r => setTimeout(r, delay));
    delay *= 2;
  }
}

function parseDiscogsTitle(combined) {
  const idx = combined.indexOf(' - ');
  if (idx === -1) return { artist: '', recordTitle: combined };
  return { artist: combined.slice(0, idx), recordTitle: combined.slice(idx + 3) };
}

// Vinyl Vault is a vinyl-only app: every Discogs search is constrained to
// format=Vinyl so CD / cassette / file pressings are never returned (and never
// crowd real vinyl pressings out of the small per_page window).
// per_page is 5 for a SCAN, which fires many narrow interpretations of what the
// vision model read and merges them: a wide window there just lets one loose
// query crowd out the others. A MANUAL search is the opposite shape, one or two
// deliberate queries typed by a person, and 5 rows made an artist search look
// like the app only knew five records by them. Page size costs no extra request
// either way, so the only thing a bigger window spends is response size.
const SCAN_PER_PAGE = 5;
const MANUAL_PER_PAGE = 25;

function buildSearchUrl(params, perPage = SCAN_PER_PAGE) {
  return `${BASE}/database/search?${new URLSearchParams({ type: 'release', format: 'Vinyl', per_page: String(perPage), ...params })}`;
}

// The same product carries different barcode strings depending on where it was
// catalogued: a 12-digit UPC-A is the same code as the 13-digit EAN-13 with a
// leading zero, and contributors enter them either way (and often with the
// printed spacing). Search every equivalent form so a correct read is not lost
// to a formatting difference.
export function barcodeVariants(barcode) {
  const digits = String(barcode || '').replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return [];
  const out = new Set([digits]);
  if (digits.length === 12) out.add(`0${digits}`);            // UPC-A -> EAN-13
  if (digits.length === 13 && digits.startsWith('0')) out.add(digits.slice(1)); // EAN-13 -> UPC-A
  return [...out];
}

export async function searchDiscogs({ catalogNumber, barcode, artist, title, label, country, rawText, manual = false, meta = null }) {
  const headers = authHeaders();
  const perPage = manual ? MANUAL_PER_PAGE : SCAN_PER_PAGE;

  // Run search strategies in parallel. Vision sometimes misassigns fields
  // (e.g. track title read as label name), so image scans try multiple interpretations.
  // Manual searches (user-typed fields) use a smaller targeted set to preserve
  // Discogs rate-limit quota for the subsequent fetchDiscogsRelease detail fetch.
  const urls = new Set();

  // Barcode first: it identifies a single pressing outright, where a catalogue
  // number can be shared across repressings and territories. Digits only, and
  // long enough to be a real UPC/EAN, so a stray number never fires a search.
  const barcodeUrls = new Set();
  for (const variant of barcodeVariants(barcode)) {
    const u = buildSearchUrl({ barcode: variant }, perPage);
    urls.add(u);
    barcodeUrls.add(u);
  }

  if (catalogNumber) {
    // Broad catno-only search (may return false collisions from other labels)
    urls.add(buildSearchUrl({ catno: catalogNumber }, perPage));
    // Normalised variants: strip/replace separators so "PM012" finds "PM-012"
    const stripped = catalogNumber.replace(/[\s\-\.]/g, '');
    const dashed = catalogNumber.replace(/[\s\.]/g, '-');
    for (const variant of new Set([stripped, dashed])) {
      if (variant !== catalogNumber) {
        urls.add(buildSearchUrl({ catno: variant }, perPage));
      }
    }
    // Combined catno + artist: much more targeted, avoids cross-label collisions
    if (artist) {
      urls.add(buildSearchUrl({ catno: catalogNumber, artist }, perPage));
    }
  }
  if (artist && title) {
    // Country narrows a targeted search to the pressing in the user's hands:
    // the difference between a UK and a German press of the same record is
    // often every field except this one. It is never added to the fuzzy
    // fallback below, which exists precisely for when the targeted search is
    // too narrow to match anything.
    urls.add(buildSearchUrl({ artist, release_title: title, ...(country ? { country } : {}) }, perPage));
  }
  // Loose fallbacks: only needed for image scans where Vision may misidentify fields.
  // Skip for manual searches -- the user typed explicit values, so field confusion
  // doesn't apply, and the extra requests needlessly eat rate-limit quota.
  if (!manual) {
    if (title) {
      urls.add(buildSearchUrl({ release_title: title }, perPage));
    }
    // One field is a legitimate search. Somebody with a sleeve in their hand
    // often has the artist and nothing else, and a targeted artist query is a
    // far better answer than the fuzzy fallback that was carrying it alone.
    if (artist && !title) {
      urls.add(buildSearchUrl({ artist, ...(country ? { country } : {}) }, perPage));
    }
    if (label && !title) {
      urls.add(buildSearchUrl({ label }, perPage));
    }
    if (label && title) {
      urls.add(buildSearchUrl({ label, release_title: title }, perPage));
    }
    if (artist && title && artist !== label) {
      // Treat Vision's "artist" as a label — catches label/artist/title confusion
      urls.add(buildSearchUrl({ label: artist, release_title: title }, perPage));
    }
    // Mine rawText for catno-like patterns as independent catno searches, but only
    // when no structured catalogue number was read -- a confident structured catno
    // (plus its variants above) already covers that case, and dense OCR text can
    // otherwise yield a dozen-plus false catno tokens (publisher codes, years),
    // each firing its own Discogs query and tripping the rate limiter. Cap the
    // remaining candidates so the request fan-out stays small.
    if (rawText && !catalogNumber) {
      const catnoPattern = /\b([A-Z]{1,5}[\s\-]?\d{2,4}[A-Z]?)\b/g;
      const rawCatnos = [...new Set([...rawText.matchAll(catnoPattern)].map(m => m[1]))].slice(0, 3);
      for (const c of rawCatnos) {
        urls.add(buildSearchUrl({ catno: c }, perPage));
        const stripped = c.replace(/[\s\-]/g, '');
        if (stripped !== c) {
          urls.add(buildSearchUrl({ catno: stripped }, perPage));
        }
      }
    }
  }

  // Fuzzy: for image scans, rawText is the verbatim OCR -- more reliable than
  // reassembled fields Vision may have misidentified. Trim to 80 chars to keep
  // the query focused. For manual searches, fall back to joined fields only when
  // no catno is present (catno searches already cover the targeted case).
  const fuzzyQ = (rawText ? rawText.slice(0, 80).trim() : '') || [artist, title, label].filter(Boolean).join(' ');
  let fuzzyUrl = null;
  if (fuzzyQ && (!manual || !catalogNumber)) {
    fuzzyUrl = buildSearchUrl({ q: fuzzyQ }, perPage);
    urls.add(fuzzyUrl);
  }

  // Title-keyword fallback: only for image scans where artist field may be unreliable.
  if (!manual && title && (!artist || artist === label)) {
    urls.add(buildSearchUrl({ q: title }, perPage));
  }

  // 5s timeout + 1 retry for search: Discogs responses regularly arrive in the
  // 3-5s range, so 3s was cutting off valid responses. 5s keeps failure fast
  // while catching the long tail. Worst case per URL: 5+1+5 = 11s, but all
  // URLs run in parallel so the batch ceiling stays ~11s.
  const urlList = [...urls];

  // Report the rate-limit state to the caller. Discogs sends the remaining
  // budget on every response, and a 429 has to reach the caller as a rate
  // limit: flattened into an empty result it is indistinguishable from "no
  // such record", which is how a file import came to save a draft for every
  // row after the limiter tripped.
  const noteLimits = (res) => {
    if (!meta || !res) return;
    if (res.status === 429) meta.rateLimited = true;
    const left = res.headers?.get?.('X-Discogs-Ratelimit-Remaining');
    const n = left == null || left === '' ? NaN : parseInt(left, 10);
    if (!Number.isNaN(n)) {
      meta.remaining = meta.remaining == null ? n : Math.min(meta.remaining, n);
    }
  };

  const runUrls = (list) => Promise.all(
    list.map(async url => {
      // Counted before the call so a thrown request still shows up: the
      // importer paces itself on what a lookup actually spent, and an
      // uncounted request is one the pacing does not know it made.
      if (meta) meta.requests = (meta.requests || 0) + 1;
      try {
        const res = await fetchWithRetry(url, { headers }, 1, 5000);
        noteLimits(res);
        if (!res.ok) return { url, rows: [] };
        const data = await res.json();
        return { url, rows: data.results || [] };
      } catch {
        return { url, rows: [] };
      }
    })
  );

  // The fuzzy free-text query is a fallback, not a parallel strategy. Fired
  // alongside the targeted search it doubled the cost of every manual lookup,
  // and the file import does one lookup per row: at two requests a row it spent
  // the whole 60-per-minute Discogs budget in about thirty rows and drafted the
  // rest of the file. Hold it back until the targeted searches come up empty.
  const deferFuzzy = manual && fuzzyUrl && urlList.length > 1;
  const firstPass = deferFuzzy ? urlList.filter(u => u !== fuzzyUrl) : urlList;
  let batches = await runUrls(firstPass);
  if (deferFuzzy && !batches.some(b => b.rows.length)) {
    batches = batches.concat(await runUrls([fuzzyUrl]));
  }

  // Which releases came back from a barcode query. A barcode search is exact:
  // a misread digit returns nothing rather than the wrong record, so a hit here
  // is the highest-confidence signal available and scoring leans on it.
  const barcodeHitIds = new Set();
  for (const b of batches) {
    if (barcodeUrls.has(b.url)) for (const r of b.rows) barcodeHitIds.add(r.id);
  }

  // Merge and deduplicate — earlier strategies (catNo first) win on ordering.
  // Safety net for the format=Vinyl query filter: drop anything whose format is
  // present and not vinyl (CD, Cassette, File...). Results with no format data
  // are kept -- Discogs almost always populates it, and dropping them risks
  // losing a valid vinyl pressing.
  const isVinyl = (r) => {
    const fmt = Array.isArray(r.format) ? r.format : (r.format ? [r.format] : []);
    return fmt.length === 0 || fmt.some(f => /vinyl/i.test(f));
  };
  const seen = new Set();
  const merged = [];
  for (const batch of batches) {
    for (const r of batch.rows) {
      if (!seen.has(r.id) && isVinyl(r)) {
        seen.add(r.id);
        merged.push(r);
      }
    }
  }

  // Slice to 15: broad catno searches can return up to 5 wrong-label collisions,
  // which would crowd out correct releases from targeted searches if we sliced to 5.
  return merged.slice(0, manual ? 40 : 15).map(r => {
    const { artist: a, recordTitle } = parseDiscogsTitle(r.title || '');
    return {
      id: String(r.id),
      masterId: r.master_id ? String(r.master_id) : null,
      artist: a,
      recordTitle,
      label: Array.isArray(r.label) ? r.label[0] : (r.label || null),
      catalogNumber: r.catno || null,
      year: r.year ? parseInt(r.year, 10) : null,
      country: r.country || null,
      format: Array.isArray(r.format) ? r.format.join(', ') : (r.format || null),
      coverUrl: r.cover_image || null,
      // A search result carries genre and style already. File imports save
      // straight from a match, and dropping these left every imported record
      // with no genres at all, so the Range badges could not see them.
      genres: [...(Array.isArray(r.genre) ? r.genre : []), ...(Array.isArray(r.style) ? r.style : [])],
      viaBarcode: barcodeHitIds.has(r.id) || undefined,
    };
  });
}

// Per-track artists exist on compilations, where the release artist is only
// "Various". Keeping them is what lets the tracklist say who each song is
// actually by, and it is also the name the preview and BPM lookups need:
// searching "Various - Song Title" matches nothing.
//
// Discogs disambiguates same-named artists with a trailing "(2)", which is
// catalogue bookkeeping rather than part of the name, so it is stripped the
// same way the release artist is.
export function trackArtist(track) {
  const names = (track?.artists || [])
    .map(a => (a?.name || '').replace(/\s*\(\d+\)$/, '').trim())
    .filter(Boolean);
  return names.length ? names.join(', ') : null;
}

export async function fetchDiscogsRelease(id) {
  const headers = authHeaders();
  // 1 retry, 4s timeout: keeps the "pulling data" screen fast even if Discogs
  // is slow. The search fan-out already used most quota, so stay conservative.
  const res = await fetchWithRetry(`${BASE}/releases/${id}`, { headers }, 1, 4000);
  if (!res.ok) throw new Error(`Discogs release fetch ${res.status}`);

  return releaseFromDiscogs(await res.json());
}

// The release document Discogs sends, in the shape the app uses. Shared by the
// scan's fetch above and the tracklist backfill, which makes its own request
// so it can read the rate-limit headers.
export function releaseFromDiscogs(r) {
  const artistName = (r.artists || [])
    .map(a => a.name.replace(/\s*\(\d+\)$/, '').trim())
    .join(', ');

  const label = r.labels?.[0]?.name || null;
  const catalogNumber = r.labels?.[0]?.catno || null;

  const tracklist = (r.tracklist || [])
    .filter(t => !t.type_ || t.type_ === 'track')
    .map(t => ({
      position: t.position || '',
      title: t.title || '',
      duration: t.duration || null,
      artist: trackArtist(t),
    }));

  const images = (r.images || []).map(img => img.uri).filter(Boolean);
  const primaryImage = r.images?.find(img => img.type === 'primary')?.uri || images[0] || null;

  return {
    id: String(r.id),
    masterId: r.master_id ? String(r.master_id) : null,
    artist: artistName,
    title: r.title || '',
    label,
    catalogNumber,
    year: r.year || null,
    country: r.country || null,
    format: (r.formats || []).map(f => f.name).join(', ') || null,
    // Kept separate from `format` because the descriptions are what carry the
    // shape ("LP", "7\"", "2 x Vinyl"), and Trace prices shipping off the
    // packed weight that shape implies. recordFromRelease whitelists track and
    // record fields, so this is additive and never reaches a saved record.
    formatDescriptions: (r.formats || []).flatMap(f => f.descriptions || []),
    genres: [...(r.genres || []), ...(r.styles || [])],
    topGenres: r.genres || [],
    tracklist,
    coverUrl: primaryImage,
    images,
  };
}

// Discogs suggestion keys -> the short grade codes the app stores in
// mediaCondition (CONDITION_GRADES in the UI).
const SUGGESTION_GRADES = [
  ['Mint (M)', 'M'],
  ['Near Mint (NM or M-)', 'NM'],
  ['Very Good Plus (VG+)', 'VG+'],
  ['Very Good (VG)', 'VG'],
  ['Good Plus (G+)', 'G+'],
  ['Good (G)', 'G'],
  ['Fair (F)', 'F'],
  ['Poor (P)', 'P'],
];

// How many pressings of this record exist, and in which countries.
//
// Answers the question the handoff doc calls "which press is which" with the
// only data Discogs permits us to hold: the versions list off the master. A
// release with no master has exactly one known pressing, which is itself, and
// that is a useful answer rather than a missing one.
export async function fetchMasterVersions(masterId) {
  if (!masterId) return null;
  const headers = authHeaders();
  const res = await fetchWithRetry(
    `${BASE}/masters/${masterId}/versions?per_page=100&sort=released&sort_order=asc`,
    { headers }, 1, 6000,
  );
  if (!res || !res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data) return null;

  const versions = (data.versions || []).map(v => ({
    id: String(v.id),
    year: v.released || null,
    country: v.country || null,
    label: v.label || null,
    catNo: v.catno || null,
    format: v.format || null,
  }));

  const byCountry = {};
  for (const v of versions) {
    const c = v.country || 'Unknown';
    byCountry[c] = (byCountry[c] || 0) + 1;
  }

  return {
    total: data.pagination?.items ?? versions.length,
    listed: versions.length,
    versions,
    byCountry: Object.entries(byCountry).sort((a, b) => b[1] - a[1]).map(([country, n]) => ({ country, n })),
  };
}

export async function fetchDiscogsPrice(releaseId) {
  const headers = authHeaders();

  // Three layers, so something always comes back:
  //   1. price_suggestions/{id} -- Discogs' own per-condition price estimates,
  //      derived from real sales history. Needs the token's account to have
  //      marketplace seller settings enabled, and the release to have sold.
  //   2. marketplace/stats/{id} -- live listing count + lowest active price.
  //   3. releases/{id}          -- lowest_price/num_for_sale fallback when the
  //      stats endpoint itself fails.
  const [suggestRes, statsRes] = await Promise.all([
    fetchWithRetry(`${BASE}/marketplace/price_suggestions/${releaseId}`, { headers }),
    fetchWithRetry(`${BASE}/marketplace/stats/${releaseId}`, { headers }),
  ]);

  // Layer 1: per-condition ladder, ordered best grade first.
  const conditions = [];
  let currency = null;
  let suggestionsStatus = 'error';
  if (suggestRes && suggestRes.ok) {
    const suggestions = await suggestRes.json().catch(() => null);
    for (const [key, grade] of SUGGESTION_GRADES) {
      const val = suggestions?.[key]?.value;
      if (typeof val !== 'number' || val <= 0) continue;
      conditions.push({ grade, value: Math.round(val * 100) / 100 });
      if (!currency && suggestions[key].currency) currency = suggestions[key].currency;
    }
    suggestionsStatus = conditions.length ? 'ok' : 'empty';
  } else if (suggestRes) {
    // 401/403/404: token account lacks seller settings, or no sales history.
    suggestionsStatus = `http_${suggestRes.status}`;
    console.log(`[price] price_suggestions ${suggestRes.status} for release ${releaseId}`);
  }

  // Layer 2: floor price + listing count.
  let totalListings = 0;
  let floor = null;
  let statsOk = false;
  if (statsRes && statsRes.ok) {
    const stats = await statsRes.json().catch(() => null);
    if (stats) {
      statsOk = true;
      totalListings = stats.num_for_sale || 0;
      if (stats.lowest_price?.value != null) {
        floor = {
          value: Math.round(stats.lowest_price.value * 100) / 100,
          currency: stats.lowest_price.currency || currency || 'USD',
        };
      }
    }
  }

  // Layer 3: the release document carries the same floor data; use it only
  // when the stats endpoint failed outright.
  if (!statsOk) {
    try {
      const relRes = await fetchWithRetry(`${BASE}/releases/${releaseId}`, { headers }, 1, 5000);
      if (relRes && relRes.ok) {
        const rel = await relRes.json();
        totalListings = rel.num_for_sale || 0;
        if (rel.lowest_price != null && rel.lowest_price > 0) {
          floor = {
            value: Math.round(rel.lowest_price * 100) / 100,
            currency: currency || 'USD',
          };
        }
      }
    } catch { /* keep whatever we have */ }
  }

  if (!conditions.length && !floor && !totalListings) return null;

  return {
    currency: currency || floor?.currency || 'USD',
    conditions,
    suggestionsStatus,
    floor,
    totalListings,
    checkedAt: Date.now(),
  };
}
