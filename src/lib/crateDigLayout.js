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
//
// It opens SIDE ON, close and low, with the row running away from you like a
// crate seen end on, and the records nearest the camera are dealt into it one
// after another (dealIn) before the camera moves. Then it orbits round to rest
// at 45 degrees. It used to open wide and swung round and rest at 32, more
// face-on; 45 reads as a row of records rather than a wall of covers.
export const CAM_REST = { ry: -45, rx: -15, scale: 0.94, tx: -0.24, ty: 0 };
export const CAM_START = { ry: -86, rx: -8, scale: 0.92, tx: -0.12, ty: 0.02 };

// The deal: the DEAL_COUNT records nearest the camera drop into their slots,
// nearest first, DEAL_STEP apart, each taking DEAL_DUR with a small overshoot.
export const DEAL_COUNT = 20;
export const DEAL_STEP = 35;       // ms between one record and the next
export const DEAL_DUR = 300;       // ms each record takes to land
export const DEAL_MS = DEAL_STEP * (DEAL_COUNT - 1) + DEAL_DUR;
export const INTRO_MS = DEAL_MS + 1700;
const DEAL_SPLIT = DEAL_MS / INTRO_MS;   // the share of the intro the deal takes

// Where a record is in the deal, ms into the intro. order 0 lands first.
// lift is in sleeves above its slot; a record not yet dealt is invisible.
const backOut = (k) => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
export function dealIn(order, ms) {
  if (order < 0 || order >= DEAL_COUNT) return { lift: 0, opacity: order < 0 ? 1 : (ms >= DEAL_MS ? 1 : 0) };
  const k = Math.max(0, Math.min(1, (ms - order * DEAL_STEP) / DEAL_DUR));
  return { lift: (1 - backOut(k)) * 1.1, opacity: Math.min(1, k * 4) };
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const mix = (a, b, k) => a + (b - a) * k;

export function introCamera(t) {
  // Held side on while the records deal in, then the orbit, the zoom a beat
  // behind it, and the pull as the camera arrives.
  const orbit = easeInOut(span(t, DEAL_SPLIT, DEAL_SPLIT + (1 - DEAL_SPLIT) * 0.8));
  const zoom = easeInOut(span(t, DEAL_SPLIT + (1 - DEAL_SPLIT) * 0.2, 1));
  return {
    ry: mix(CAM_START.ry, CAM_REST.ry, orbit),
    rx: mix(CAM_START.rx, CAM_REST.rx, orbit),
    scale: mix(CAM_START.scale, CAM_REST.scale, zoom),
    tx: mix(CAM_START.tx, CAM_REST.tx, zoom),
    ty: mix(CAM_START.ty, CAM_REST.ty, zoom),
    pull: easeInOut(span(t, DEAL_SPLIT + (1 - DEAL_SPLIT) * 0.75, 1)),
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
export const ISO_STEP_ASIDE = 0.5; // (kept for the tests' scale) the least a record in front must clear
export const ISO_EXIT = 3.2;      // a record you flip past slides this far left (sleeves): off the screen
export const ISO_AHEAD = 20;      // records rendered behind the one in view (the deal fills DEAL_COUNT)
export const ISO_BEHIND = 2;      // records rendered in front of it (sliding off, or about to slide back)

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
  // ONE stack. Ahead of the record in view the row bends away in an arc. A
  // record you flip past does not pile up or fade: it slides, solid, off the
  // left of the screen, and flipping back slides it in again. (Two piles, or
  // see-through records on the left, both read as clutter in testing.)
  let x, z, ry;
  if (d >= 0) {
    const phi = d * ISO_ARC;
    x = -ISO_R * (1 - Math.cos(phi));
    z = -ISO_R * Math.sin(phi) - part;
    ry = phi * 180 / Math.PI;
  } else {
    const k = Math.min(1, a);
    x = -ISO_EXIT * smooth(k) - Math.max(0, a - 1) * ISO_EXIT;
    z = 0.25 * k + 0.05 * Math.max(0, a - 1) - part;
    ry = 0;
  }
  let opacity = 1;
  if (d > ISO_AHEAD - 1) opacity = Math.max(0, ISO_AHEAD - d);
  if (d <= -ISO_BEHIND) opacity = 0;
  return {
    x: (x + pull * ISO_SLIDE) * S,   // the slide is toward the camera side
    y: -pull * ISO_LIFT * S,
    z: z * S,
    ry,
    rx: 0,
    opacity,
    // Off the apex a record recedes: the one in prime position is the
    // brightest thing in the row.
    shade: d < 0 ? 0 : Math.min(0.5, a * 0.07),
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

// The showcase (picked in an audition over the old cover flow made solid,
// and a shelf of spines): records are real sleeves with a spine, and the row
// either side stands nearly edge-on so what you browse is spines, each in its
// record's colour with artist and title. The record in view comes forward
// turned three-quarters (FLOW_CENTRE_RY), so its cover, spine and thickness
// show at once, the way a record is held up in a shop; a tap turns it over.
// Each sleeve is still drawn in its own plane in zIndex order (see above), so
// boxes overlap but never cut through each other mid-scrub.
export const FLOW_ROT = 80;        // degrees a record on either side is turned, toward the middle
export const FLOW_GAP = 0.714;     // centre of the record in view to its first neighbour, in sleeves
export const FLOW_STEP = 0.086;    // spacing of the spines beyond that
export const FLOW_LEFT = 0.057;    // the left side sits a touch further out: the record in view turns that way
export const FLOW_BACK = 0.05;     // how far the first neighbour sits behind the plane
export const FLOW_RECEDE = 0.014;  // each spine after that sits this much further back
export const FLOW_FRONT = 0.46;    // the record in view comes forward: the biggest thing in the row
export const FLOW_CENTRE_X = 0.036; // and sits a touch right of centre, balancing its turn
export const FLOW_CENTRE_RY = -26; // its three-quarter turn, showing its right-hand spine
export const FLOW_CENTRE_RX = 4;   // and a slight lean back
export const FLOW_THICK = 0.016;   // sleeve thickness, in sleeves: 5mm on a 315mm sleeve. 0.032 read as a CD case
export const FLOW_SIDE = 12;       // records rendered either side
export const FLOW_PERSPECTIVE = 4; // the camera's distance, in sleeves

export function flowPose(d, S) {
  const a = Math.abs(d), s = Math.sign(d);
  const e = smooth(Math.min(a, 1));
  const past = Math.max(0, a - 1);
  const side = s * FLOW_GAP + (s < 0 ? -FLOW_LEFT : 0);
  const x = (1 - e) * FLOW_CENTRE_X + e * side + s * past * FLOW_STEP;
  const z = (1 - e) * FLOW_FRONT - e * FLOW_BACK - past * FLOW_RECEDE;
  let opacity = 1;
  if (a > FLOW_SIDE - 1) opacity = Math.max(0, FLOW_SIDE - a);
  return {
    x: x * S, y: 0, z: z * S,
    // CSS rotateY(a) sends a point at local x to depth -x sin(a). A record to
    // the right has its inner edge at local -x, so a NEGATIVE angle sends that
    // edge away: every record turns to face the middle, and so shows the
    // spine on its outer side.
    // A record leaving to the LEFT rolls over instead, the long way round
    // (to -(180 + FLOW_ROT), which is FLOW_ROT mirrored), so its back comes
    // round on the way out and it rests on the left with its back edge
    // showing. Tied to position, not speed: stop half way and the back holds.
    ry: s < 0
      ? (1 - e) * FLOW_CENTRE_RY - e * (180 + FLOW_ROT)
      : (1 - e) * FLOW_CENTRE_RY + e * -s * FLOW_ROT,
    rx: (1 - e) * FLOW_CENTRE_RX,
    opacity,
    shade: Math.min(0.45, e * 0.12 + past * 0.025),
    zIndex: 1000 - Math.round(a * 100),
  };
}
