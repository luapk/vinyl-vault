# Found Sound (repo: vinyl-vault)

**The product is called Found Sound.** It was renamed from Vinyl Vault, and the
rename is deliberately skin-deep: every user-facing mention reads `APP_NAME`
from `src/lib/brand.js`, while everything behind the scenes keeps its original
name on purpose.

Still called vinyl-vault, and staying that way: the repo, the Vercel project,
the `vinyl-vault-teal.vercel.app` domain, the Supabase tables, the service
worker cache names, and the `vinylvault_*` localStorage keys. Renaming a
storage key orphans the cache on every device that already holds one, and
nobody sees any of these. Do not "finish the rename" by touching them.

The logo comes in three lockups. The HORIZONTAL one is a keyline lozenge
holding the wordmark, with the subline ("YOUR VINYL, SORTED") set beneath it.
The STACKED one (`public/logo-block-*.svg`, `BLOCK` in `src/lib/brand.js`) is
FOUND over SOUND inside a rounded keyline. The SCRIPT one now carries the app
header and the three big screens; see below. `BLOCK` is currently unused and
kept for the reasoning it carries.

Stacking works because of a property of the name: FOUND and SOUND are five
letters each differing only in the first, so at matched cap height they are
2605.5 and 2644.2 units wide, 2.5% apart. The horizontal mark is 3.90:1 and
the full stamp 2.77:1; the block is 1.33:1. In the header that turns 132.5px
of a 360px top bar into 64px, which is what stopped the nav row scrolling
sideways. The 2.5% is resolved by scaling FOUND up so the edges sit flush,
costing about 1px of cap height in 40: a flush edge reads as deliberate where
a 2.5% rag reads as a mistake. Header height is 48px, chosen on cap height
rather than box height, which puts the words at 14.3px against the horizontal
mark's 15.8px at 34px: smaller per line, but two lines carry the name.

**Every logo file in `public/` is generated.** `logo-stamp-*`, `logo-mark-*`
and `logo-block-*` come from `brand/stamp.py` and `brand/stacked.py`, from the
potrace traces in `brand/traces/`. `logo-script-*` comes from `brand/v2/`,
which is a separate toolchain over separate artwork. Do not hand-edit one: the
next run overwrites it. Both scripts are deterministic and
reproduce all nine files byte for byte, which is the check to run after
touching anything in `brand/`. The original artwork the traces came from is
NOT in the repo, so those two trace files are the source of truth for the
letterforms. See `brand/README.md`. The subline justifies to the lozenge's own
measure where the string is long enough to do that at a readable setting, and
is centred at a capped 0.42em tracking where it is not. Uppercase stops reading
as a phrase past roughly that, and a short subline justified to this measure
needs over 1em to reach the edges. `public/logo-stamp-{acid,white,black}.svg` is the
full lockup; `public/logo-mark-*.svg` is the same stamp without the subline,
for anywhere too small to read it. The app header is exactly that case: the
stamp's subline is mush at 34px and only sharpens from 48 on a 2x screen or
56 on a 1x one, so the header carries the MARK and no subline at all.

**There is a second lockup, and it is size-gated.** `SCRIPT`
(`public/logo-script-{black,white}.svg`, traced in `brand/v2/`) is a drawn
script, and it carries the three big screens: the splash, the pricing landing
and the auth screen. It is ONE colour on purpose. The artwork is a sticker
(black ground, acid keyline, acid letters, cream bevel) and the single-ink
version keeps that structure by carrying no ground at all, so whatever is
behind it shows through between the keyline and the letters. That is what lets
two files cover all three grounds: black on acid, black on paper, white on ink.

Its floor is about **110px wide at 1x**, where the bevel falls under a pixel.
The header runs it at 84 and leans on device pixel ratio: on a 2x phone, which
is almost all of them, 84 is clean, and even 62 reads. An earlier note here
said it was unreadable at 61px and that the header would keep `BLOCK` forever.
That was measured on the FIRST trace, which flattened the artwork's layers and
so merged its own overlapping strokes. The retraced version holds its counters
and the claim no longer stands.

Size it on HEIGHT, not width: it is 1.36:1 where the horizontal `STAMP` is
2.77:1, so carrying an old width across doubles the vertical the logo eats.
Every call site was re-sized when it was swapped for exactly that reason.

**The header is the tight one, and the nav row is the constraint.** With a
real collection there are FOUR tabs, because Tracks appears only once records
exist. Nothing asserted the fit with four, so every check ran against an empty
account, saw three, and passed: the shipped block header was in fact
overflowing by 24px at 360 and scrolling the nav sideways, which is the exact
failure the block was brought in to prevent. `stress/home.spec.mjs` now holds
the line at 360, 390, 430 and 768 with four tabs. The room for the script came
from the nav's own padding (`px-2`), not from shrinking the mark, and the test
asserts the logo is never taken below 84 to buy space.

One width still overflows and is deliberately not claimed: 320. 640 used to
as well, where the tab labels appeared and cost about 90px on their own; that
went with the selected-tab pill below.

**The selected tab is the Skip pill** (`ReelPill`'s look): a solid body, a
keyline in the page colour and a ring standing off it, acid in dark and ink
and white in light. On a phone the bar leaves it about 44px, so below `sm` it
folds to a coin with the icon alone; from `sm` it carries its name and the
icon in a disc, and the UNSELECTED tabs stay icon-only until `lg`. With all
four names showing beside the full pill the row scrolled at 768, which is what
the header specs caught. The ring and keyline are inset box-shadows, never an
`outline`: the nav row scrolls sideways, so anything drawn outside a button
is clipped top and bottom by it.

**The tagline lives in the home screen's eyebrow slot instead**, where
"New scan" used to be. That slot was labelling a screen you had already
navigated to, and the word NEW SCAN still does real work on the two buttons
that carry it (disambiguation and result). The home screen is the one
everybody lands on, so the line is read once on arrival at a size that can
hold it, rather than sitting over every screen in the app forever. It keeps
the eyebrow's own mono voice rather than the logo's Hanken setting: it is in
the app's eyebrow position, not under the lozenge, and borrowing the
lockup's typography outside the lockup is how a wordmark stops being one.

A live-text subline under the mark was built and measured before this, and
it worked (8px at 0.34em tracking, which is what puts it flush with the
lozenge's 132.5px measure; the artwork's 0.42em is a cap, not a target, and
overshoots by 10px at that size). It is in the git history if it is ever
wanted back. Note the trap if so: letter-spacing leaves a trailing space
after the last letter, so a centred line needs a `text-indent` of **half**
the tracking to put the glyphs back on centre. This used to say an equal
indent; that over-corrects by the other half, measured at 1.9px to the right
on the splash before it was halved.

**The splash carries the tagline under the lockup**, in the eyebrow's mono
voice rather than the logo's Hanken setting, for the same reason the home
eyebrow does: it is a line under the mark, not part of it. Two things there
are invisible in review and asserted by `stress/splash.spec.mjs` instead: the
half-tracking indent above, and the colour. Black on acid is darker than it
looks going the other way -- `rgba(8,8,12,0.55)` is only 4.28:1, under AA for
text this size, so it is 0.62 (5.49:1).

`STAMP` and `STAMP_MARK` in `src/lib/brand.js` hold the paths, and an `<img>`
cannot inherit `currentColor`, so the call site picks a colour rather than
theming it.

Every part is outlines, the subline included: it was converted from Hanken
Grotesk rather than set as live text, so the logo never waits on a webfont and
carries no font licence into a trademark filing.

The Vinyl Vault era `logo*.png` files and the interim `wordmark-*` files have
been deleted. One known cost: confirmation emails already delivered pointed at
`logo.png` (and later `wordmark-white.png`), so the image in that old mail is
now broken. Restoring either file from git history would fix it.

A vinyl record collection manager. Scan a record sleeve photo, identify it via AI + Discogs, and file it into crates. Syncs across devices via Supabase.

## Tech stack

- **Frontend**: React 18 + Vite, Tailwind CSS, Lucide + Phosphor icons
- **Backend**: Vercel serverless functions (`/api/*.js`)
- **Database**: Supabase (Postgres + Auth)
- **Deploy**: Vercel, production from `main` branch

## Development

```bash
npm install
npm run dev      # localhost:5173
npm run build    # production build
npm run lint     # eslint: correctness only (no-undef, unused vars, rules of hooks)
npm test         # unit tests (vitest)
npm run stress   # fault-injection E2E suite (Playwright; see stress/README.md)
npm run bench:barcode # 100-barcode on-device decode benchmark
npm run test:all # lint + unit + stress
```

### Stress suite
`stress/` contains the fault-injection E2E tests: the real app in a real
browser against a mock Supabase (`stress/mock-supabase.mjs`) that faithfully
models refresh-token rotation + reuse revocation. It covers the session
lifecycle (revoked sessions, unreachable auth server, sign-out always works),
the no-data-loss sync invariant under database faults, and the PWA + tab
concurrent-refresh race that guards the auth lock, account isolation on a
shared device, the smart-crate runs (which may only ever ADD crate names), the
file import under Discogs rate limiting (a 429 must never be saved as an
unmatched record) and the tier gate on it (a free account is offered the
upgrade and spends no Discogs quota, a Selector account still imports), and
the rule that a community profile can never become somebody's home page, the About route and its walkthrough carousel, the promo reel as a new visitor's first screen (and straight to sign-in after that), the wishlist and Trace rules (a pinned record
survives a reload with no wishlist tables on the database, a rate limit is
never shown as no match, and Trace spends no Discogs quota for a user who
cannot use it), the home screen's four ways in (all above the fold at
360x740, and the scan card's state rule absent on an empty collection), and
the badge suites (one card per suite, queued not stacked, and nothing replays
on reload), the Lab's crate dig (a small DOM window at any collection size,
keyboard and letter navigation, and a tap opening the record in view), the
collection carousel (the angled stack in the user's order, driven by the
arrows and keys, the page still scrolling around it, a tap opening the
record in view, and the intro once a visit; the cover flow on a phone on its
side and on desktop, and the cover's flight into the record detail), the splash clip order (an existing install still gets a new hero, the
rotation is random but never repeats a clip twice running, and a failed clip never leaves a broken image).
CI runs it on every push
(`.github/workflows/test.yml`). When touching auth, sync, or session code,
run `npm run stress` before shipping.

### Lint
`eslint.config.js` is deliberately narrow: it reports code that is **wrong**,
never code that is merely written differently. The rule that earns its keep is
`no-undef`. All the UI lives in one 7000-line file, Vite bundles an unbound
identifier without a murmur, and the unit tests never render most of it, so an
undefined variable used to reach the browser and show the crash screen there:
`userId` was passed to a hook inside a component that had no such variable, and
only the 12-minute stress suite caught it. `react-hooks/rules-of-hooks` is on
for the same reason. `react-hooks/exhaustive-deps` is off on purpose -- several
effects here deliberately omit dependencies (the auth deadlock guard, the badge
celebration delay), each with a comment saying why, and the rule would bury the
ones that matter. CI runs it on every push.

