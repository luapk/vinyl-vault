// Geometry for the crate dig, the Lab's 3D carousel: records standing upright
// in a crate, seen from slightly above, flicked forward one at a time.
//
// Everything is a function of d, a record's distance from the scrub position
// (0 is the record being looked at, positive is further back in the crate,
// negative has already been flicked forward). Pure, so it is unit-tested and
// so the render loop can call it sixty times a second without allocating
// anything it does not hand straight to a style.

// One sleeve is S pixels square. These are fractions of S.
export const BACK_GAP = 0.17;    // depth between records further back
export const BACK_RISE = 0.055;  // extra lift per record back, so their tops read as a stack
export const LIFT = 0.15;        // how far the current record rises out of the crate
export const TIP = 84;           // degrees a flicked record falls toward the viewer
export const AHEAD = 7;          // records rendered behind the current one
export const BEHIND = 2;         // flicked records still in view

export function cardPose(d, S) {
  const lift = Math.max(0, 1 - Math.abs(d)) * LIFT * S;
  if (d >= 0) {
    return {
      y: -lift - d * BACK_RISE * S,
      z: -d * BACK_GAP * S,
      rx: Math.min(d, 1) * 9,              // records behind lean back a touch
      opacity: d > AHEAD - 1 ? Math.max(0, AHEAD - d) : 1,
      shade: Math.min(0.6, d * 0.11),      // further back is darker, cheaper than a filter
      zIndex: 500 - Math.round(d * 10),
    };
  }
  const t = -d;                            // 0..BEHIND: how far through the flick
  return {
    y: -lift,
    z: t * 0.06 * S,
    rx: -Math.min(t, 1) * TIP,             // hinged at the base, the top falls toward you
    opacity: Math.max(0, 1 - Math.max(0, t - 0.85) * 1.15),
    shade: Math.min(0.5, t * 0.35),
    zIndex: 700 + Math.round(t * 10),
  };
}

// Sort key for the dividers: "The Beatles" files under B, as in a shop.
export function digKey(artist) {
  return String(artist || '').trim().replace(/^the\s+/i, '').toUpperCase();
}

export function digLetter(artist) {
  const c = digKey(artist).charAt(0);
  return /[A-Z]/.test(c) ? c : '#';
}

// Artist order, A to Z, numbers and symbols first under '#'.
export function digSort(records) {
  return [...records].sort((a, b) => {
    const la = digLetter(a.artist), lb = digLetter(b.artist);
    if (la !== lb) return la === '#' ? -1 : lb === '#' ? 1 : la.localeCompare(lb);
    return digKey(a.artist).localeCompare(digKey(b.artist)) || String(a.title || '').localeCompare(String(b.title || ''));
  });
}

// Where each letter starts: { letter, index } in order, one per letter present.
export function dividers(sorted) {
  const out = [];
  let last = null;
  sorted.forEach((r, i) => {
    const l = digLetter(r.artist);
    if (l !== last) { out.push({ letter: l, index: i }); last = l; }
  });
  return out;
}

// A divider tab's horizontal position across the sleeve, A at the left edge,
// Z at the right, the way shop dividers are staggered so every one shows.
export function tabOffset(letter) {
  if (letter === '#') return 0;
  return (letter.charCodeAt(0) - 65) / 25;
}

// Where a flick comes to rest: the current position carried on by its
// velocity (records per ms), rounded to a whole record and kept in range.
//
// Tuned for stickiness. A release slower than FLICK_MIN is not a flick at
// all and lands on the nearest record; a real flick coasts a short way and
// never more than FLICK_MAX records, so a nervous thumb cannot send the stack
// spinning past what it was looking for.
export const FLICK_MIN = 0.0025;   // records per ms
export const FLICK_MAX = 5;        // records one flick can carry
export function flickTarget(pos, velocity, count, coast = 150) {
  const here = Math.round(pos);
  if (Math.abs(velocity) < FLICK_MIN) return Math.max(0, Math.min(count - 1, here));
  const carry = Math.max(-FLICK_MAX, Math.min(FLICK_MAX, velocity * coast));
  const target = Math.round(pos + carry);
  return Math.max(0, Math.min(count - 1, target));
}

