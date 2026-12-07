// Which model should read a record photo? Runs the scan's own image prompt
// (PROMPT in api/lib/vision.js) over 50 real phone photos users took of
// records they then confirmed against Discogs, on each candidate model, and
// grades what comes back against the record they confirmed.
//
//   ANTHROPIC_API_KEY=... node scripts/vision-eval/run.mjs [--models a,b] [--limit n]
//
// The photos are fetched from the public covers bucket on first run and kept
// in scripts/vision-eval/.img (git-ignored: they are users' photos).
// Results land in scripts/vision-eval/results/<stamp>.json and a summary
// prints at the end. This spends real money: roughly $2 for all five models.
//
// What it measures is the IMAGE path (identifyFromImage). Production reads
// most photos through Google OCR first and sends the text to the same model,
// so this is the harder of the two jobs and the fairer test of the model.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROMPT } from '../../api/lib/vision.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const BUCKET = 'https://pgfpgyspyloxamknxpbp.supabase.co/storage/v1/object/public/covers/';

// Price per million tokens, input / output (Anthropic list price).
// thinking: what each model is sent to keep it to a plain read, as the
// production call does. The 5.x models think by default, and each turns it
// off differently: Haiku 5.5 takes disabled, Sonnet 5.5 between_tools,
// Opus 5.5 cannot turn it off at all, so it runs at low effort.
const MODELS = {
  'claude-sonnet-4-6': { inp: 3.0, out: 15.0, extra: {} },
  'claude-haiku-4-5': { inp: 1.0, out: 5.0, extra: {} },
  'claude-haiku-5-5': { inp: 0.10, out: 0.50, extra: { thinking: { type: 'disabled' } } },
  'claude-sonnet-5-5': { inp: 2.0, out: 10.0, extra: { thinking: { type: 'between_tools' } } },
  'claude-opus-5-5': { inp: 4.0, out: 20.0, extra: { output_config: { effort: 'low' } } },
};

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const models = (opt('--models') || Object.keys(MODELS).join(',')).split(',');
const limit = Number(opt('--limit') || 50);
const key = process.env.ANTHROPIC_API_KEY;
if (!key) { console.error('Set ANTHROPIC_API_KEY.'); process.exit(1); }
for (const m of models) if (!MODELS[m]) { console.error(`Unknown model ${m}`); process.exit(1); }

const set = JSON.parse(fs.readFileSync(path.join(here, 'set.json'), 'utf8')).slice(0, limit)
  .map(([did, artist, title, catno, photo]) => ({ did, artist, title, catno, photo }));

// ---- photos ------------------------------------------------------------
const imgDir = path.join(here, '.img');
fs.mkdirSync(imgDir, { recursive: true });
async function photo(r) {
  const p = path.join(imgDir, `${r.did}.jpg`);
  if (!fs.existsSync(p)) {
    const res = await fetch(BUCKET + r.photo);
    if (!res.ok) throw new Error(`photo ${r.did}: ${res.status}`);
    fs.writeFileSync(p, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(p).toString('base64');
}

// ---- grading -----------------------------------------------------------
// Loose on purpose: the next step is a Discogs search, which forgives case,
// accents, "The", an "EP" suffix and Discogs' own "(2)" disambiguators.
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(\d+\)/g, ' ').replace(/\b(the|ep|lp|vol|volume)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (s) => new Set(norm(s).split(' ').filter(Boolean));
function close(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // containment only for names long enough not to match by accident ("a")
  if (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x))) return true;
  const A = tokens(a), B = tokens(b);
  const both = [...A].filter((t) => B.has(t)).length;
  return both / Math.min(A.size, B.size) >= 0.6;
}
const tight = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function grade(truth, got) {
  if (!got) return { artist: false, title: false, catno: false, found: false };
  const various = /^various/i.test(truth.artist);
  const artist = various ? /various|v\/?a\b|^$/i.test(got.artist || '') || !got.artist : close(truth.artist, got.artist);
  const title = close(truth.title, got.title);
  const catno = !!got.catalogNumber && tight(got.catalogNumber) === tight(truth.catno);
  // "found": what production would land on. A catalogue number alone finds
  // the release; so do artist and title together.
  return { artist, title, catno, found: catno || (artist && title) };
}

// ---- calls -------------------------------------------------------------
async function call(model, image) {
  const body = {
    model, max_tokens: 1200, ...MODELS[model].extra,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
      { type: 'text', text: PROMPT },
    ] }],
  };
  for (let attempt = 0; ; attempt++) {
    const t0 = Date.now();
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    const ms = Date.now() - t0;
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
      continue;
    }
    const data = await res.json();
    if (!res.ok) return { ms, error: `${res.status} ${data?.error?.message || ''}`.trim() };
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    let parsed = null;
    try { parsed = JSON.parse(text.replace(/^```(json)?\s*/i, '').replace(/```\s*$/, '').trim()); } catch { /* graded as a miss */ }
    const u = data.usage || {};
    const cost = ((u.input_tokens || 0) * MODELS[model].inp + (u.output_tokens || 0) * MODELS[model].out) / 1e6;
    return { ms, stop: data.stop_reason, usage: u, cost, parsed, raw: parsed ? undefined : text.slice(0, 400) };
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const images = await pool(set, 6, photo);
const results = {};
for (const model of models) {
  process.stdout.write(`${model} `);
  results[model] = await pool(set, 4, async (r, k) => {
    const res = await call(model, images[k]);
    process.stdout.write(res.error ? 'x' : '.');
    return { did: r.did, ...res, grade: grade(r, res.parsed) };
  });
  process.stdout.write('\n');
}

fs.mkdirSync(path.join(here, 'results'), { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
fs.writeFileSync(path.join(here, 'results', `${stamp}.json`), JSON.stringify({ set, results }, null, 2));

const pct = (n) => `${Math.round((n / set.length) * 100)}%`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
console.log('\nmodel               found  artist  title  catno  errors  $/scan    $/1000  median s');
for (const model of models) {
  const rs = results[model];
  const c = (k) => rs.filter((r) => r.grade[k]).length;
  const spend = rs.reduce((a, r) => a + (r.cost || 0), 0);
  const errs = rs.filter((r) => r.error || !r.parsed).length;
  console.log(
    model.padEnd(20) + pct(c('found')).padStart(5) + pct(c('artist')).padStart(8) + pct(c('title')).padStart(7)
    + pct(c('catno')).padStart(7) + String(errs).padStart(8) + `$${(spend / set.length).toFixed(5)}`.padStart(10)
    + `$${((spend / set.length) * 1000).toFixed(2)}`.padStart(9) + (median(rs.map((r) => r.ms)) / 1000).toFixed(1).padStart(10),
  );
}
// Where the models disagree is where the choice is made: list every record
// some model found and another did not.
console.log('\nrecords the models split on:');
set.forEach((r, k) => {
  const marks = models.map((m) => (results[m][k].grade.found ? 'Y' : '-'));
  if (new Set(marks).size > 1) console.log(`  ${marks.join(' ')}  ${r.artist} - ${r.title} (${r.catno})`);
});
console.log(`  columns: ${models.join(', ')}`);
console.log(`\nwritten: scripts/vision-eval/results/${stamp}.json`);