### Barcode scanning
The camera's Barcode mode decodes on-device from the live preview (no shutter,
no upload): `src/lib/barcodeScanner.js` uses the native `BarcodeDetector` where
it exists and otherwise a lazily-loaded ZXing WASM build, served from our own
origin (`public/zxing_reader.wasm`, not the library's default CDN). Reads are
checksum-validated (`src/lib/ean13.js`) before being sent, so a partial read is
dropped rather than looked up. The decoded number goes to `/api/scan` as
`{ barcode }`, which skips Claude entirely (though it counts as one of the free tier's scans) and does a single Discogs barcode
search. `npm run bench:barcode` renders 100 barcodes under camera-like
degradation and reports read rate and decode time.

### Tiers, and where they are enforced
`FEATURE_TIER` in `src/lib/pricing.js` is the single map of what each tier buys,
read by the client gates, the server gates and the pricing screen alike. A
feature absent from the map is free to everyone, on purpose: a gate should have
to be written down.

| Feature | Tier | Enforced |
| --- | --- | --- |
| Unlimited scans (free: `FREE_SCANS`, 50 a month, photo and barcode alike) | Selector | `api/scan.js`, server |
| Unlimited collection (free: `FREE_RECORDS`, 100 records) | Selector | `api/scan.js`, server |
| Bulk import (Discogs, CSV, pasted list) | Selector | `api/discogs-import.js` + `api/import-worker.js`, server |
| Wishlist tab | Selector | client only |
| Smart crates | Selector | `api/smart-crates.js`, server |
| BPM sorter (Tracks) | Resident | client only |
| Trace | Resident | `api/trace.js`, server |

- **Anything that spends money or third-party quota is gated on the server**,
  via `requireTier` (`api/lib/tier.js`). Hiding a button is not a gate: smart
  crates sends up to 2MB to Claude and asks for 8192 tokens back, and Trace
  spends three or four Discogs requests a hunt. The two client-only gates guard
  views over data the user already owns, so there is nothing to abuse.
- **`requireTier` fails CLOSED.** A profile it cannot read answers 503, not
  access. Failing open would make an unreachable database the cheapest way to
  use a paid feature. `userTier` / `userAllows` are the same check without an
  HTTP response to write to, for the import worker, which runs on a cron and
  has to judge the OWNER of a queued job with nobody to send a 402 to.
- **The import gate is on the queue, not on the button.** A file import is up
  to `IMPORT_ROW_CAP` Discogs lookups against the 60-a-minute budget shared
  with everyone's live scanning, so it is server-gated like anything else that
  spends quota. The interesting part is WHERE: a job row is inserted by the
  client straight into `import_jobs` under RLS, so gating only
  `/api/import-worker`'s on-demand kick would leave the queue open -- insert
  the row, skip the endpoint, and the cron spends the quota for you two
  minutes later. `import-worker` therefore checks the job's owner at claim
  time and marks a job it will not run `failed` with
  `error = 'bulkImport_requires_upgrade'`, which the client reads as an upsell
  rather than as a run that stopped. An owner whose profile cannot be read
  releases the lock and waits for the next tick: failing closed here means
  leaving the job queued, never destroying somebody's import.
- **The in-browser import loop is the one path that is client-gated only.** It
  is the fallback for a database where `supabase/import-jobs.sql` has not been
  run, and it spends quota through `/api/discogs-search`, which is unauthed and
  shared with free manual search -- so it cannot be gated there without
  breaking a free feature. It opens no hole that `discogs-search` does not
  already have (see the security rules), and it is reachable only by a client
  that has defeated its own gate.
- **The free tier has two limits, and both are totals.** `FREE_SCANS` counts
  EVERY scan: a photo of a sleeve or label and a barcode alike. Barcodes were
  exempt (they make no model call, and the card once sold them uncapped), and
  a free account catalogued 339 records with them in a week. A pick from
  results (`discogsId`) is not a scan, so it is not counted, but it IS refused
  once the collection holds `FREE_RECORDS`: a search by name builds its record
  through that pick, and without the collection limit search would be the new
  uncapped route. `/api/scan` answers 402 with `error` set to
  `scan_limit_reached` or `collection_limit_reached`, and the app shows
  `LimitCard` (`src/components/LimitCard.jsx`, picked in an audition over a
  bottom sheet with a meter and a full acid takeover): the About walkthrough
  card's shape with the crate on the acid disc, arms folded
  (`public/limit-arms.webp`, frame 70 of `splash.webp`). It names the limit,
  says when free scans come back (`scansBackOn`: the period end, or the first
  of next month once that has passed), says what is already there stays, and
  offers Upgrade (opens the plans, where the plan and founding price are
  chosen) or Not now. Light mode takes the walkthrough card's ink swap. A
  batch stops at the first 402. `stress/limits.spec.mjs` covers the card. Guarded by `api/__tests__/scan-limits.test.js`,
  which runs the real handler against a fake database: the stress suite stubs
  `/api/scan` and never reaches this code.
- **A lapsed subscriber is a free user, not an exempt one.** `tierAllows` takes
  `isActive` for that reason. The scan limit was once skipped unless the
  subscription was active, so cancelling granted unlimited scans: the one status
  that should have restricted a person was the one that let them through.
- **Do not put a claim on the pricing card that nothing checks**, and do not
  leave a gated feature advertised on the free card either. Label printing, CSV
  export and multi-device sync were all sold on Selector and none was ever
  enforced, which made two thirds of that tier things the free tier already
  had. "Discogs, CSV and text import" ran the same fault the other way round:
  it sat on the Digger card after the gate went in, which is a free tier
  promising something it no longer gets. `FREE_LABELS` is still exported and still unenforced; it is
  annotated as such and no copy claims it.
- Camelot key notation was removed from the product entirely. Track `key` may
  still arrive in scan data, but nothing displays it.

### The admin panel, and where its numbers come from
`src/components/AdminPanel.jsx` is three screens: Money, People, Features,
plus a Lab tab for experiments that are not in the app yet (see below).

- **The feature matrix edits the gate, not a copy of it.** `public.feature_tiers`
  holds one row per overridden feature and both the client gates
  (`useFeatureTiers` -> `setFeatureTierOverrides`) and the server gates
  (`requireTier` -> `refreshFeatureOverrides`, cached 60s) read it. It **layers
  over** `FEATURE_TIER` rather than replacing it, which is the direction that
  fails safe: a table that is empty, missing or unreachable leaves the product
  exactly as shipped, where replace-on-load would turn every paid feature free
  the first time the query fell over. `scanUnlimited` moves the scan cap in
  `api/scan.js` too, because the limit is derived from the same gate rather than
  a second table beside it. What it does NOT move is the pricing page's written
  copy, and the panel says so on screen.
- **Money is a ledger, not a projection.** `public.payments` takes one row per
  payment Stripe reports as collected, keyed on Stripe's own invoice or session
  id so a webhook redelivery updates the row instead of counting the money
  twice. "Committed / year" is a separate figure from "Taken", and is labelled
  as such: one is what live subscriptions are set to bill, the other is money
  that actually arrived. Both are integers in minor units all the way to the
  formatter.
- **AI spend is measured, not estimated.** `api/lib/aiUsage.js` books every
  Anthropic response with the token counts the API itself reported, prices it at
  the published rate and stores the cost as well as the tokens (rates change,
  and what a call cost on the day is not recoverable from a later rate card).
  The request context rides on an `AsyncLocalStorage` so `vision.js` does not
  need to know who is scanning, and rows are flushed once, awaited, at the end
  of the handler: an unawaited insert on a serverless function is a row that
  arrives only if the instance outlives the response. An **unknown model prices
  at the dearest rate in the table**, never zero, for the same reason an unknown
  origin gets the expensive shipping corridor.
- **Both ledgers are unreadable from the browser**: RLS on, no policy at all, so
  every anon and authenticated select returns nothing whatever PostgREST is
  asked for. The panel reads them through `admin_metrics()` and the extended
  `admin_list_users()`, definer functions that check `is_admin()` first. The
  record count comes from there too now, instead of the client selecting every
  row of `records` to count them.
- **The panel must not break on a database where the migration has not been
  run**, the same rule `admin_list_users` already followed: `admin_metrics()`
  answering nothing shows a banner naming the file to run, and the users list
  falls back to the old shape.

### The Lab
The admin panel's Lab tab holds experiments, each lazy-loaded so the panel
pays for none of them until opened. Three so far:

- **3D crate wall** (`CrateWall.jsx`, three.js, ~122KB gzipped): the whole
  collection as one wall of covers that stacks itself into crates.
- **Carousel B, the crate dig** (`CrateDig.jsx`, ~4KB gzipped, no 3D library): a 3D carousel.
  Records stand upright in a crate seen from slightly above; a swipe (or a
  pull toward you) tips the front record forward on its bottom edge, the next
  rises out of the crate flat to the camera, A to Z divider tabs stick up out
  of the stack, and resting on a record slides its disc out of the sleeve,
  spinning, in its own vinyl colour. Built load-first: CSS transforms on a
  window of about ten records whatever the collection size, a motion loop that
  writes transforms straight to those elements instead of re-rendering React,
  and only the record in view loading its cover at high priority. Geometry is
  in `src/lib/crateDigLayout.js` (unit-tested). Guarded by
  `stress/lab.spec.mjs`, including the trap it fell into once: with the
  pointer captured by the stage, a tap's lift-off reports the stage as its
  target, so the record under the finger has to be read at touch-down.
- **Carousel C, the angled stack** (`<CrateDig variant="iso">`): the same
  records in one long row seen from above and to one side, in a real CSS 3D
  scene, bending in a gentle arc (`ISO_ARC`, about 2.6 degrees a record) with
  the record in view at the apex. That record slides SIDEWAYS part way out of
  the row toward the camera side and lifts a touch, with no outline (it had
  an acid keyline, dropped: being pulled out and lit is what marks it);
  its neighbours part to open a gap, and the records in front of it step
  aside the other way. What building it taught, each now in a test:
  - **The pulled record stays PARALLEL to the row.** It first turned toward
    the camera, and a turned sleeve swept its edges through the records beside
    it. Legibility comes from turning the whole scene more face-on instead,
    and a test asserts no neighbour's edge can reach its plane at any point
    of a scrub.
  - **It slides sideways, toward the camera side.** Sliding UP left the record
    in front covering its lower half; sliding the other way tucked it behind.
  - **The records in front step aside.** Once the scene faces the camera, the
    one just in front otherwise covers the left of the chosen cover; the test
    holds them a full sleeve apart.
  - **The 3D scene wrapper takes `pointer-events: none`.** It is itself a plane
    in the scene and was swallowing taps on the middle of the pulled record.
  It is a variant of B rather than a copy, so the scrub, momentum, keys, A to
  Z and windowing are one code path (`isoPose` beside `cardPose` in
  `crateDigLayout.js`).
- **Both carousels are sticky on purpose**, because the first versions were
  too sensitive to land on the record you wanted. A drag goes through
  `detent()`: slow over each record and quick between them, measured from
  where the drag began so grabbing a moving stack never jumps it, with
  `DRAG_PER_RECORD` of finger travel a record. `flickTarget` treats a release
  under `FLICK_MIN` as no flick at all and never carries one more than
  `FLICK_MAX` records. The wheel moves exactly one record per mouse notch;
  a trackpad's small deltas add up to `TRACKPAD_STEP` a record, and steps are
  spaced so a momentum tail cannot spin the stack. Flick velocity is read off
  the RAW drag position, not the detented one, or the detent's own speed-up
  between records would read as a flick. Guarded by `stress/lab.spec.mjs`.
- **Carousel C opens with a deal, then a camera move** (`introCamera`,
  `dealIn`, `INTRO_MS` about 2.7s). It starts SIDE ON (`CAM_START`, ry -86),
  close and low, and the `DEAL_COUNT` (20) records nearest the camera drop
  into their slots one after another, `DEAL_STEP` 35ms apart with a small
  overshoot. Only then does it orbit round to rest at **45 degrees**
  (`CAM_REST`, ry -45; it rested at 32, more face-on, until the user picked
  this in an audition), the orbit leading and the zoom lagging so it reads as
  a camera rather than a scale-up, and the record in view sliding out as the
  camera arrives. `ISO_AHEAD` is 20 so there are twenty to deal; the window is
  still fixed whatever the collection size (`lab.spec.mjs` holds it at 24).
- **One stack, and it FLIPS.** Picked in a hands-on prototype over a scrub and
  a jog wheel. One swipe moves one record whatever its length, the same left
  or right; only a deliberately fast flick takes two (`FLIP_2`, 1.6px/ms) or
  three (`FLIP_3`), never more, and a short slow twitch is nothing
  (`FLIP_MIN`). While the finger is down the front record follows it, at most
  half a record (`FLIP_FOLLOW`), so the swipe feels held. Scrubbing was fiddly
  at 45 degrees, overshot easily, and going back was harder than going
  forward. In the collection a flip is a SIDEWAYS swipe: a vertical one still
  scrolls the page. A record flipped past slides, solid, off the left of the
  screen (`ISO_EXIT`) and flipping back slides it in again: there is no pile
  on the left and nothing is see-through (both were tried and read as
  clutter). `stress/collection-carousel.spec.mjs` swipes it both ways.
- **The collection's stack does not tilt with the phone at all.** The
  tilt (below) moved the camera as a hand moved and read as the stack
  wobbling; it is off in live mode and stays in the Lab only. Nothing scales
  or lifts on touch, and the Lab's tilt ignores readings while a pointer is
  down. Asserted by `collection-carousel.spec.mjs`.
- **The stack stands on glass.** Each cover carries the browser's own
  reflection (`-webkit-box-reflect`), only the strip nearest the glass
  (transparent to 72%, so the nearest 28%; alpha from `--refl`), set per frame so a lifted record's
  reflection drops away from it. NOT a second masked copy of the cover in the
  3D scene: that is what made records flicker on phones. Light mode has no
  grey anywhere: no sleeve shadow (`--iso-shadow` 0), the receding records
  fade into the page colour rather than black, and the floor is a pool of
  light brighter than the page (`--glass`). Firefox has no box-reflect and
  simply shows no reflection.
- **It settles on a spring timed in real seconds** (`SPRING_K`, `SPRING_DAMP`
  in `CrateDig.jsx`), slightly under-damped. It used to close 17% of the gap
  per frame, which settled twice as fast on a 120Hz phone as on a 60Hz one.
  A flick hands its own speed (read over the last 80ms of the drag) to the
  spring, so there is no hitch at release (the scrubbing carousels, not the
  flipping stack). Dragging past either end stretches with resistance
  (`rubber`, at most `RUBBER` records) and springs back. Any
  touch, key or wheel ends it at once; reduced motion never plays it. The
  disc waits for it to finish. The stage carries `data-intro` for the specs.
- **Carousel C turns with the phone, in the Lab only** (not in the
  collection: see above). Left-right tilt (`gamma`) away from
  however the phone was held when it opened becomes up to `TILT_RANGE` (12)
  degrees on the camera's `ry` (`tiltOffset`, a tanh so it eases out): left
  is more side on, right more face-on. Portrait only, re-levelled on
  returning to the page, eased per frame so sensor noise never shows, and
  off with reduced motion. It listens at once everywhere. **Do not gate it on
  `DeviceOrientationEvent.requestPermission` existing**: Chrome has that call
  too and never needs it, so gating on it left Android waiting for a tap it
  did not need. There is no on-screen prompt for it (a Tilt to turn pill was
  tried and dropped: people find tilt, and it cost 45px above the record
  details). iOS still has to be asked during a gesture, so the first
  `pointerup` on the stage calls `requestPermission` once, unless a reading
  has already arrived. It is pointerup and not pointerdown on purpose: to
  Safari a finger's pointerdown is not a user gesture, and the call fails.

**Carousel C graduated: it is now the collection carousel.** `VinylCarousel`
(`VinylVault.jsx`) renders `<CrateDig variant="iso" live>` as its stage and
keeps everything under it as it was: the record's details, its crates and
crate picker, Add to batch, the arrows and the dots. What `live` changes, and
why each one is load-bearing:

- **The order is the user's.** The records arrive sorted and filtered by the
  collection screen; `live` skips `digSort`, and with it the A to Z row, the
  divider tabs and the caption, which only mean anything in artist order.
- **The index belongs to the parent.** Its arrows, dots and window arrow keys
  move `carouselIdx`; the stack reports the record it lands on through
  `onIndexChange`. An incoming index equal to the last one REPORTED is an echo
  and is ignored, or the parent echoing every record a flick passes would
  stop the flick on the first. And only a DRAG reports each record it passes:
  any other move reports its target once, when it starts. Reporting the
  records a move slid past pulled the parent's index back behind its own
  arrows, so eight quick presses of next landed on the second record; the
  spec now presses quickly. A jump of more than 12 records is a cut, and a
  new list (sort, filter, search) lands on its index outright rather than
  sliding across from the old one.
- **The page still scrolls.** The stage takes sideways drags only, with
  `touch-action: pan-y`, so a vertical swipe on the stack scrolls the page;
  the vertical wheel scrolls the page too, and only a sideways trackpad swipe
  steps records. A cancelled pointer (the browser taking the swipe to scroll)
  is never a tap: it settles and opens nothing. In the Lab the stage still
  takes every direction.
- **The arrow keys are the window's**, not the stage's, or a focused stage
  would step twice. Enter on the stage still opens the record.
- **The intro plays once a visit**, not on every return to the Collection tab.
- **The record in view goes home when left alone.** The disc shows for a
  moment (`DISC_SHOW_MS`, 1.3s) and slides back into the sleeve, and after
  `SLOT_BACK_MS` (2s) untouched the record slots back into the row (the
  `pull` gain eases to 0). Any touch, key, wheel or arrow goes through
  `kick()`, which pulls the record in view out again. A disc spinning forever
  and a sleeve left hanging out read as stuck. Live only: the Lab keeps its
  disc out. Asserted by `collection-carousel.spec.mjs`.
- **The stack is 15% smaller than in the Lab.** At the Lab's size it stood
  about 100px taller than the flat carousel it replaced and pushed the arrows
  and dots below the fold on a phone. The record details also come up into
  the stage's empty floor (`marginBottom` of -0.12 of a sleeve, measured to
  clear the lowest a record reaches at full tilt), which is what puts the
  arrows back above the fold on a Pixel-size screen.
- **The stack stands on glass** (see "The stack stands on glass" above for
  its reflection, which is NOT the cover flow's masked copy). The stage
  gains `ISO_FLOOR` (0.11 of a sleeve) of floor and the records are lifted
  by the same amount: they are anchored to the stage's bottom edge, so adding
  height alone moved them down with it and cut nothing less. The acid glow that ended in a
  visible box there is off in live mode. **Nothing washes over the bottom of
  the stage any more.** A fade to the page colour used to sit OVER the
  records: on dark it passed for shadow, on light it was a cream blur across
  the foot of every sleeve. The reflection's visible strip ends inside the
  stage, and the floor's gloss comes from a pool of light BEHIND the records
  (`data-dig-floor`). `collection-carousel.spec.mjs` asserts every cover
  reflects, that no reflection overhangs the stage, pulled out or slotted
  back, and that the arrows stay above the fold.
- **A crate chip under the carousel opens that crate** (`onOpenCrate` on
  `VinylCarousel`): the collection filtered to it, search and focus cleared,
  still in the carousel, the same as a crate chip on the Stats tab. They were
  plain labels, so a tap did nothing. `collection-carousel.spec.mjs`.
- **Covers keep `alt` = the title.** Specs across the suite find records by
  it (`img[alt="..."]`), and so does a screen reader.

**The screen picks the carousel** (`useCarouselMode`, `VinylVault.jsx`): a
phone held upright gets the angled stack; a phone on its side gets the
**cover flow full screen** (`ImmersiveFlow`, portalled to body); a window at
least 1024px wide gets the cover flow in the page. On its side the header and
toolbars leave the stack about 140px, which is why that mode takes the whole
screen rather than shrinking into the page. Turning the phone is the way in
and out, so it carries no chrome but a caption, and the index survives the
turn. Only ONE carousel renders: the full-screen one replaces the in-page one
rather than covering a live copy of it.

- **Cover flow** (`<CrateDig variant="flow">`, `flowPose` in
  `crateDigLayout.js`): one row, the record in view face-on, forward and the
  biggest thing in it, the rest turned `FLOW_ROT` (80 degrees since the showcase, below; 52 before) to FACE THE
  MIDDLE: each sleeve's inner edge further away, its outer edge nearer, the
  row curving gently toward you at both ends. **The sign matters.** The first
  version turned them the other way (inner edge forward), and the row read as
  the sides of a line of cubes; a test now asserts every inner edge is
  behind its outer edge. Moving a record to the middle swings it from facing
  in to face-on. Unlike the angled stack it is **not a shared 3D
  scene**: a record turning from face-on to its side angle sweeps through its
  neighbours mid-scrub whatever the spacing, and in a real 3D scene that
  showed as sleeves cutting through each other. Each record is projected flat
  and painted in `zIndex` order, nearest the middle on top, the way cover flow
  has always been drawn. The perspective is deliberately weak
  (`FLOW_PERSPECTIVE`, 4 sleeves), so the outermost covers stay readable. Sideways drags only, with less travel per record (`FLOW_DRAG`).
- **The cover flow's records are sleeves, not pictures** (the showcase,
  picked in an audition over the flat cover flow made solid and a shelf of
  spines). Each record is a small 3D box (`SleeveWrap` + `SleeveFaces` in
  `CrateDig.jsx`): its cover, a spine on each side in the record's own colour
  with artist and title running down it, thin page edges and a back. The row
  either side stands nearly edge-on (`FLOW_ROT` 80) so what you browse is
  spines; the record in view comes forward turned three-quarters
  (`FLOW_CENTRE_RY` -26), so cover, spine and thickness show at once. The
  sleeves are still drawn one plane each in zIndex order (each record's own
  faces are 3D inside it), so boxes overlap but never cut through each other.
  Rules that hold it together:
  - **A record ROLLS OVER as it leaves to the left** (the user's pick of
    three, "Roll over", over a speed-driven swing and the last record lying
    face down). `flowPose` takes it the long way round, from
    `FLOW_CENTRE_RY` to -(180 + `FLOW_ROT`), so its back comes round on the
    way out and it rests on the left with its back edge showing. It is tied
    to position, not speed: drag slowly and a record held half way shows its
    back, drag back and it unrolls. So the LEFT side deliberately does not
    face the middle (the unit test asserts that only for the right side).
    There is no tap to turn over (it shipped, and was dropped): a tap on the
    record in view opens it, Enter too.
  - **The spine is 5mm** (`FLOW_THICK` 0.016 of a 315mm sleeve). It shipped
    at about 10mm and read as a CD case. At 5mm the printed artist and title
    are too small to read at desktop size; they stay printed anyway, as a
    real spine looks from across a room.
  - **No added cost per record.** The spine colour is read in the browser
    from a 24px copy of the cover, once, and kept on the device
    (`src/lib/spineTone.js`, `vv_spine_tones`, unit-tested); a cover served
    without CORS (some still hot-linked from Discogs) cannot be read and takes
    the neutral tone. The back image is the record's second Discogs image
    (`sleeveBackImage`: a later `i.discogs.com` entry in `images`, which a
    scan already saves), loaded only for the few records just left of the
    middle (the ones that roll over to show it); it is
    the back sleeve about half the time and the B-side label otherwise.
    Underneath, and on its own for records with none, the back is printed from
    the record's tracklist, label and catalogue number.
  - **The sleeve's record element asks for `will-change: transform` only.**
    `will-change: opacity` is a grouping property: it flattened the sleeve's
    own faces and every spine vanished.
  - The spines, edges and back are `aria-hidden`, so specs that want the cover
    still select `[data-dig-i] > div:not([aria-hidden])` (now the sleeve).
- **The cover flow stands on a gloss floor.** Each sleeve carries its own
  reflection (a flipped copy of the cover under it, at `--reflect` and masked out,
  `REFLECT_FLOW` 0.26 of a sleeve so it ends inside the in-page stage),
  inside the sleeve's element so it turns and stacks with it; it is
  `aria-hidden` and takes no taps. There is no fade laid over the floor
  (see the angled stack above for why), a sheen line and pool under the row
  make it read as gloss, and the stage has no acid glow and, full screen, no
  rounded corners: the glow stopped dead at the stage's edge and showed as a
  seam above the caption. Specs that want the cover itself select
  `[data-dig-i] > div:not([aria-hidden])`, not `:last-child`.
- **Opening a record is one move** (`src/lib/coverFlight.js`). The carousel
  hands over everything that puts its cover where it is on screen (the
  stage's perspective, the scene's camera, the record's own transform and
  its box). The camera and the record are collapsed into ONE affine transform
  under the carousel's own perspective, so the first frame IS the carousel's
  cover, and a single animation carries it onto `[data-detail-cover]`: a
  small lift (picked up, shadow deepening), then a glide that eases in softly
  and settles long, 720ms in all. Two versions taught that: animating the
  camera and the record separately took a bent path that lurched off the
  stack; and folding the perspective into the one matrix made the browser
  interpolate it by parts, which blew the cover up past the screen for a few
  frames mid-flight. Perspective stays on the overlay; only position,
  rotation and scale move. With no rotation and no depth left, perspective
  projects nothing, so the last frame lands exactly on the real cover, which
  is shown only then (after it decodes). The detail fades in around it and
  must NOT slide: the landing spot is measured when the flight starts. The
  carousel's own cover hides while its copy is in the air. Reduced motion
  skips it. It always cleans up (a timeout backstops it), which
  `collection-carousel.spec.mjs` asserts.

Guarded by `stress/collection-carousel.spec.mjs` (pinned to a phone held
upright) and `stress/cover-flow.spec.mjs` (on its side, turning back, and
desktop), both of which also fail on any page error. Checked by hand on an emulated Pixel 7 with real touch events:
a vertical swipe on the stack scrolled the page 310px and moved nothing, a
sideways one stepped a record. Note for anyone doing that again: a seeded
collection can earn a badge card on arrival, which sits over everything and
swallows the touches; dismiss it first, as the specs do.

`VINYL_COLORS` lives in `src/lib/vinylColors.js` so the crate dig's discs and
the app's colour picker share one list; importing it from `VinylVault.jsx`
into a lazy Lab chunk would have been a circular import.

### Wishlist and Trace
The Wishlist tab (`src/components/Wishlist.jsx`, `src/hooks/useWishlist.js`) is
one screen doing two jobs: what you are hunting, and what each one costs. Search
resolves through the same `/api/discogs-search` the scan screen uses, picking a
result pins it, and the crosshair beside a pinned row fires `/api/trace`. The
result renders under that row and is stored, so coming back shows the answer
rather than paying for it again.

- **Trace runs only on endpoints the app is permitted to use.** The release
  document, the versions list off its master, marketplace stats and price
  suggestions. It does not scrape marketplaces, hold a copy of the Discogs
  database, or make model calls -- every figure is a fetch or arithmetic, which
  is what lets the card name a source for each one. Bolting a scraper onto this
  changes the legal position of the whole product, not just the feature.
- **The landed cost is the point, and it is an estimate.** `src/lib/landedCost.js`
  (unit-tested) turns an asking price plus an origin into a total: FX, corridor
  shipping by weight band, UK import VAT, duty, courier handling, card spread.
  It exists because sorting by asking price is wrong whenever the objects being
  compared sit in different countries. Two rules it must keep: an unknown
  currency returns null rather than pricing yen as pounds, and an unknown origin
  gets the EXPENSIVE corridor, because an under-estimate is the failure that
  costs the user money. The 135 GBP threshold moves WHERE VAT is paid, not
  whether -- treating cheap imports as VAT-free would understate every one.
- **Discogs reports where a pressing was MADE, not where the copy sits.** The
  card says so in as many words. Anything that prints a landed total has to keep
  that sentence, or the number becomes a claim about somebody's money that the
  data does not support.
- **The verdict is deterministic, not generated.** Thresholds live in
  `api/lib/trace.js` so they can be argued with, they cost nothing per hunt, and
  they cannot invent a sentence nobody can check. It never asserts authenticity
  and never tells the user to buy.
- **The card says each thing once.** It first shipped printing the landed total
  twice, the cheapest copy twice, the transit window twice and the origin twice,
  which made the panel about twice as long as the information in it. A verdict
  note now earns its place only by saying something no figure on the card says,
  so `buildVerdict` emits supply judgement and the pressing warning and nothing
  that is already a number on screen. `stress/wishlist.spec.mjs` asserts the
  total appears exactly once.
- **The cost breakdown is a two-tone bar, not a table.** The split that matters
  is the record against the freight, not a league table of fees, and one accent
  plus one neutral is what the dataviz palette checks actually clear at that
  size: three or more greys fall under the normal-vision separation floor. Both
  segments are direct-labelled with name and value, which is what makes the
  two-tone encoding legal and keeps identity off colour alone. Named fees sit in
  one mono line beneath, so nothing is hidden.
- **Load merges, it does not replace.** Both items and stored results keep
  anything local the cloud does not have. An empty cloud result would otherwise
  wipe a card added while the insert was failing -- offline, or before
  `supabase/wishlist.sql` has been run -- which is the same no-data-loss rule the
  collection merge follows. Both bugs were real and are guarded by
  `stress/wishlist.spec.mjs`.
- **Trace is gated server-side.** `api/trace.js` checks the tier before spending
  any Discogs quota; hiding the button would leave the endpoint open to anyone
  holding a token. **The tab is gated too**, on Selector, client-side (see the
  tier table above). This paragraph used to claim the opposite, which left the
  wishlist specs running as a free account that could not open the tab they
  were testing: three of them failed for months against code that was doing
  what the tier table said. The two gates stack on purpose, and the seam
  between them is the interesting case: a SELECTOR account reaches the
  wishlist and pins a record, and is still refused Trace by the server. That
  is what `stress/wishlist.spec.mjs` exercises.
- **A rate limit is not an answer about a record**, the same rule the file import
  follows: a 429 from the search must never render as "no match", or the user
  pins a cold case that would have resolved a minute later.
- FX uses a table in `landedCost.js` with its date shown on the card;
  `api/lib/trace.js` tries a live ECB rate first and falls back silently. A rate
  that fails must never leave the card with no number.

### Languages
Five: English, German, French, Spanish, Italian. Italian took the fifth slot
over Japanese because it shares the Latin alphabet, so every font, uppercase
setting and layout keeps working; Japanese would need its own type setting.

- **`t()` is the whole system** (`src/lib/i18n.js`), with no library: a
  lookup, `{name}` interpolation and plurals through `Intl.PluralRules`. A
  string is plain text or a plural object (`{ one, other }`, and whatever
  else a language selects). Numbers passed in are formatted for the language
  (1,204 / 1.204). `tList` returns a list (the greeting pools).
- **English is bundled and is the fallback** for any key a language lacks;
  the other four are separate chunks (`src/i18n/*.js`, about 38KB each), so an
  English reader downloads none of them. A key missing everywhere prints the
  key, never a blank.
- **The language loads before the first render** (`initLang` in
  `src/main.jsx`), so nobody sees a flash of English. It never rejects: a
  language that cannot load is English.
- **Picked from the browser, stored device-wide** (`vv_lang`, not
  user-scoped): the splash, reel, pricing and sign-in all render before there
  is a user, and they are what a new visitor reads first. `LanguageSelect`
  sits on the pricing screen, the sign-in screen and in the account panel,
  each language named in itself.
- **The switch takes effect in place.** `VinylVault` calls `useLang()`, and
  nothing below it is memoised, so the whole tree re-renders. Anything built
  at IMPORT time (before the language loads) must hold keys, not text: the
  pricing `TIERS` hold keys that `TierCard` translates, and the walkthrough
  steps use getters.
- **`t` is a reserved name in the UI.** A local `t` (`tracks.map(t => ...)`,
  written dozens of times here) hides the function, and a `t('...')` inside
  that scope calls a track object and throws on a screen no unit test
  renders. `no-undef` cannot see it, so `eslint.config.js` forbids declaring
  `t` in `src/components/**` outright.
- **`src/lib/__tests__/i18n.test.js` keeps the files in step**: every
  language has exactly the English keys, the same placeholders, the plural
  forms its language selects, a `{name}` in every greeting, and no em dashes.
  `stress/languages.spec.mjs` checks a German browser lands in German, the
  switch works in place and survives a reload, and the header still fits four
  tabs at 360 to 768 in every language.
- **Deliberately still English:** record data (artists, titles, labels,
  Discogs styles, and the genre crate names, which are saved as crate names),
  the condition grades (Mint, VG+: the trade uses them in English), the tier
  names Digger, Selector and Resident and the feature name Trace, the logo
  and its drawn subline, the admin panel, the legal pages (a translated
  contract is a second contract; the English one binds a UK company), emails,
  and error text that arrives verbatim from a server. Trace's verdict carries
  a key beside each English sentence (`noteKeys`, `headlineKey` in
  `api/lib/trace.js`), so the card translates it; a result stored before
  that shows its English.
- **To add a string:** add the key to `en.js` and to all four others, or the
  unit test fails. **To add a language:** a file in `src/i18n/`, a loader and
  an entry in `LANGS`, and the test's list.

### Page views (Vercel Web Analytics)
`inject()` in `src/main.jsx`, production builds only. Cookieless and served
from our own origin (`/_vercel/insights`), so the privacy page says so in the
Vercel row rather than adding a provider. Query strings are stripped in
`beforeSend`: `?u=` carries a shared profile's username. It records nothing
until Analytics is enabled on the Vercel project (dashboard, Analytics tab).

### Error tracking (Sentry)
`src/lib/sentry.js` -- inert unless the Vercel env var `VITE_SENTRY_DSN` is
set (create a free React project at sentry.io and paste its DSN). No PII is
sent; users are tagged by Supabase user id only.

## Project structure

```
src/
  components/
    VinylVault.jsx     # entire app UI (single large component file)
    TrackRow.jsx       # one tracklist row; shared by record detail and community
    AuthScreen.jsx     # login / sign-up screen
    AdminPanel.jsx     # admin user management
    Badges.jsx         # milestone unlock card + the grid in the account panel
    FileImport.jsx     # CSV/text import hook + status list, shared by home and account
    Wishlist.jsx       # the Wishlist tab: pin a record, trace it, keep the answer
    DemoReel.jsx       # the promo reel: a new visitor's first screen, and Watch demo on About
    CrateDig.jsx       # the collection carousels (angled stack, cover flow) + the Lab's crate dig
    CrateWall.jsx      # Lab: the three.js crate wall
    LanguageSelect.jsx # the language switch (pricing, sign-in, account panel)
    ImportProgress.jsx # the import loader: source to Found Sound, count, time left
    CrateTower.jsx     # the Crates tab: a staggered glass wall of crates that turns as it scrolls
    DuplicateSheet.jsx # "You already have this one": save on a release already owned
    LimitCard.jsx      # the free-tier limit card: scans used up, or the collection full
  hooks/
    useAuth.js         # Supabase auth state + sign in/out/oauth
    useCollection.js   # collection state, localStorage + Supabase sync
    useWishlist.js     # wishlist items + stored trace results
    useFeatureTiers.js # tier overrides from the database, layered over the shipped map
  i18n/                # en.js (bundled, the fallback) + de/fr/es/it.js (lazy chunks)
  lib/
    i18n.js            # t(), plurals, language detection and switching
    supabase.js        # Supabase client (handles both legacy JWT and publishable keys)
    badges.js          # milestone ladder + earned/celebrated logic (unit-tested)
    collectionFocus.js # decade buckets + the genre/decade slice filter (unit-tested)
    homeStats.js       # the count + last-added line on the home scan card (unit-tested)
    crateDigLayout.js  # carousel geometry (stack, cover flow), dividers and flick maths (unit-tested)
    coverFlight.js     # the cover's flight from the carousel into the record detail
    vinylColors.js     # vinyl colour / pressing types, shared by the app and the Lab
    spineTone.js       # a record's spine colour, read from its cover in the browser (unit-tested)
  App.jsx              # root: auth gate -> VinylVault or AuthScreen

api/                   # Vercel serverless functions (all secret keys live here)
  scan.js              # image -> Claude vision -> record identification
  identify.js          # single record identification
  discogs-search.js    # Discogs search proxy
  import-worker.js     # background file-import worker (cron + on-demand)
  spotify-features.js  # Spotify preview lookup (audio-features is dead; see lib/spotify.js)
  bpm-report.js        # client waveform BPM results -> shared track_bpm cache
  bpm-arbiter.js       # Claude picks between octave-ambiguous BPM candidates (87 vs 174)
  audio-proxy.js       # preview audio proxy (CORS): Apple, Spotify, Deezer CDNs
  image-proxy.js       # cover art proxy (CORS) for caching covers into storage
  price.js             # Discogs price history
  trace.js             # one hunt: pressings, live listings, landed cost, verdict
  lib/aiUsage.js       # books every Claude call to the ai_usage ledger
  lib/genreBackfill.js # fills genres on records the file import saved without them
  gelato-order.js      # print-on-demand order
  invite.js            # invite code validation

brand/                 # the logo toolchain: public/logo-*.svg is GENERATED
  stamp.py             # the horizontal lozenge -> logo-stamp-*, logo-mark-*
  stacked.py           # FOUND over SOUND -> logo-block-*  (--variants for the rest)
  letters.py           # pulls individual letters out of a potrace trace
  traces/              # potrace output; the source of truth for the letterforms
  fonts/               # Hanken Grotesk, a build input for the subline outlines
  README.md            # how to regenerate, and the one known colour inconsistency

email/                 # founder campaign email
  founder-resident.html  # the build (also .txt for the plain-text part)
  README.md              # send runbook: domain auth, env vars, dry run, send

scripts/
  send-campaign.mjs    # CSV -> Resend batch send, signed unsubscribe per recipient

supabase/
  schema.sql           # full schema (run on a fresh project)
  storage.sql          # storage buckets: avatars (profile photos), covers (cached cover art)
  import-jobs.sql      # background import queue + claim_import_job
  profile-privacy.sql  # column grants that keep email + Stripe ids off public profiles
  bpm-cache.sql        # track_bpm shared BPM cache (service-role only)
  wishlist.sql         # wishlist_items + trace_results (Wishlist tab)
  admin-analytics.sql  # feature_tiers overrides, billing columns, payments + ai_usage ledgers
  genre-backfill.sql   # service-role functions the import worker uses to fill genres on old imports
```

### Legal pages and the footer
`public/legal/{terms,privacy,refunds}.html` are **plain static HTML, not app
views**, served at `/terms`, `/privacy` and `/refunds` by rewrites that sit
BEFORE the SPA catch-all in `vercel.json` (after it, they would never match).
They are deliberately outside React: they have to render when the bundle fails,
when the reader is signed out, and when Stripe's reviewer loads them cold. They
load no webfont, which also keeps the privacy page from making a third-party
request while explaining third-party requests.

Highlighted placeholders are live on those pages and MUST all be filled before
taking payment: `[LEGAL NAME]`, `[PLACE OF REGISTRATION]`, `[COMPANY NUMBER]`,
`[TRADING ADDRESS]`, `[SUPPORT EMAIL]` and `[PRIVACY CONTACT EMAIL]`. They are
styled to be impossible to miss rather than hidden in a comment. The registered
number and place of registration are not optional politeness: a UK company must
publish both on its website (Companies Act 2006 s.82, and reg 25 of the Names and
Trading Disclosures Regulations 2015), and the entity named here has to be the one
that holds the Stripe account, or the mismatch is a review flag.

`SiteFooter` renders under `<main>` on every signed-in screen and is the only
route to `AboutView`, which existed in the file unrendered for a long time, so
the one page explaining the product could not be opened by anyone. That route
is now asserted by `stress/about.spec.mjs` rather than trusted.

**A new visitor's first screen is the promo reel.** `DemoReel`
(`src/components/DemoReel.jsx`, `public/demo-reel.mp4` + `.jpg`) plays full
screen ahead of the pricing tiers, then hands over to them. The route is:
splash while auth loads, then the reel, then `PricingScreen`, then
`AuthScreen`. Rules that hold it together, all asserted by
`stress/intro.spec.mjs`:

- **It waits for a tap.** Browsers autoplay only muted, and the reel is
  carried by its voiceover, so it opens on the poster with a Watch demo
  button. Skip is over it from the first frame, focused, and Escape does the
  same.
- **Its buttons are one object.** `ReelPill` (exported from `DemoReel.jsx`)
  is Watch demo, Skip and About's Watch demo alike: an acid lozenge, ink caps,
  the icon in an ink disc, and a 2px ink keyline that keeps acid readable on
  the acid poster. They began as an acid disc and a paper pill, which read as
  two designers. Watch demo sits low on the frame, not over the character.
- **Seen once per device.** `vv_reel_seen` (device-wide, not user-scoped:
  there is no user yet) is set when the reel ends or is skipped. From then on
  a signed-out visit skips the reel AND the tiers and opens `AuthScreen` in
  sign-in mode, because somebody who has been here before is coming back to
  sign in, not to shop.
- **A reel that fails to load is a Skip.** `onError` ends it, so a missing or
  blocked video can never stand between a visitor and the app.
- **Signed in never sees it**, whatever the flag says.
- About has a **Watch demo** button that opens the same component with Close
  in place of Skip.
- Bump `REEL_V` in `DemoReel.jsx` when the file changes at the same path.

It replaced the first-run walkthrough overlay that used to appear after
sign-up: two introductions to one product, one before you had an account and
one after. Note for specs: the walkthrough used to cover the gap between the
signed-in shell rendering and the profile landing, by accident, so a spec that
imported straight after sign-in was offered the upgrade (the tier reads as
free until the profile is in). `signIn` in `stress/helpers.mjs` now waits for
the profile instead.

**About opens on the walkthrough steps, as a carousel.** `AboutWalkthrough`
renders `WalkthroughCard`, which once also drove the post-sign-up overlay. On
About nothing is in sequence, so it wraps at both ends, the rail is real
buttons that mark only the current step, and there is no Skip, because
nothing is being skipped. A filled-to-here rail would imply a progress the
reader is not making.

This replaced a second "How it works" grid on About that explained the same
four steps with `video: null` placeholder icons, because no clip was ever
wired into it. Two explanations of one product, one of them without the
artwork. Do not reintroduce it: the walkthrough steps are the single copy.

**The splash leads with the hero, then rotates at random, hero included.**
`SPLASH_HERO` (`/splash-power-flight.webp`, the superhero rocket flight) leads,
and it also keeps its place in `SPLASH_CLIPS` rather than being the best asset
in the set and shown once. The rotation is three clips: the flight, the lid
and folded arms (`/splash.webp`) and the whistling walk (`/splash4.webp`),
picked at random on each visit but never the same one twice running.

The flight replaced the original rocket flight, in which the mascot read puny
and aimless: small in frame, legs trailing, no direction. It was staged for
weight (the case big in frame, a low camera, the fist leading), auditioned as
a still against the existing mascot art, and animated with the SAME image as
start and end frame so the loop is seamless. The hovering power stance
(`splash-power-hover.webp`) was made alongside it and has since been dropped
from the rotation; it, `splash2.webp` and `splash-flight.webp` stay in
`public/`.

**The hero is keyed to the ASSET, not to the device being new**, and that
distinction is the whole point. `vv_splash_hero` stores the hero's own `src`
(the `?v=` included); a device is served the hero whenever that does not
match. The first version keyed off "has this device ever opened the app"
(`vv_splash_i` being absent), which meant every existing install skipped the
hero permanently, because the rotation counter was already set on all of
them. The one change whose purpose was to be seen was invisible to everybody
who already used the app. Keying on the asset means a new or changed hero
reaches every device exactly once, and bumping `SPLASH_V` re-triggers it the
same way it busts the cache.

`vv_splash_i` is the clip shown LAST, so the next random pick can avoid it;
showing the hero records it there too, so the visit after the hero is never
the hero again. No storage at all
(private window, blocked site data) leads with the hero, since nothing can be
remembered there.

The `<img>` falls back `onError` to any clip that is not the one that just
failed. A missing or failed clip must not leave the first thing anybody sees
as a broken image icon. `stress/splash.spec.mjs` covers four cases, and the
first is the one that was broken: an existing install, mid-rotation, that has
never seen this hero.

**The card is a keyline, not a fill.** It used to be a solid acid slab, which
on a dark page read as a highlighter block rather than a panel and stood 523px
tall. It is now drawn the way every other panel in the app is: the page's own
ground, a 1px accent keyline, and the acid kept for the DISC the mascot stands
on, which breaks the top edge.

Two things that are not decoration. The disc carries a `boxShadow` ring in the
page colour, which KNOCKS OUT the keyline where the disc crosses it: without
it the line runs on behind the disc and the join reads as two things
overlapping by accident. And because the card no longer brings its own ground
it has to answer to the theme -- acid on a light ground measures **1.11:1**,
so in light mode the keyline, the counter and the rail become ink, the same
swap the Scan pill makes on the home screen. The disc stays acid in both: it is a
fill behind black-and-white artwork, not text.

The footer goes through `walkthroughBtn`. It was written for the acid card
(ink on a faint ink wash) and would have been black on black here.

Note for anyone writing a test against this card: find it by STRUCTURE, not by
colour. `about.spec.mjs` climbed the tree until it hit an acid background, and
the moment the acid moved to the disc that walk landed on the disc instead.

**The walkthrough clips are transparent, and must stay that way.** They are
animated WebP with an alpha channel and no background; the acid now comes from
the disc inside `WalkthroughCard`, which is `#cafe04`. Each clip originally baked in its own
background, and all four greens were different and none was `#CAFE04`
(`#C3F400`, `#C1EF00`, `#C3EE00`, `#C0EE00`), so every clip sat on the card
as a visible rectangle of slightly wrong green. Keying them out costs 1.7MB
across the set and is worth it: it fixes the seam, and it means the brand
colour lives in exactly one place instead of being baked into four binaries
that nobody would think to re-export. `public/walkthrough/BRIEFS.md` has the
two-step key and the trap in it.

## Security rules

- **All API keys (Anthropic, Discogs, Spotify) live in Vercel environment variables and are accessed only from `/api/*.js` handlers. Never expose them to the client.**
- **A `SECURITY DEFINER` function is public unless you revoke it.** Postgres grants EXECUTE to everyone by default, and Supabase exposes every function in `public` at `/rest/v1/rpc/<name>`, so a definer function is reachable with the anon key that ships in the browser bundle. `upsert_subscription` was live like that: read your own `stripe_customer_id` (checkout writes it to your profile), POST it back with `p_tier: 'resident'`, and you hold the top tier for nothing. Every definer function called only by `/api/*` (which uses the service role, and so bypasses grants) must end with a `REVOKE EXECUTE ... FROM public, anon, authenticated` -- see the end of `payments-schema.sql`. `get_advisors` (Supabase MCP, type `security`) lists any that are still open.
- **RLS is row-level, not column-level.** `profiles_select` lets anyone read a profile whose `is_public` is true, and that means the whole row. The app's own queries ask for a safe handful of columns; nothing stops a client with the anon key asking PostgREST for the rest, and four public profiles were handing out their email address that way. Fixed in `supabase/profile-privacy.sql` with column privileges, which apply per role rather than per row. **A column-level `revoke` cannot subtract from a table-wide `grant`**: `anon` and `authenticated` held plain SELECT on the whole table, so `revoke select (email, ...)` reported success and changed nothing, and `has_column_privilege` still said true. The working form revokes SELECT on the table and grants back the safe columns by name, which also means a column added later is private until somebody lists it. Check it with `has_column_privilege`, never with a successful-looking revoke. **The policy itself must keep `is_public = true`**: the community screens read profiles through PostgREST embeds (comment authors, reactors, follower lists) that resolve against this table under this policy, so removing it blanks every name in the community view. Nothing in the browser needs those three columns -- the signed-in user's address is on the auth session as `user.email`, and the Stripe ids are read only by `/api/*` with the service role. The admin panel is the exception and goes through `admin_list_users()`, a definer function that checks `is_admin()` before answering -- **falling back to the table read when that function is not there**, because the client deploys from `main` the moment it is pushed while the SQL is run by hand, and a screen must not break in the window between the two. It did once: the panel reported a missing function on a database that was answering perfectly well. Anything else added to `profiles` that a stranger should not see needs the same revoke.
- **A self-update policy opens every column of the row.** `profiles_self_update`
  let a user PATCH their own `role` to `admin` or `subscription_tier` to
  `resident` straight through PostgREST. `supabase/profile-guard.sql` adds a
  BEFORE UPDATE trigger that refuses changes to the role, tier, billing and
  scan-count columns unless the caller is an admin or the service role (a
  trigger, not column grants, because the admin panel signs in as
  `authenticated` too). Same treatment for `messages`, where the recipient
  could rewrite a message's text: only `read_at` may change. Any new column a
  stranger must not set goes on that list.
- **Any endpoint that spends money or third-party quota must call `requireAuth`** (see `api/lib/auth.js`), and the client must send `Authorization: Bearer <token>` using `freshAccessToken()`. Endpoints that legitimately cannot: `stripe-webhook` (verified by Stripe signature), `unsubscribe` (clicked from email, HMAC-signed), and `image-proxy` / `audio-proxy` (loaded by `<img>` / `<audio>`, which cannot send headers). `import-worker` accepts the `CRON_SECRET` bearer (or the `x-vercel-cron` stamp) for the scheduled run and `requireAuth` for the on-demand kick, and is never open. `discogs-import` now calls both (it walks somebody's whole collection a page at a time). Still unprotected and worth closing: `discogs-search`, `discogs-release`, `spotify-features` -- these burn the shared Discogs/Spotify rate limit rather than money, so abuse degrades scanning for everyone. `discogs-search` is the awkward one: it is shared by free manual search and by the in-browser import fallback, so it cannot simply be gated on the import tier without taking a free feature away with it.
- No em dashes anywhere -- in code comments, docs, copy, or UI strings.

## Environment variables

### Vercel (server-side, used in `/api/*`)
- `ANTHROPIC_API_KEY` -- Claude vision for record identification
- `DISCOGS_TOKEN` -- Discogs API
- `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` -- Spotify BPM/key lookup
- `GETSONGBPM_API_KEY` -- GetSongBPM (first-pass BPM by artist + title). Free key from getsongbpm.com/api. Requires a visible dofollow backlink to getsongbpm.com (rendered in the Tracks view) or the account is suspended.
- `UNSUBSCRIBE_SECRET` -- HMAC secret for campaign unsubscribe links (`/api/unsubscribe`). Must match the value used by `scripts/send-campaign.mjs` at send time.
- `CRON_SECRET` -- shared secret Vercel sends as the bearer on cron requests to `/api/import-worker`. Optional but recommended: without it the endpoint falls back to trusting the `x-vercel-cron` header (which Vercel strips from external requests) or a signed-in user's token.

### Vercel (client-side, exposed to browser)
- `VITE_SUPABASE_URL` -- Supabase project URL
- `VITE_SUPABASE_ANON_KEY` -- Supabase anon key (legacy JWT `eyJ...` format; see note below)

## Supabase setup

### First-time setup
1. Create a Supabase project
2. Run `supabase/schema.sql` in the SQL editor
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel

### Key format note
The app currently uses the **legacy JWT anon key** (`eyJ...`, ~208 chars) from Supabase > Settings > API > "Legacy anon, service_role API keys" tab. The newer `sb_publishable_...` format is supported in `src/lib/supabase.js` but not yet fully verified end-to-end. When Supabase eventually retires legacy keys, swap the Vercel env var to the publishable key -- the client code is already wired for it.

### Migrations (run in Supabase SQL editor)
If applying to an existing database rather than a fresh schema.sql run:

```sql
-- Add avatar_url to profiles
alter table public.profiles add column if not exists avatar_url text;

-- Fix profiles RLS infinite recursion (policies must use is_admin() helper).
-- NOTE the `is_public` clause: without it, non-admin users cannot read anyone
-- else's profile and every community profile reports "Profile not found".
-- An earlier version of this block omitted it and broke exactly that.
create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (auth.uid() = id or public.is_admin() or is_public = true);
create policy "profiles_admin_update" on public.profiles
  for update using (public.is_admin());

-- Campaign email opt-out (set by /api/unsubscribe)
alter table public.profiles
  add column if not exists marketing_opt_out boolean not null default false;

-- Allow users to update their own profile row
drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
```

Also run when updating an existing database:
- the `records_exist` function from `supabase/social-schema.sql` (accurate chat thumbnail existence check)
- the `covers` bucket section from `supabase/storage.sql` (cover art caching)
- `supabase/profile-privacy.sql` (stops a public profile exposing its email and Stripe ids; also adds `admin_list_users`, which the admin panel now calls instead of selecting the table)
- `supabase/import-jobs.sql` (background file imports; until it is run, imports keep running in the browser and stop when the tab does)
- `supabase/bpm-cache.sql` (shared track_bpm cache -- scans and client waveform analysis feed it; later scans of the same tracks read from it)
- `supabase/wishlist.sql` (the Wishlist tab; until it is run the tab works but saves to this device only)
- `supabase/genre-backfill.sql` (lets the import worker's cron fill in genres on records the file import saved without them; until it is run the backfill does nothing, quietly)
- `supabase/tracklist-backfill.sql` (lets the same cron fill in tracklists, previews and BPMs on records the Discogs collection import saved without them; see below)
- `supabase/profile-guard.sql` (stops a user editing their own role, tier or billing columns; see Security rules)
- `supabase/admin-analytics.sql` (the advanced admin panel: editable feature gates, billing detail on the profile, and the payments + AI spend ledgers. Until it is run the panel shows accounts and tiers only and says so, and nothing is recorded)

## Data model

### Collection (localStorage + Supabase `records` table)
Each record is a JSON blob stored in the `data` jsonb column:
- `id` -- local UUID
- `artist`, `title`, `label`, `catalogNumber`, `year`, `country`, `format`
- `genres[]`, `tags[]`
- `crates[]` -- user-assigned crate names (strings)
- `tracklist[]` -- `{ position, title, artist, duration, bpm, bpmSource, bpmConfidence, key, previewUrl, hot }`
  - `artist`: set only on compilations, where each track has its own artist and
    the release artist is just "Various". Null on single-artist releases, where
    repeating the name on every row would be noise.
  - `bpmSource`: `deezer` | `getsongbpm` | `cache:*` | `waveform` | `waveform+arbiter` | `version` (taken from another version of the same song on the record; see the version pass)
  - `bpmConfidence`: `high` (two independent sources agree) | `low` (sources disagree; dimmed in Tracks view) | null (single source)
- `coverUrl`, `images[]`
- `identified`, `confidence`, `source`, `notes`
- `priceData`, `priceCheckedAt` -- persisted result of the last marketplace price check (`/api/price`): `{ currency, conditions: [{grade, value}], suggestionsStatus, floor, totalListings, checkedAt }`
- `savedAt` -- timestamp

### Local cache is per user
Every localStorage key is scoped to the signed-in user id
(`vinylvault_collection:<uid>` and friends). The cache renders before the cloud
load lands, so a global key meant that on a shared browser the previous
account's records were shown to whoever signed in next -- and because the merge
never drops local records, they were then written into the new user's account.
Nothing is read or written while signed out. Pre-scoping blobs are moved to
`vinylvault_orphaned_*` rather than adopted (they cannot be attributed to an
owner) so nothing is destroyed. Guarded by `stress/accounts.spec.mjs`.

### Local storage budget
Scanned records carry their photo as a base64 data URL (a 1500px JPEG), so a
few dozen records exceed the ~5MB localStorage quota. `src/lib/localCache.js`
writes the collection slimmed: photos are kept only for records with no
confirmed DB row (where this device holds the only copy) and dropped for the
rest, and if it still does not fit the cache degrades in stages (drop remaining
photos, then the oldest records) rather than failing. Every other localStorage
write goes through `safeSetItem`: a full quota once threw inside a React state
updater and took the whole app down with the crash screen.

### Sync behaviour
- Always writes to localStorage on every state change (local-first); new records and edits are additionally persisted immediately (not just via the 800ms debounce)
- On login, `dbLoad` merges cloud + local via `planLoadMerge` (`src/lib/collectionMerge.js`, unit-tested). Invariants: a record on this device only leaves the collection via an explicit user delete (tombstoned in `vinylvault_deleted_ids`); a record with an unconfirmed local **edit** (flagged in `vinylvault_dirty_ids`) beats the cloud copy and is re-pushed. Otherwise the cloud copy wins for records it has.
- A 25s background retry re-attempts failed inserts (unsynced records) and failed updates (dirty records) until confirmed -- an expired session or offline period costs latency, never data
- **A stripped record must never be pushed over a fuller cloud copy.** The
  cache drops data-URL photos for any record with a DB row, and on a cold start
  the in-memory collection IS that cache, so a record flagged dirty replaced the
  cloud copy with a hollowed-out version and `dbUpdate` -- which rewrites `data`
  wholesale -- destroyed the photo. The only photos reachable that way are the
  ones that exist nowhere else, so the fallback meant to protect a photo was
  what lost it. `restoreStrippedPhotos` (`collectionMerge.js`) puts back
  `data:` payloads the cloud row has and the local copy lacks, and nothing
  else, so a cover the user actually changed still wins
- **The cache ladder cuts by recency, so it must be told what not to cut.**
  Recency decides by WHEN a record was saved, not by whether this device is the
  last place it exists: an old unsynced record was dropped while 400 records
  the cloud already holds were kept. `recordsToPin` (`localCache.js`) pins
  anything unsynced or dirty onto every rung, and a final `pinned-only` rung
  keeps just those if even fifty will not fit. Everything dropped above that
  line is in the cloud and returns on the next load
- `syncedIds` Set tracks which records are confirmed in Supabase; unsynced records show an amber `!` badge

### Milestone badges
Nine space-themed tiers (50, 100, 200, 350, 500, 1000, 2000, 3500, 5000) in
`src/lib/badges.js`, rendered by `src/components/Badges.jsx`: a full-screen
acid unlock card with a Web Audio fanfare, a `BadgeChip` rank beside the
record count on a community profile, and `BadgesPanel`, its own sheet
(reached from the Badges row under Profile in the account panel, or from the
unlock card) where everything ahead of the user is greyed out up to 5,000.

- The trigger is `collection.length`, watched in one effect rather than hooked
  into each save, so every route in counts the same: single scan, batch,
  Discogs import, file import. The evaluation is delayed 1.5s so the cloud
  load has landed; without it a returning user got a card for 50 and then
  another for 500 a second later.
- **Only ever one card.** `planCelebration` returns the highest tier earned
  but not yet celebrated and banks the rest silently, so a 600-record import
  (or an existing collector meeting the system for the first time) gets one
  moment, not six.
- The card waits for a clear screen: never over a running batch, never on top
  of the account panel it links to.
- **Unlock dates are derived, not stored.** A collection reached its 50th
  record on the day its 50th record was saved, so `unlockDates` reads the Nth
  oldest `savedAt` (`src/lib/badges.js`). That dates the badges a long-standing
  collector earned years ago truthfully, instead of stamping them all with the
  day the feature shipped, and it needs no migration. The ledger's `unlockedAt`
  is only a fallback for a tier the collection can no longer account for
  (records deleted since).
- **Somebody else's rank is derived, not fetched.** `highestEarned(count)` is a
  pure function of the collection size, so the chip on a public profile needs
  nothing from that person's device: their ledger is local to them, but their
  record count is already public. Below 50 records it renders nothing rather
  than a "no badge yet" marker.
- The ledger (`vinylvault_badges:<uid>`) is local and user-scoped like every
  other local key. It is unioned with what the count has earned, so deleting
  records never takes a badge away. Being local, a first sign-in on a new
  device replays the single highest card once; that is a welcome, and it costs
  no schema change.

**Three more suites: Decades, Range and Passport.** The records ladder rewards
size; these reward reach. Each has its own colour, ladder and ledger, and all
of it lives in `SUITES` (`src/lib/badges.js`, unit-tested in
`badge-suites.test.js`).

| Suite | Colour | Counts | Ladder |
| --- | --- | --- | --- |
| Decades | pink `#ff5ec4` | decades holding `DECADE_MIN` (10) records | 3, 5, 7, 8 |
| Range | light blue `#5ce1ff` | distinct Discogs styles | 10, 25, 50, 100, 150 |
| Passport | purple `#bd7bff` | distinct countries of pressing | 5, 10, 20, 40, 60 |

- **The thresholds were set against real collections**, not guessed. Every
  collection over about thirty records already had a record in six to eight
  decades, so counting a decade at ONE record would have unlocked the whole
  ladder for everybody on day one. At ten per decade the same collections
  spread from two to seven.
- **Range counts styles, not genres.** The saved `genres` array holds Discogs'
  top-level genres and the styles under them, merged. There are only fifteen
  top-level genres in the whole of Discogs, so `TOP_GENRES` is excluded and
  the styles are what is counted.
- **Passport** goes through `passportStamp` (`src/lib/countryFlag.js`), so it
  shares the flag vocabulary: UK, United Kingdom and England are one stamp. A
  region ("Europe", "Worldwide") stamps nothing, a combined territory stamps
  its first real country only, and a state with no flag (Yugoslavia, the USSR)
  still stamps, because those are the pressings a collector is proudest of.
- **One card per suite, queued.** `planAllCelebrations` returns the highest
  fresh tier of each suite and banks the rest, the same rule as the records
  ladder. The cards come one after another (`badgeQueue` in `VinylVault.jsx`);
  "View badges" drops the rest of the queue, because the panel shows them all.
- **A measure and its dates cannot disagree.** Each suite is a running tally
  fed one record at a time in `savedAt` order; `measureAll` runs it over the
  collection and `allUnlockDates` reads the date off the record that crossed
  each threshold. Two implementations would drift.
- **The ledger keeps its old shape for records**, so ledgers written before
  the suites load unchanged; the others sit under `ledger.suites`.
- The card's small ink labels are at 0.75, not 0.5: on the pink and purple
  grounds 0.5 is under 3:1, and 0.66 still fell short of AA.
- The community chip is still records only. It is derived from a public count;
  the other suites would need the person's whole collection.

**Range needed a data fix first, and it is easy to undo by accident.** The file
import saved every record with `genres: []`, because the search result it
saved from was mapped without them, though Discogs sends `genre` and `style` on
every search result. 3,204 records across five accounts had nothing to count,
including the two largest collections. `searchDiscogs` now keeps them, and
`recordFromMatch`, `patchFromMatch` and the in-browser loop all carry them
through. The ones already saved are filled by `api/lib/genreBackfill.js`, one
release fetch each, from the import worker's cron. It is the lowest priority
spend of Discogs quota in the product: it runs only on a cron tick with no
import locked, stops at the first 429 or when Discogs reports 15 or fewer
requests left, and is paced at one every two seconds. Its write
(`genre_backfill_apply`) only lands while the record still has no genres, so it
cannot overwrite anything, and it stamps `genresCheckedAt` so a release Discogs
no longer has is not asked about twice.

**Tracklists and BPMs for Discogs collection imports are filled in the
background too.** The collection import saves records from Discogs'
collection list, which carries no tracklist, so an imported collection had
nothing in the Tracks view and no BPM anywhere until each record was opened
(3,945 records across five accounts when this was found).
`api/lib/tracklistBackfill.js` drains them from the import worker's cron after
the genre backfill, under the same quota rules (no import locked, one Discogs
request per record at least 2s apart, stop at a 429 or at 15 left). Per record
it fetches the release and runs Deezer and the shared BPM cache, the same merge
as a scan, minus Spotify. iTunes, where a scan gets most of its previews, runs
as a SEPARATE slower pass (`backfillPreviews`): the album lookup only, two
requests a record, `ITUNES_GAP_MS` (7s) apart, because iTunes allows about
twenty a minute per IP and live scans share it. Skipping iTunes outright was
tried first and found previews for 13% of 2,326 tracks; a preview is what the
Tracks view measures a BPM from, so whatever has no BPM after the backfill is
analysed there from its preview, as usual. Both writes are guarded: the
tracklist only lands while the record has none (adding a country, cover or
images only where there were none), the previews only if the tracklist is
unchanged since it was read. Owners who signed in most recently go first.

**A third pass, `backfillVersions`, takes what the first two left.** On one
700-record collection that was half the tracks, and looking at them most were
not missing from the stores: they were 12" singles and versions (Prince
"Kiss", D-Train "Music", Maze "Joy & Pain (Mix 1)"). Both matchers hard-reject
a candidate more than 45s from the Discogs duration, which a 12" extended mix
always is against the album version, and an album lookup cannot match a
single. For a BPM the album version is a fair source, so this pass searches
each bare track by `baseTitle` (version descriptors stripped, a REMIX never
stripped) with no duration test: Deezer first, then one iTunes song search at
`ITUNES_GAP_MS`. With no duration to check, Deezer's artist must agree
(`sameArtist`): a cover is not the same tempo. Then `inheritVersionBpms` gives
a version on the same record its sibling's BPM ("Music (Instrumental
Version)" from "Music", "Melodie Dub" from "En Mélodie"), with `bpmSource:
'version'`; remixes neither give nor take. It starts only once the album pass
has nothing left, and stamps `versionsCheckedAt`. Its preview may be a
different version of the song than the record's own: right for a tempo, worth
knowing if previews are ever presented as the record's own audio.

**The collection import also used to drop the release id**:
`recordFromRelease` read `release.id` and the collection import sends
`discogsId`, so 697 records were saved with none (no de-duplication on a second
import, no prices, nothing for the backfill to fetch). Fixed, and those ids
were recovered from each record's `sourceCoverUrl`: a Discogs image path is
base64 of `s3://discogs-database-images/R-<release id>-...`.

- **Auth lock**: `supabase.js` uses a **strictly serialising, bounded-wait** `navigator.locks` auth lock. Cross-context serialisation prevents refresh-token reuse revocation (the "session expired" sign-outs when a PWA window + tab share storage); a 5s cap means a hung holder degrades one call instead of freezing the app. supabase-js never re-enters an injected lock (its `_acquireLock` queues nested acquires internally), so no re-entrancy short-circuit is needed -- and an earlier same-tab short-circuit let refreshes bypass serialisation and replay stale tokens (caught by `stress/race.spec.mjs`; do not reintroduce it).
- **onAuthStateChange deadlock guard**: never `await` a supabase call inside the `onAuthStateChange` callback (`useAuth.js`). supabase-js awaits these callbacks while holding its auth lock; a query there calls `getSession()`, which waits on `initialize()`, which waits on the callback -- a circular wait that wedges the whole client on with-session boots (the historic "profile/admin/community missing until refresh" hydration bug). Dispatch follow-up work with `setTimeout(..., 0)`. Regression-tested by `stress/session.spec.mjs`.
- **Compilation track artists**: Discogs sends a per-track `artists` array on
  compilations; `trackArtist` (`api/lib/discogs.js`, unit-tested) keeps it. It
  is not only for display -- every preview and BPM lookup prefers it over the
  release artist, because searching "Various - Song Title" matches nothing, and
  writing a whole compilation into the shared `track_bpm` cache under "various"
  would pollute it for everyone. Note that `recordFromRelease`
  (`useCollection.js`) whitelists track fields: a field missing from that map
  survives the scan screen and then disappears on save.
- **User cover photos**: any image strip ends with an add-your-own tile
  (`AddCoverTile`). The upload goes to the same `covers` bucket as cached
  Discogs art, whose per-user RLS policies already exist in
  `supabase/storage.sql`, so there is no migration. A failed upload falls back
  to a local data URL so the photo is never lost.

  **That fallback used to say "it just does not sync", and that was wrong.**
  `dbInsert`/`dbUpdate` write the whole record blob, `images[]` included, so
  every fallback rode into Postgres and was re-downloaded by every device on
  every load, forever, with nothing ever retrying the upload. It reached 249
  photos and 64MB across six accounts, two thirds of the entire `records`
  table; one 906-record account was pulling a 43MB response on every open, 37MB
  of it base64. The visible symptom was "only my newest records appear, then
  the rest arrive a minute later". `promoteDataUrlCover` (`coverCache.js`) now
  drains them: the 25s retry loop moves two a tick into the bucket and swaps
  the data URL for the public URL. The data URL is only replaced once the
  upload has returned, so a storage outage still costs sync and not the photo.
- **Stats bars open the collection**: tapping a genre row, decade bar, label
  row or crate chip on the Stats tab focuses the collection on that slice,
  browsed in whichever view mode the user last used, exactly like a crate. A
  crate chip drives the crate filter that already exists rather than a second
  mechanism that looks the same. Because the stats are computed over the whole
  collection, opening one clears the search box and the other filter, or a bar
  reading 42 would land on fewer than 42 with nothing to explain the gap. The decade buckets live in
  `src/lib/collectionFocus.js` and are shared by the chart and the filter: two
  copies would drift, and the failure is quiet (a bar reading 42 that opens
  onto 39). The focus is owned by `CollectionView`, which unmounts on
  navigation, so the collection is always whole when you come back to it.
- **Four ways to add records**: the home screen has Scan as an acid pill
  and then Photos, File and Search as a row of three pills beneath it. Searching
  by name is one of the four, not a footnote under them: for anybody who knows
  what they own it is the fastest route in, and it used to be the faintest
  thing on the screen. All four sit above the fold on a 360x740 screen, which
  `stress/home.spec.mjs` now asserts rather than asking a human to remember
  when the heading block changes. The import itself is `useFileImport`
  (`src/components/FileImport.jsx`), shared with the account panel so both
  routes match and de-duplicate by identical rules.
- **The collection is the hero, not a card.** The home screen is a counter
  and four controls. The counter is the collection's size set big in the
  display serif, with the day it last grew beside it (`src/lib/homeStats.js`,
  unit-tested): the one thing on the screen only this person's crate can say.
  It replaced five glass panels, the biggest of which spent about 180px on an
  icon and six words. Picked from four auditioned layouts (a tracklist, a
  sleeve, a shutter, this counter). Rules there:
  - An empty collection shows **no counter at all** rather than a zero.
  - The labels are calendar days, not elapsed hours, so a record saved four
    minutes before midnight reads as "Yesterday" the moment the date turns.
  - The number is FILLED in the headline serif (Instrument Serif), chosen
    from four routes after a Fraunces outline shipped and was replaced: it is
    the one that reads as the rest of the app. The face has one weight, so its
    presence comes from size. If an outline is ever wanted back, note the
    trap from that version: Fraunces is a variable font with overlapping
    contours, so a bare `-webkit-text-stroke` draws every overlap as a stray
    line; paint the page colour over a 4px stroke (`paint-order: stroke
    fill`) instead.
  - It is sized for the longest it can be (196px to three characters, 140 to
    five, 115 to six, 97 beyond), and `stress/home.spec.mjs` checks "12,345" still fits a
    360px screen. The line under it wraps rather than truncating.
- **Acid marks the primary action, not every action, and never appears on
  the light page.** Scan is the one filled object, a full-width block; Photos,
  File and Search are three equal outlined tiles beneath it, each a title and
  a short line. In light mode Scan is ink with white type and there is no
  acid anywhere on the screen; acid is dark mode only. The four share one
  stroke icon set (`AddIcon`, `VinylVault.jsx`) rather than mixing glyphs
  from different libraries. Their type is the app's own: titles in the
  display serif, the short line in mono caps. Bold Hanken was tried and read
  as a different product dropped into the page. The File pill is gated on Selector and shows a lock rather than
  disappearing: a way in going missing is worse than one naming its price.
- **The import loader says where, how far and how long** (`ImportProgress.jsx`,
  shared by the Discogs collection import and both file-import routes). The
  Discogs wordmark (or a CSV outline) on the left, the Found Sound script on
  the right, and one hairline between them with a single light gliding across
  (`.fs-glide` in `index.css`; still under reduced motion). Under it, once each:
  the count, a two-tone bar (matched, and rows to check), and the time left.
  The time left is MEASURED from the run's own pace once it has three rows,
  and before that taken from the known pace (`PRIOR_SECONDS`): a Discogs
  collection is 100 records a request and done in seconds, a file is one
  lookup a row under `IMPORT_RATE_CAP` and a thousand rows is twenty minutes
  or more, so one fixed rate would lie about one of them. "Keeps going if you
  close the app" shows only for a server-side job (`fileBackground`): the
  in-browser fallback stops with the tab, and promising otherwise would lose
  somebody's run. `public/discogs-logo-white.png` is the user-supplied mark,
  keyed to white on transparent; light mode turns it black with a filter.
  Guarded by `stress/import.spec.mjs` and the unit test beside the component.
- **A list can be pasted, not just uploaded**: the account panel's import
  section takes a pasted list in the same formats as a file, because on a phone
  saving a file and then finding it in the picker is most of the work. Both
  routes funnel through one `importText` in `useFileImport`, so the row cap,
  the tracklist-shape check and the run itself cannot drift between them.
  Guarded by `stress/import.spec.mjs`, including that a pasted tracklist is
  questioned exactly like an uploaded one.
- **The import cap must stay visible**: one file adds up to `IMPORT_ROW_CAP`
  (`src/lib/importParse.js`, 1000) records, because the per-row Discogs lookup
  shares a rate limit with everyone else's scanning. The parser applies the cap
  by default; `useFileImport` deliberately parses with `Infinity` and caps
  itself, so it knows how many rows were left behind and says so in the result.
  It used to truncate silently at 500, which made a 900-record file finish
  looking exactly like a 500-record one that had succeeded.
- **A rate limit is never an answer about a record**: an unmatched import row
  is saved as a draft, so anything that reports "no match" decides what a
  record is. `/api/discogs-search` therefore answers **429** (not an empty
  200) when Discogs rate limits it, and reports the remaining budget so a long
  run can pace itself (`src/lib/importBudget.js`, unit-tested). The import
  waits out a 429 and retries the row; after a full 60s window it stops the
  run rather than drafting the rest of the file. Two things caused the
  original incident, and both must hold: a lookup that matches costs **one**
  Discogs request, with the fuzzy `q` query held back as a fallback and fired
  only when the targeted search comes up empty (`searchDiscogs`,
  `manual: true`); and the run is paced **per request, not per row**.
  `/api/discogs-search` reports both `remaining`
  (`X-Discogs-Ratelimit-Remaining`) and `requests` (what the lookup actually
  spent) for that reason: a row that misses costs two requests, so a list of
  obscure records paced per row runs at nearly double the budget and trips the
  limiter anyway. That was the second version of this bug. `IMPORT_RATE_CAP`
  (`src/lib/importBudget.js`) is 45 of the 60 a minute, leaving the rest for
  live scanning, and `createRateWindow` is a sliding-window backstop under the
  even pacing. Guarded by `stress/import.spec.mjs`.
- **A file that looks like a tracklist is questioned, not imported**: the
  parser reads column one as the artist, which is right for every ordinary
  export and exactly wrong for a release/track listing, where column one is the
  release and column two a track. That shape once produced 432 unmatchable
  drafts in a single upload before anyone noticed. `inspectImportShape`
  (`src/lib/importShape.js`, unit-tested) looks for the giveaways -- titles
  opening with a side and position ("B1."), a separator in the first column, an
  entry repeating once per track -- and the import stops to ask. The offer that
  matters is the third one: column one held the release all along, so
  `releasesFromTrackRows` reads the same file as records and the user imports
  those instead. Importing as it stands stays available, because being told
  what your own file is and not being allowed to proceed is worse than the
  mistake. Thresholds are deliberately not near-certain: asking about a good
  file costs one tap. Guarded by `stress/import.spec.mjs`, both ways round.
- **Duplicate drafts, and why they exist**: record identity is the Discogs
  release id, so an unmatched row (which has none) cannot be de-duplicated on
  import: upload the same file twice and every unmatched row lands twice.
  `planDraftDedupe` (`src/lib/draftDuplicates.js`, unit-tested) finds the
  redundant copies, drives "Remove duplicates" beside "Match unmatched", and
  follows two rules that must not be relaxed: an identified record always beats
  a draft (a draft is the copy that loses, never the other way round), and a
  bracketed suffix is part of the title, because with no release id to check
  against, "Acid Cowboy (Multi Culti)" and "Acid Cowboy" may well be different
  pressings and deleting a record cannot be undone.
- **An import outlives the tab that started it**: rows become a row in
  `public.import_jobs` (`supabase/import-jobs.sql`), `/api/import-worker`
  drains them with the service role, and a Vercel cron (`vercel.json`, every
  two minutes) re-claims anything unfinished. The tab that creates a job calls
  the worker once so it starts immediately, then only watches the job row, so
  a locked phone or a closed browser no longer abandons the rest of the list;
  reopening the app rejoins the same run. Double-processing is prevented by
  `claim_import_job` (`for update skip locked` + `locked_until`) -- a double
  claim would add every record twice, and a bulk import cannot be un-done.
  **The in-browser loop is still there and still maintained**: it is the
  fallback whenever the job insert fails (the migration has not been run on
  this database), so the two paths must keep producing the same records.
  `api/lib/importRecord.js` mirrors `recordFromRelease`'s whitelist for exactly
  that reason, checked by `api/lib/__tests__/import-record.test.js`.
- **Unmatched imports can only be repaired in place**: de-duplication keys on
  the Discogs release id (`addRecordsBulk`) and a draft has none, so importing
  the same file again adds a second copy of every unmatched row rather than
  fixing it. `retryUnmatched` (`useFileImport`) looks each draft up again and
  patches the existing record, reached from "Match unmatched" on the import
  result and in the account panel's import section.
- **Failed BPM lookups must be cached**: `detectBPM` (`VinylVault.jsx`) keys
  `bpmCache` by preview URL, and EVERY exit including the fetch failures must
  `bpmCache.set(previewUrl, null)`. Two failure paths once returned without
  caching, so a preview URL that no longer resolves was re-fetched on every
  render; the Tracks view's `triedRef` only guards a single mount, so
  navigating back and forth replayed the whole dead batch and put dozens of
  failing requests through `/api/audio-proxy` in seconds.
- **`audio-proxy` status codes carry meaning**: an upstream 4xx is a preview
  that has expired or been withdrawn, so it answers 404. Only a genuinely
  broken upstream is 502, and a hung one is 504. Returning 502 for a dead link
  turned an ordinary missing resource into a platform error alert.
- **Large single file**: all UI lives in `VinylVault.jsx`. When editing, use grep/search to navigate -- the file is ~3000 lines.
- **The Crates tab is a staggered glass wall** (`CrateTower.jsx`), picked in a
  hands-on audition (tower, glass, staggered, "same way") over the list of rows
  with an icon per action it replaced. Every crate is a tinted glass box in its
  own colour with its first four records' covers standing in it, named by the
  app's crate pill (`src/lib/pill.js`, now the ONE copy, shared with the crate
  chips; a long name wraps to a second line and keeps the pill's rounded ends).
  Columns follow the width, about one per 230px: two on a phone, at most FOUR
  on a desktop (five or six read as a sea of crates), every other column dropped by half a crate so no two share a row.
  As the page scrolls every crate turns the SAME way (mirrored columns were
  tried and read as fussy), face-on through the middle of the screen, written
  straight to the elements in one rAF; still under reduced motion. A tap opens
  the crate in the collection. Editing sits behind ONE icon per crate (three
  dots) or a long press: Rename, Colour (`CRATE_PALETTE`), Delete, which asks
  first and says the records stay. Each crate EASES toward
  its angle (`TURN_TAU`, timed in seconds) rather than being set to it: a mouse
  wheel scrolls in 100px notches and the wall turned in visible steps on
  desktop. Position is read off the cell, not the turning crate, whose own box
  changes with its turn. The glass front's backdrop blur is phone-only: one per
  crate, re-rendered every frame of a turn, was most of desktop's cost.
  Guarded by `stress/crate-tower.spec.mjs`.
- **Crate editing**: in the record detail panel (click a card in grid view),
  and from any track row on the Tracks tab. The carousel view is read-only for
  crates. **A crate holds records, not tracks** (`crates[]` lives on the
  record), so "Add to crate" on a track (`CrateAdder`, `VinylVault.jsx`, a plain
  plus: a badge counting the record's crates put a "1" on nearly every row of a
  filed collection and read as noise) files
  the RECORD the track is on, and its menu says so. Ticking a crate adds that
  one name to that one record and ticking it again takes it off; a new crate
  typed into the menu lands on that record only. The menu is portalled to the
  body because the rows use `content-visibility`, which contains paint and
  would clip a menu drawn inside a row. Guarded by `stress/tracks.spec.mjs`.
- **The Tracks BPM panel is a mixer** (the "Mixer hardware" audition): an LED
  ladder per 5 BPM band, lit in range (tap one to snap to that band); fader
  caps (`.bpm-fader` in `index.css`) on a slotted track with a tick every 5
  BPM; the range in a display window to one decimal; and tempo presets
  (`BPM_PRESETS`) named with Discogs' style names, so they stay English. The
  handles are still real range inputs underneath, so keys and screen readers
  work. Acid in dark only; in light the lit LEDs, window and track are ink.
- **Community profile routing**: which profile is open lives in
  `history.state.u`, **never in the address bar**. `?u=` is accepted only as an
  inbound shared link, consumed once, and stripped on the first render. Putting
  it in the URL made the browser's own restore behaviour a bug: tap a profile,
  switch away, and the tab the phone restores hours later reopens a stranger's
  profile. Guarded by `stress/profile-link.spec.mjs`. Sharing is unaffected --
  the share button builds its link from `window.location.origin`.
- **The active nav tab must not be the faintest one**: the header's active tab
  is drawn from the artwork accent, and `reset()` parks that accent at a pale
  grey until a cover is read, so on any scan screen before a record loads the
  tab you were on was lighter than the three you were not -- it read as
  disabled. `legibleAccentRGB` (`src/lib/accentContrast.js`, unit-tested)
  clamps the accent's luminance for the current theme before the header uses
  it. The thresholds are set against the INACTIVE tabs, not against the page:
  readable is not enough, the active tab has to be the strongest of the row.
  Clamping rather than replacing keeps the hue, so a record with a strong
  cover still tints its own chrome.
- **Saving a release you already own asks first.** Identity is the Discogs
  release id, and the save used to merge into the existing record silently,
  IN PLACE, saying only "Saved": the record stayed wherever the first copy
  had been filed, so in "recently added" it looked as if the save had failed.
  One user saved a record owned since months earlier several times, then
  re-identified a different record onto the same release to make it stick,
  which made a real duplicate. Save now raises a sheet
  (`DuplicateSheet.jsx`, `data-already-owned`), "You already have this one",
  with the owned copy (and the day it was added) beside this scan, so the
  answer is visible before the question. "Don't add it", a tap outside or
  Escape saves nothing; "Add a second copy" adds a SECOND record (`addRecord(..., { asCopy: true })`, which
  skips the merge) and leaves the first and its crates untouched. Batch and
  disambiguation saves still merge, and a merge now moves the record to the
  front. Re-identify onto a release already filed says how many copies there
  now are (not refused: owning two copies is real). Ids compare as strings:
  the database stores them as strings, and a numeric id from a pick slipped
  past `===`. Guarded by `stress/resave.spec.mjs`.
- **Back to results**: picking the wrong pressing is easy, and the list Discogs
  returned has already been fetched, so going back to it costs no network and
  no rate-limit quota. `priorSearch` (`VinylVault.jsx`) holds the last list the
  user chose from and which screen showed it, so the button returns to the scan
  disambiguation grid or to the manual search with its results and its query
  still filled in. `reset()` clears it: the pressings offered for the last
  record are not offers about the next one. Shown only when there was a real
  choice (more than one result). Guarded by `stress/import.spec.mjs`, which
  asserts the return costs zero extra Discogs requests.
- **Country carries a flag, and can be searched on**: `countryLabel`
  (`src/lib/countryFlag.js`, unit-tested) prefixes the flag emoji on every
  candidate card, in the disambiguation grid and the manual search alike,
  because country is what tells a UK pressing from a German one. The manual
  search has a country field whose suggestions (`DISCOGS_COUNTRIES`) are
  Discogs' own strings, ordered by how often each actually occurs in a real
  collection -- read from the database, not assumed, because "United Kingdom"
  instead of "UK" narrows the search to nothing. It is still free text, so a
  country not on the list is searchable. The value reaches the **targeted**
  Discogs query only, never the fuzzy fallback, which exists for when the
  targeted search was too narrow.
  Discogs also combines territories ("UK, Europe & US"), which renders as one
  flag each. Two rules there: the whole string is matched before splitting,
  or "Trinidad & Tobago" becomes two countries; and a combination is
  all-or-nothing, so "France & Benelux" keeps its plain name rather than
  showing a lone French flag and reading as a French pressing. Yugoslavia, the
  USSR and the GDR deliberately get no flag rather than a successor's.
- **Batch scan**: assigns no crates automatically -- crates are user-organisational only.
- **Smart crates**: two runs. `mode: 'full'` sorts the whole collection from
  scratch and replaces the suggestion list. `mode: 'unfiled'` (the default action
  once a collection has been sorted once) sends only records in **no crate at
  all**, passes the existing crates with their descriptions, and asks Claude to
  file into those first. A record the user filed by hand is never sent and never
  touched. Applying a run only ever ADDS crate names, so a bad run costs a
  tidy-up, never a record (`stress/crates.spec.mjs`). Descriptions are persisted
  in `vv_smart_crate_meta` because the next unfiled run needs them to file
  accurately; `vv_smart_crate_names` is still written for backwards
  compatibility. Claude is told to leave a record unfiled rather than force a
  weak grouping, so partial coverage is normal -- the results modal says so
  explicitly ("Filed 42 of 58 records") because silence read as a bug.
