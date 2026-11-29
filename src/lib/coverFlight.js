// The cover's flight from the carousel into the record detail: one move, not
// a cut. The carousel hands over everything that puts its cover where it is on
// screen (the stage's perspective, the scene's camera, the record's own 3D
// transform); this rebuilds that chain in an overlay, so the first frame is
// the carousel's own cover, pixel for pixel, then animates the scene to no
// camera at all and the record onto the detail's cover. With no rotation and
// no depth left at the end, perspective has nothing to project, so the last
// frame lands exactly on the real cover, which is shown only then.
//
// The detail itself fades in around the flight rather than appearing at once.
// It must not slide while it does: the landing spot is measured when the
// flight starts, and a sheet still moving would leave the cover landing
// beside it.

const DURATION = 460;
const EASE = 'cubic-bezier(0.2, 0.75, 0.15, 1)';
const TARGET = '[data-detail-cover]';
const TARGET_RADIUS = 12;        // the detail cover's rounded-xl

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function flyCover(origin) {
  if (!origin || !origin.src || reduced() || typeof document === 'undefined') return;
  const { stageRect: st } = origin;

  const overlay = document.createElement('div');
  overlay.setAttribute('data-cover-flight', '');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed', left: `${st.left}px`, top: `${st.top}px`, width: `${st.width}px`, height: `${st.height}px`,
    zIndex: '60', pointerEvents: 'none', overflow: 'visible',
    perspective: origin.stagePerspective, perspectiveOrigin: origin.stagePerspectiveOrigin,
  });
  const scene = document.createElement('div');
  Object.assign(scene.style, {
    position: 'absolute', inset: '0', transformStyle: origin.sceneStyle, transform: origin.sceneTransform,
    perspective: origin.scenePerspective, perspectiveOrigin: origin.scenePerspectiveOrigin,
  });
  const card = document.createElement('div');
  const b = origin.box;
  Object.assign(card.style, {
    position: 'absolute', left: `${b.left}px`, top: `${b.top}px`, width: `${b.size}px`, height: `${b.size}px`,
    transformOrigin: origin.transformOrigin, transform: origin.cardTransform,
    borderRadius: '5px', overflow: 'hidden', background: '#16161a',
    boxShadow: '0 18px 40px -16px rgba(0,0,0,0.8)', backfaceVisibility: 'hidden',
  });
  const img = document.createElement('img');
  img.src = origin.src; img.alt = '';
  Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover', display: 'block' });
  card.appendChild(img); scene.appendChild(card); overlay.appendChild(scene);
  document.body.appendChild(overlay);
  // the carousel's own cover is now the one in the air
  if (origin.sourceEl) origin.sourceEl.style.visibility = 'hidden';

  let target = null, sheet = null, tries = 0, done = false;
  const finish = () => {
    if (done) return; done = true;
    if (target) target.style.visibility = '';
    if (origin.sourceEl) origin.sourceEl.style.visibility = '';
    // a frame later, so the real cover has painted before the copy goes
    requestAnimationFrame(() => overlay.remove());
  };

  const launch = () => {
    // Found before the detail has painted: hide its cover, fade it in.
    target.style.visibility = 'hidden';
    sheet = target.closest('.fixed');
    sheet?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: DURATION * 0.7, easing: 'ease-out' });
    const tr = target.getBoundingClientRect();
    const k = tr.width / b.size;
    const [ox, oy] = origin.originPx;
    const tx = (tr.left - st.left) - (b.left + ox) + k * ox;
    const ty = (tr.top - st.top) - (b.top + oy) + k * oy;
    const end = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px) scale(${k.toFixed(4)})`;
    const opts = { duration: DURATION, easing: EASE, fill: 'forwards' };
    scene.animate([{ transform: origin.sceneTransform || 'none' }, { transform: 'none' }], opts);
    card.animate([
      { transform: origin.cardTransform, borderRadius: '5px' },
      { transform: end, borderRadius: `${(TARGET_RADIUS / k).toFixed(2)}px` },
    ], opts).finished.then(() => {
      const real = target.querySelector('img');
      const ready = real && real.decode ? real.decode().catch(() => {}) : Promise.resolve();
      Promise.race([ready, new Promise(r => setTimeout(r, 250))]).then(finish);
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
