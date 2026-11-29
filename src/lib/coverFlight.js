// The cover's flight from the carousel into the record detail: one move, not
// a cut.
//
// The carousel hands over everything that puts its cover where it is on
// screen: the stage's perspective, the scene's camera, the record's own 3D
// transform and its box. The camera and the record are collapsed here into
// ONE transform, and the flight is a single animation from it to a flat one on
// the detail's cover, under the same perspective the carousel used. Two
// mistakes this avoids, both made once:
//   - Animating the camera and the record separately: their sum took a bent
//     path that lurched at the start, and it read as jerky.
//   - Folding the PERSPECTIVE into that one matrix too: a browser
//     interpolates a projective matrix by its parts, and the perspective part
//     passing through its in-between values blew the cover up to several
//     times the screen for a few frames mid-flight.
// So the perspective stays put, on the overlay, and only position, rotation
// and scale move: those always travel in a clean line.
//
// The move itself: the cover lifts a touch toward you and its shadow deepens
// (picked up), then glides and settles onto the detail cover, easing in
// softly and out long. With no rotation and no depth left at the end there is
// nothing for perspective to project, so the last frame lands exactly on the
// real cover, which is shown only then, once it has decoded.
//
// The detail fades in behind the cover, a beat later. It must not slide: the
// landing spot is measured when the flight starts.

const DURATION = 720;
const EASE = 'cubic-bezier(0.32, 0, 0.12, 1)';   // soft start, long settle
const LIFT_AT = 0.16;                             // where the lift peaks, as a fraction of the flight
const LIFT = 1.045;                               // how much the cover grows as it is picked up
const TARGET = '[data-detail-cover]';
const TARGET_RADIUS = 12;                          // the detail cover's rounded-xl

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const px = (v) => parseFloat(v) || 0;

function parse(t) {
  if (!t || t === 'none') return new DOMMatrix();
  try { return new DOMMatrix(t); } catch { return new DOMMatrix(); }
}

// The camera and the record as one affine transform (no perspective in it),
// relative to the stage's top left, for an element laid out at (0,0) with
// transform-origin 0 0. The perspective is applied by the overlay itself.
function startMatrix(o) {
  const W = o.stageRect.width, H = o.stageRect.height;
  const [ox, oy] = o.originPx;
  const b = o.box;
  return new DOMMatrix().translate(W / 2, H / 2).multiply(parse(o.sceneTransform)).translate(-W / 2, -H / 2)
    .multiply(new DOMMatrix().translate(b.left + ox, b.top + oy).multiply(parse(o.cardTransform)).translate(-ox, -oy));
}

// Whichever perspective the carousel draws with: the stage's (angled stack)
// or the scene's (cover flow). Never both, in either.
function camera(o) {
  if (px(o.stagePerspective)) return { perspective: o.stagePerspective, perspectiveOrigin: o.stagePerspectiveOrigin };
  if (px(o.scenePerspective)) return { perspective: o.scenePerspective, perspectiveOrigin: o.scenePerspectiveOrigin };
  return {};
}

const css = (m) => `matrix3d(${Array.from(m.toFloat64Array()).map(v => +v.toFixed(6)).join(',')})`;

export function flyCover(origin) {
  if (!origin || !origin.src || reduced() || typeof document === 'undefined' || typeof DOMMatrix === 'undefined') return;
  const st = origin.stageRect, size = origin.box.size;
  const M = startMatrix(origin);

  const overlay = document.createElement('div');
  overlay.setAttribute('data-cover-flight', '');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed', left: `${st.left}px`, top: `${st.top}px`, width: `${st.width}px`, height: `${st.height}px`,
    zIndex: '60', pointerEvents: 'none', overflow: 'visible', ...camera(origin),
  });
  const card = document.createElement('div');
  Object.assign(card.style, {
    position: 'absolute', left: '0px', top: '0px', width: `${size}px`, height: `${size}px`,
    transformOrigin: '0 0', transform: css(M), willChange: 'transform',
    borderRadius: '5px', overflow: 'hidden', background: '#16161a',
    boxShadow: '0 10px 30px -12px rgba(0,0,0,0.8)',
  });
  const img = document.createElement('img');
  img.src = origin.src; img.alt = '';
  Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover', display: 'block' });
  card.appendChild(img); overlay.appendChild(card);
  document.body.appendChild(overlay);
  // the carousel's own cover is now the one in the air
  if (origin.sourceEl) origin.sourceEl.style.visibility = 'hidden';

  let target = null, tries = 0, done = false;
  const finish = () => {
    if (done) return; done = true;
    if (target) target.style.visibility = '';
    if (origin.sourceEl) origin.sourceEl.style.visibility = '';
    // a frame later, so the real cover has painted before the copy goes
    requestAnimationFrame(() => overlay.remove());
  };

  const launch = () => {
    // Found before the detail has painted: hide its cover, fade it in behind.
    target.style.visibility = 'hidden';
    target.closest('.fixed')?.animate?.(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: DURATION * 0.75, delay: DURATION * 0.12, easing: 'ease-out', fill: 'backwards' },
    );
    const tr = target.getBoundingClientRect();
    const k = tr.width / size;
    const E = new DOMMatrix().translate(tr.left - st.left, tr.top - st.top).scale(k);
    // picked up: the same shape, a touch bigger about its own centre
    const L = M.multiply(new DOMMatrix().translate(size / 2, size / 2).scale(LIFT).translate(-size / 2, -size / 2));
    const r = `${(TARGET_RADIUS / k).toFixed(2)}px`;
    card.animate([
      { offset: 0, transform: css(M), borderRadius: '5px', boxShadow: '0 10px 30px -12px rgba(0,0,0,0.8)' },
      { offset: LIFT_AT, transform: css(L), borderRadius: '6px', boxShadow: '0 34px 60px -20px rgba(0,0,0,0.75)' },
      { offset: 1, transform: css(E), borderRadius: r, boxShadow: '0 6px 18px -6px rgba(0,0,0,0.35)' },
    ], { duration: DURATION, easing: EASE, fill: 'forwards' }).finished.then(() => {
      const real = target.querySelector('img');
      const ready = real && real.decode ? real.decode().catch(() => {}) : Promise.resolve();
      Promise.race([ready, new Promise(res => setTimeout(res, 250))]).then(finish);
    }, finish);
  };

  const look = () => {
    target = document.querySelector(TARGET);
    if (target) return launch();
    if (++tries > 30) { finish(); return; }          // the detail never came: put everything back
    requestAnimationFrame(look);
  };
  // The detail opens in the same tick as this call; it has not rendered yet.
  queueMicrotask(() => requestAnimationFrame(look));
  setTimeout(finish, DURATION + 1500);                // never leave a copy on screen
}