// Magnetic detents for a drag. Maps the raw drag position r (in records) to
// the displayed one: slow at every whole record and fast between them, so a
// record settles under the finger and the next one snaps in rather than
// sliding past. Whole and half records map to themselves, so it never drifts.
export const DETENT = 0.65;        // 0 is linear; towards 1, stickier
export function detent(r, strength = DETENT) {
  return r - (strength / (2 * Math.PI)) * Math.sin(2 * Math.PI * r);
}

// How far a finger travels for one record, as a fraction of the sleeve.
export const DRAG_PER_RECORD = 0.9;

// The intro camera for carousel C: start wide and swung round to the side,
// orbit round the selection, then zoom in. The orbit leads and the zoom lags,
// which is what makes it read as a camera move rather than a scale-up. The
// pulled record slides out over the last stretch, as the camera arrives.
export const CAM_REST = { ry: -32, rx: -18, scale: 1, tx: -0.3, ty: -0.02 };
export const CAM_START = { ry: -82, rx: -34, scale: 0.58, tx: -0.22, ty: 0.1 };
export const INTRO_MS = 1600;

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const mix = (a, b, k) => a + (b - a) * k;

export function introCamera(t) {
  const orbit = easeInOut(span(t, 0, 0.78));
  const zoom = easeInOut(span(t, 0.3, 1));
  return {
    ry: mix(CAM_START.ry, CAM_REST.ry, orbit),
    rx: mix(CAM_START.rx, CAM_REST.rx, orbit),
    scale: mix(CAM_START.scale, CAM_REST.scale, zoom),
    tx: mix(CAM_START.tx, CAM_REST.tx, zoom),
    ty: mix(CAM_START.ty, CAM_REST.ty, zoom),
    pull: easeInOut(span(t, 0.62, 1)),
  };
}

// Tilting the phone turns the camera: tilt left and the row is seen more side
// on, tilt right and it comes more face-on. delta is the phone's left-right
// tilt (DeviceOrientationEvent.gamma) away from where it was held when the
// carousel opened, in degrees; the result is added to the camera's ry. It
// eases out rather than stopping dead, so it never swings the stack past
// TILT_RANGE however far the phone goes.
export const TILT_RANGE = 12;      // most the camera turns, degrees
export const TILT_FULL = 20;       // phone tilt that gets most of the way there
export function tiltOffset(delta) {
  if (!Number.isFinite(delta)) return 0;
  return TILT_RANGE * Math.tanh(delta / TILT_FULL);
}

// ----- Carousel C: the angled stack -----------------------------------------
// The same records seen from above and to one side, standing on edge in one
// long row that bends in a gentle arc, the record in view at its apex. That
// record slides SIDEWAYS part way out of the row and lifts a touch; its
// neighbours part to open a gap for it.
//
// It stays PARALLEL to the rest. It used to turn toward the camera as it came
// out, and a turned sleeve swept its edges through the records beside it. The
// legibility now comes from the whole scene being turned more face-on, not
// from turning the one record, so nothing can intersect: every sleeve is at
// most ISO_ARC off its neighbour's angle, far too little to reach across the
// gap between them (asserted in the tests).

export const ISO_GAP = 0.11;      // spacing between records along the arc
export const ISO_ARC = 0.045;     // radians the row bends per record (about 2.6 degrees)
export const ISO_SLIDE = 0.62;    // how far the record in view slides out of the row
export const ISO_LIFT = 0.05;     // and how far it rises as it does
export const ISO_OPEN = 0.07;     // the gap its neighbours open for it
export const ISO_STEP_ASIDE = 0.5; // how far the records in front of it move aside
export const ISO_AHEAD = 11;      // records rendered behind the one in view
export const ISO_BEHIND = 3;      // records rendered in front of it

const smooth = (t) => t * t * (3 - 2 * t);
const ISO_R = ISO_GAP / ISO_ARC;  // the arc's radius, in sleeves

export function isoPose(d, S, pullGain = 1) {
  const a = Math.abs(d);
  const pull = (a < 1 ? smooth(1 - a) : 0) * pullGain;
  // Neighbours move apart along the row, most at the gap and to nothing two
  // records away; at the record itself this term is zero, so a scrub through
  // it never jumps.
  const near = Math.max(0, 1 - a / 2);
  const part = Math.sign(d) * ISO_OPEN * near * (1 - pull);
  // Position on the arc: the apex (d = 0) is nearest the camera side, and the
  // row bends away from it both ways. Each sleeve faces along the arc.
  // The records IN FRONT of it also step aside, the other way: with the scene
  // turned face-on, the one just in front otherwise covers the left of the
  // cover the carousel is showing. Zero at the record itself, so continuous.
  const aside = d < 0 ? -ISO_STEP_ASIDE * Math.max(0, 1 - a / 4) * (1 - pull) : 0;
  const phi = d * ISO_ARC;
  const ax = -ISO_R * (1 - Math.cos(phi));
  const az = -ISO_R * Math.sin(phi);
  let opacity = 1;
  if (d > ISO_AHEAD - 1) opacity = Math.max(0, ISO_AHEAD - d);
  if (d < -(ISO_BEHIND - 1)) opacity = Math.max(0, ISO_BEHIND + d);
  return {
    x: (ax + aside + pull * ISO_SLIDE) * S,   // the slide is toward the camera side, clear of the records in front
    y: -pull * ISO_LIFT * S,
    z: (az - part) * S,
    ry: phi * 180 / Math.PI,
    rx: 0,
    opacity,
    // Off the apex, both ways, a record dims: the one in prime position is the
    // brightest thing in the row.
    shade: Math.min(0.5, a * 0.07),
  };
}

// ----- Cover flow: the landscape and desktop carousel --------------------------
// One row across the screen, the record in view face-on in the middle, the
// rest turned to FACE THE MIDDLE: on either side a sleeve's inner edge (the
// one nearer the record in view) is further away and its outer edge nearer,
// so the row fans open toward you like sleeves flicked apart in a rack, and
// curves gently toward you at both ends. The first version turned them the
// other way, inner edge forward, and the row read as the sides of a line of
// cubes. Moving a record to the middle swings it from facing in to face-on.
//
// It is NOT a shared 3D scene, unlike the angled stack. A record turning from
// face-on to the side angle sweeps through its neighbours mid-scrub whatever
// the spacing, and in a real 3D scene that shows as sleeves cutting through
// each other. Each record is drawn flat in its own plane instead, nearest the
// middle on top (zIndex), the way cover flow has always been drawn, so they
// overlap but never intersect. Each sleeve's inner edge is behind the one
// before it, so the depth the eye reads agrees with that order.

export const FLOW_ROT = 52;       // degrees a record on either side is turned, toward the middle
export const FLOW_GAP = 0.80;     // centre of the record in view to its first neighbour, in sleeves
export const FLOW_STEP = 0.24;    // spacing of the records beyond that
export const FLOW_BACK = 0.40;    // how far the first neighbour sits behind the record in view
export const FLOW_CURVE = 0.035;  // each one after that comes this much forward: the row curves toward you
export const FLOW_FRONT = 0.32;   // the record in view comes forward: the biggest thing in the row
export const FLOW_SIDE = 8;       // records rendered either side
export const FLOW_PERSPECTIVE = 4; // the camera's distance, in sleeves

export function flowPose(d, S) {
  const a = Math.abs(d), s = Math.sign(d);
  const e = smooth(Math.min(a, 1));
  const past = Math.max(0, a - 1);
  const x = s * (e * FLOW_GAP + past * FLOW_STEP);
  const z = (1 - e) * FLOW_FRONT - e * FLOW_BACK + past * FLOW_CURVE;
  let opacity = 1;
  if (a > FLOW_SIDE - 1) opacity = Math.max(0, FLOW_SIDE - a);
  return {
    x: x * S, y: 0, z: z * S,
    // CSS rotateY(a) sends a point at local x to depth -x sin(a). A record to
    // the right has its inner edge at local -x, so a NEGATIVE angle sends that
    // edge away: every record turns to face the middle.
    ry: -s * e * FLOW_ROT,
    rx: 0,
    opacity,
    shade: Math.min(0.45, e * 0.18 + past * 0.03),
    zIndex: 1000 - Math.round(a * 100),
  };
}
