// The crate dig: a Lab experiment in a more 3D carousel.
//
// Records stand upright in a crate, seen from slightly above. Swiping (either
// way, or pulling down) tips the front record toward you on its bottom edge,
// the way you flick through a crate in a shop, and the next one rises out of
// the crate flat to the camera so it is the one thing fully legible. Letter
// dividers stick up out of the stack where each letter starts, and resting on
// a record slides its disc out of the sleeve, spinning, in its own vinyl
// colour with the cover as the label.
//
// Built for load time first. There is no 3D library: it is CSS transforms on a
// window of about ten records, so a 2,000-record collection costs what a
// 20-record one does. The motion loop writes transforms straight to those
// elements rather than re-rendering React every frame, and only the record in
// view asks for its cover at high priority; the next few are preloaded while
// you look at it. All the geometry is in src/lib/crateDigLayout.js.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cardPose, isoPose, flowPose, digSort, dividers, tabOffset, flickTarget, detent, introCamera, dealIn, tiltOffset, FLOW_SIDE, FLOW_PERSPECTIVE, FLOW_THICK,
  AHEAD, BEHIND, ISO_AHEAD, ISO_BEHIND, DRAG_PER_RECORD, CAM_REST, CAM_START, INTRO_MS,
} from '../lib/crateDigLayout.js';
import { VINYL_COLORS } from '../lib/vinylColors.js';
import { t } from '../lib/i18n.js';
import { knownTone, readTone, spineInk, NEUTRAL } from '../lib/spineTone.js';

const ACID = '#cafe04';
const INK = '#0d0c0a';
const PRELOAD = 6;            // covers fetched ahead of the visible window
const SETTLE_MS = 450;        // rest this long on a record and its disc slides out
// The collection carousel (live, angled stack) only shows the disc for a
// moment, and puts the record back in the row when nobody is touching it:
// a disc spinning forever and a sleeve left hanging out read as stuck.
const DISC_SHOW_MS = 1300;    // how long the disc stays out before it slides home
const SLOT_BACK_MS = 2000;    // untouched this long, the record slots back into the row
const ISO_FLOOR = 0.11;       // extra floor under the live stack, so its reflections are not cut
const REFLECT_FLOW = 0.26;     // cover flow's reflection; ends inside the in-page stage (0.44 + 0.26 < 0.725)
// Strong at the foot of the sleeve, gone well before the end of its box, so
// no edge of the box can ever show.
const REFLECT_MASK = 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.4) 25%, rgba(0,0,0,0.1) 55%, rgba(0,0,0,0) 85%)';
// How strong the reflection is, per theme (--reflect in index.css). A
// reflection on a pale floor reads as a dark smudge long before one on a
// black floor does, so light mode runs at about half the dark value.
const ISO_THICK = 0.035;      // sleeve thickness in the angled stack, as a fraction of S

const NOTCH = 50;             // one wheel event this big is a mouse notch: one record
const TRACKPAD_STEP = 200;    // a trackpad's small deltas add up to this for one record
const FLOW_DRAG = 0.42;       // cover flow: finger travel for one record, as a fraction of the sleeve
const WHEEL_GAP_MS = 160;     // and at most one record per this long, so a trackpad's coast cannot run away
// The settle is a spring timed in real seconds, not a fraction of the gap per
// frame: that closed twice as fast on a 120Hz phone as on a 60Hz one, so the
// same flick felt different on every screen. Slightly under-damped, so a
// record arrives with the faintest give instead of stopping on a ruler.
const SPRING_K = 210;         // stiffness, per second squared
const SPRING_DAMP = 0.9;      // fraction of critical damping
// Dragging past either end stretches instead of hitting a wall, and springs
// back on release: the end of the collection should feel like an end.
const RUBBER = 0.45;          // the most the stack gives past an end, in records
const rubber = (over) => RUBBER * (1 - 1 / (1 + over / RUBBER));
// The angled stack FLIPS rather than scrubs: one swipe moves one record,
// whatever its length, and only a deliberately fast flick takes two or three.
// Scrubbing (finger travel mapped to records, with detents) proved fiddly on
// the 45 degree stack and easy to overshoot; a flip cannot run away. While the
// finger is down the front record follows it a little, so the swipe feels held.
const FLIP_FOLLOW = 220;      // px of swipe for the front record's full follow
const FLIP_MIN = 24;          // px: a shorter, slow swipe is no flip at all
const FLIP_2 = 1.6;           // px/ms: a flick this fast flips two
const FLIP_3 = 2.6;           // and this fast, three (never more)

// The live collection plays the intro once per visit, not on every return to
// the tab; the Lab plays it every time it is opened.
let introPlayedThisVisit = false;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The angled stack's camera, applied to the scene that holds every record.
const camTransform = (c, S) =>
  `translate(${(c.tx * S).toFixed(1)}px, ${(c.ty * S).toFixed(1)}px) rotateX(${c.rx.toFixed(2)}deg) rotateY(${c.ry.toFixed(2)}deg) scale3d(${c.scale.toFixed(4)}, ${c.scale.toFixed(4)}, ${c.scale.toFixed(4)})`;

function discBackground(colorId) {
  const def = VINYL_COLORS.find(v => v.id === colorId) || VINYL_COLORS[0];
  // Grooves over the vinyl colour: a fine repeating ring, then a soft sheen.
  return [
    'repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.07) 0 0.6px, transparent 0.6px 2.4px)',
    'linear-gradient(135deg, rgba(255,255,255,0.18) 0%, transparent 38%, transparent 62%, rgba(255,255,255,0.10) 100%)',
    def.bg,
  ].join(', ');
}

function Disc({ record, size, out }) {
  const still = reducedMotion();
  return (
    <div aria-hidden="true" style={{
      position: 'absolute', zIndex: 0, width: size * 0.94, height: size * 0.94,
      left: size * 0.03, top: size * 0.03, borderRadius: '50%',
      // Out of the top of the sleeve, in both carousels: out of the side, in
      // the angled stack, it left the stage.
      transform: `translateY(${out ? -size * 0.36 : 0}px)`,
      transition: still ? 'none' : 'transform 0.55s cubic-bezier(0.2, 0.9, 0.25, 1)',
      boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
    }}>
      <div style={{
        width: '100%', height: '100%', borderRadius: '50%',
        background: discBackground(record.vinylColor),
        animation: out && !still ? 'crateDigSpin 1.8s linear infinite' : 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {/* the label: the cover, a third of the disc, with the spindle hole */}
        <div style={{
          width: '34%', height: '34%', borderRadius: '50%', overflow: 'hidden', position: 'relative',
          background: record.coverUrl ? `center / cover no-repeat url("${record.coverUrl}")` : ACID,
        }}>
          <div style={{ position: 'absolute', left: '50%', top: '50%', width: 6, height: 6, marginLeft: -3, marginTop: -3, borderRadius: '50%', background: INK }} />
        </div>
      </div>
    </div>
  );
}

// variant 'dig' is Carousel B: the crate seen from above, flicked forward.
// variant 'iso' is Carousel C: the same records in an angled, near isometric
// row, the one in view pulled up out of it. Everything but the camera and the
// geometry is shared, so the two cannot drift apart in how they scrub.
//
// The live collection uses the angled stack with `live`: the records arrive in
// the user's own sort and filter rather than A to Z, the index is the
// parent's (its arrows, dots and keys drive it), and the page around it has to
// keep scrolling. So in live mode the stage takes SIDEWAYS drags only and lets
// a vertical swipe or wheel through to the page, leaves the arrow keys to the
// parent, and has no letter row, divider tabs or caption of its own.
//
// variant 'flow' is the cover flow, for a phone on its side and for desktop:
// one row across the screen, the record in view face-on in the middle and
// the rest turned steeply either side. `fill` makes it fill its container's
// height (the full-screen landscape view) rather than size itself.
// The cover flow's sleeves (see flowPose): a spine in the record's own colour
// on each side, artist and title running down it, thin page edges top and
// bottom, and a back. The back is the record's second Discogs image when it
// has one (already saved on the record; loaded only once it is turned over),
// printed underneath from its own tracklist, which is all a record without one
// shows. All of it is decoration: aria-hidden, no taps.
function sleeveBackImage(r) {
  const imgs = Array.isArray(r.images) ? r.images : [];
  return imgs.find((u, k) => k >= 1 && typeof u === 'string' && /^https:\/\/i\.discogs\.com\//.test(u)) || null;
}
function SleeveFaces({ r, S, tone, turned }) {
  const T = Math.max(6, Math.round(S * FLOW_THICK));
  const c = tone || NEUTRAL;
  const ink = spineInk(c);
  const rgb = (k) => `rgb(${c.map(v => Math.round(v * k)).join(',')})`;
  const spine = {
    position: 'absolute', top: 0, left: (S - T) / 2, width: T, height: S, backfaceVisibility: 'hidden',
    background: `linear-gradient(90deg, ${rgb(0.78)}, ${rgb(1)} 40%, ${rgb(0.86)})`, color: ink,
    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    writingMode: 'vertical-rl', whiteSpace: 'nowrap', padding: '10px 0',
    fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
    fontSize: Math.max(6.5, T * 0.72), lineHeight: 1,
  };
  const label = <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxHeight: '100%' }}>{r.artist} {'\u00b7'} {r.title}</span>;
  const edge = { position: 'absolute', left: 0, top: (S - T) / 2, width: S, height: T, background: '#d9d5c8', backfaceVisibility: 'hidden' };
  const back = sleeveBackImage(r);
  const tracks = (r.tracklist || []).slice(0, 18);
  return (
    <>
      <div aria-hidden="true" style={{ ...spine, transform: `rotateY(-90deg) translateZ(${S / 2}px)` }}>{label}</div>
      <div aria-hidden="true" style={{ ...spine, transform: `rotateY(90deg) translateZ(${S / 2}px)` }}>{label}</div>
      <div aria-hidden="true" style={{ ...edge, transform: `rotateX(90deg) translateZ(${S / 2}px)` }} />
      <div aria-hidden="true" style={{ ...edge, transform: `rotateX(-90deg) translateZ(${S / 2}px)` }} />
      <div aria-hidden="true" data-sleeve-back="" style={{
        position: 'absolute', inset: 0, borderRadius: 5, overflow: 'hidden', backfaceVisibility: 'hidden',
        transform: `rotateY(180deg) translateZ(${T / 2}px)`, background: rgb(0.92), color: ink,
        padding: '9%', display: 'flex', flexDirection: 'column',
        fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontSize: Math.max(8, S * 0.036), lineHeight: 1.5,
      }}>
        {r.catalogNumber && <div style={{ fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.8em' }}>{r.catalogNumber}</div>}
        {tracks.map((tk, k) => (
          <div key={k} style={{ display: 'flex', gap: '0.7em', whiteSpace: 'nowrap', overflow: 'hidden' }}>
            <b style={{ minWidth: '2.2em' }}>{tk.position}</b><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{tk.title}</span>
          </div>
        ))}
        <div style={{ marginTop: 'auto', opacity: 0.75, letterSpacing: '0.06em' }}>{[r.label, r.year].filter(Boolean).join(' \u00b7 ')}</div>
        {back && turned && <img src={back} alt="" draggable={false} decoding="async" referrerPolicy="no-referrer"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
      </div>
    </>
  );
}

// In the cover flow the sleeve is a box that turns over on its own axis; in
// the other carousels the cover stands alone, as before.
function SleeveWrap({ flow, S, turnedNow, children }) {
  if (!flow) return children;
  return (
    <div data-sleeve="" style={{
      position: 'absolute', inset: 0, width: S, height: S, transformStyle: 'preserve-3d',
      transform: `rotateY(${turnedNow ? 180 : 0}deg)`,
      transition: reducedMotion() ? 'none' : 'transform 0.6s cubic-bezier(.2,.8,.2,1)',
    }}>{children}</div>
  );
}

export default function CrateDig({ records, onSelect, variant = 'dig', live = false, index, onIndexChange, fill = false }) {
  const iso = variant === 'iso';
  const flow = variant === 'flow';
  const dig = !iso && !flow;
  const sorted = useMemo(() => (live ? records : digSort(records)), [records, live]);
  const tabs = useMemo(() => (live ? [] : dividers(sorted)), [sorted, live]);
  const tabAt = useMemo(() => new Map(tabs.map(tk => [tk.index, tk.letter])), [tabs]);
  const n = sorted.length;

  const stageRef = useRef(null);
  const [S, setS] = useState(250);
  const sRef = useRef(250);
  const start0 = Math.max(0, Math.min(n - 1, index ?? 0));
  const posRef = useRef(start0);
  const targetRef = useRef(start0);
  const reportedRef = useRef(start0);         // the last index handed to the parent
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const velRef = useRef(0);                 // records per second, for the spring
  const lastTickRef = useRef(0);
  const cards = useRef(new Map());          // index -> { el, shade }
  const [base, setBase] = useState(start0); // the record in view, which also picks the mounted window
  const baseRef = useRef(start0);
  const [settled, setSettled] = useState(true);
  // Cover flow: the record in view can be turned over (a tap); a second tap,
  // on its back, turns it face up again and opens it. Moving on turns it back.
  const [turned, setTurned] = useState(null);
  const turnedRef = useRef(null);
  const [tones, setTones] = useState({});
  const [discOut, setDiscOut] = useState(false);
  // Carousel C opens on a short camera move: wide and swung round, orbiting in
  // to the record in view, which slides out of the row as the camera arrives.
  // Never with reduced motion, and any touch, key or wheel ends it at once.
  const sceneRef = useRef(null);
  const introWanted = iso && !reducedMotion() && !(live && introPlayedThisVisit);
  const [introOn, setIntroOn] = useState(introWanted);
  const introRef = useRef({ on: introWanted, pull: introWanted ? 0 : 1, raf: 0, ms: 0 });
  // Tilt the phone to turn the camera (carousel C). It listens at once
  // everywhere, with nothing on screen to explain it: people find it. iOS
  // sends nothing until the page asks for the motion sensors during a tap, so
  // the first touch on the stage that ENDS (a pointerup is a user gesture to
  // Safari; a pointerdown from a finger is not) asks, once, unless a reading
  // has already arrived. Chrome has the same call and answers it silently.
  const tiltRef = useRef({ base: null, target: 0, cur: 0, raf: 0 });
  // Not in the collection (live): the tilt turned the camera as a hand moved,
  // and in everyday use that read as the stack wobbling, not as a feature.
  // The Lab keeps it.
  const tiltOn = iso && !live && !reducedMotion() && typeof window !== 'undefined' && !!window.DeviceOrientationEvent;
  const tiltAskRef = useRef(tiltOn && typeof window.DeviceOrientationEvent.requestPermission === 'function');
  const restCam = () => ({ ...CAM_REST, ry: CAM_REST.ry + tiltRef.current.cur });

  // Size the sleeve to the stage, capped so the stack and the disc have room.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      let s;
      if (flow) {
        // Cover flow sizes on BOTH axes: on a phone on its side the height is
        // what runs out, on a desktop the width.
        s = fill ? Math.min(h * 0.6, w * 0.3) : Math.min(w * 0.28, 320);
      } else {
        // Live, in the collection, the stack is 15% smaller than in the Lab, so
        // the record's details, arrows and dots stay above the fold on a phone.
        const k = live ? 0.85 : 1;
        s = k * (iso ? Math.min(w * 0.66, 290) : Math.min(w * 0.76, 320));
      }
      s = Math.round(s);
      sRef.current = s; setS(s);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [iso, flow, fill, live]);

  const apply = useCallback(() => {
    const pos = posRef.current, s = sRef.current;
    for (const [i, c] of cards.current) {
      if (flow) {
        // Drawn flat, in order (see flowPose): zIndex, not depth, decides.
        const p = flowPose(i - pos, s);
        c.el.style.transform = `translate3d(${p.x.toFixed(1)}px, 0px, ${p.z.toFixed(1)}px) rotateY(${p.ry.toFixed(2)}deg)`;
        c.el.style.zIndex = p.zIndex;
        c.el.style.opacity = p.opacity;
        c.el.style.visibility = p.opacity <= 0.01 ? 'hidden' : 'visible';
        if (c.shade) c.shade.style.opacity = p.shade;
        continue;
      }
      if (iso) {
        // A real 3D scene: depth sorting is the browser's, so no z-index.
        const it = introRef.current;
        const p = isoPose(i - pos, s, it.pull);
        let y = p.y, opacity = p.opacity;
        // The intro deals the records nearest the camera into the row before
        // it moves, the ones in front of the record in view first.
        if (it.on) {
          const deal = dealIn(Math.max(0, Math.round(i - pos) + ISO_BEHIND - 1), it.ms);
          y -= deal.lift * s;
          opacity *= deal.opacity;
        }
        c.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${y.toFixed(1)}px, ${p.z.toFixed(1)}px) rotateY(${p.ry.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg)`;
        c.el.style.opacity = opacity;
        c.el.style.visibility = opacity <= 0.01 ? 'hidden' : 'visible';
        // A lifted sleeve's reflection drops away from it by twice the lift.
        // Written only when it changes, so a resting stack is never repainted.
        const gap = Math.round(-2 * y);
        if (c.cover && gap !== c.gap) {
          c.gap = gap;
          c.cover.style.webkitBoxReflect = `below ${gap}px linear-gradient(transparent 72%, var(--refl))`;
        }
        if (c.shade) c.shade.style.opacity = p.shade;
        continue;
      }
      const p = cardPose(i - pos, s);
      c.el.style.transform = `translate3d(0, ${p.y.toFixed(1)}px, ${p.z.toFixed(1)}px) rotateX(${p.rx.toFixed(2)}deg)`;
      c.el.style.opacity = p.opacity;
      c.el.style.zIndex = p.zIndex;
      c.el.style.visibility = p.opacity <= 0.01 ? 'hidden' : 'visible';
      if (c.shade) c.shade.style.opacity = p.shade;
    }
  }, [iso, flow]);

  const report = useCallback((i) => {
    if (i === reportedRef.current) return;
    reportedRef.current = i;
    onIndexChange?.(i);
  }, [onIndexChange]);

  const tick = useCallback((now) => {
    const still = reducedMotion();
    const tNow = typeof now === 'number' ? now : performance.now();
    const dt = Math.min(0.032, Math.max(0, (tNow - (lastTickRef.current || tNow)) / 1000));
    lastTickRef.current = tNow;
    if (!dragRef.current) {
      const diff = targetRef.current - posRef.current;
      if (still || (Math.abs(diff) < 0.002 && Math.abs(velRef.current) < 0.02)) {
        posRef.current = targetRef.current; velRef.current = 0;
      } else {
        // A damped spring toward the target, integrated in real time.
        const c = 2 * Math.sqrt(SPRING_K) * SPRING_DAMP;
        velRef.current += (SPRING_K * diff - c * velRef.current) * dt;
        posRef.current += velRef.current * dt;
      }
    }
    const nearest = Math.max(0, Math.min(n - 1, Math.round(posRef.current)));
    if (nearest !== baseRef.current) {
      baseRef.current = nearest;
      setBase(nearest);
      // Only a drag reports each record it passes. A move toward a target
      // reported its TARGET when it began (goTo), and reporting the records
      // it passes on the way would pull the parent's index back behind its
      // own arrows: press next five times quickly and land on the second.
      if (dragRef.current) report(nearest);
      // One tiny tick per record passed, where the phone supports it. Not in
      // the cover flow: a flick there passes many records in a second, and
      // the ticks ran together into a buzz.
      if (!flow) { try { navigator.vibrate?.(3); } catch { /* not supported */ } }
    }
    apply();
    if (dragRef.current || posRef.current !== targetRef.current) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = 0;
      lastTickRef.current = 0;
      setSettled(true);
    }
  }, [apply, n, report]);

  // Ease the pulled record in or out of the row: `pull` is the gain isoPose
  // applies to the record in view (1 out, 0 back in the stack). The intro
  // drives the same value while it plays, so this stands down until it ends.
  const pullAnimRef = useRef(0);
  const animatePull = useCallback((to) => {
    const it = introRef.current;
    if (it.on) return;
    cancelAnimationFrame(pullAnimRef.current);
    pullAnimRef.current = 0;
    const from = it.pull;
    if (from === to) return;
    if (reducedMotion()) { it.pull = to; apply(); return; }
    const dur = to > from ? 300 : 520;
    let start = 0;
    const frame = (now) => {
      if (!start) start = now;
      const k = Math.min(1, (now - start) / dur);
      it.pull = from + (to - from) * (1 - Math.pow(1 - k, 3));
      apply();
      pullAnimRef.current = k < 1 ? requestAnimationFrame(frame) : 0;
    };
    pullAnimRef.current = requestAnimationFrame(frame);
  }, [apply]);
  useEffect(() => () => cancelAnimationFrame(pullAnimRef.current), []);
  const slotBack = live && iso;

  const kick = useCallback(() => {
    setSettled(false);
    setDiscOut(false);
    // Any touch, key, wheel or arrow brings the record in view back out.
    if (slotBack) animatePull(1);
    if (!rafRef.current) rafRef.current = requestAnimationFrame(tick);
  }, [tick, slotBack, animatePull]);

  // Every move the stack makes on its own account (a tap, a flick, the wheel,
  // its keys) reports where it will land; one the parent asked for does not.
  const goTo = useCallback((i, fromParent = false) => {
    targetRef.current = Math.max(0, Math.min(n - 1, i));
    if (!fromParent) report(targetRef.current);
    kick();
  }, [kick, n, report]);

  const endIntro = useCallback(() => {
    const it = introRef.current;
    if (!it.on) return;
    it.on = false; it.pull = 1;
    if (live) introPlayedThisVisit = true;
    cancelAnimationFrame(it.raf);
    if (sceneRef.current) sceneRef.current.style.transform = camTransform(restCam(), sRef.current);
    apply();
    setIntroOn(false);
  }, [apply, live]);

  useEffect(() => {
    const it = introRef.current;
    if (!it.on) return;
    let start = 0;
    const frame = (now) => {
      if (!it.on) return;
      if (!start) start = now;
      const tk = Math.min(1, (now - start) / INTRO_MS);
      it.ms = now - start;
      const cam = introCamera(tk);
      cam.ry += tiltRef.current.cur;
      it.pull = cam.pull;
      if (sceneRef.current) sceneRef.current.style.transform = camTransform(cam, sRef.current);
      apply();
      if (tk < 1) it.raf = requestAnimationFrame(frame);
      else endIntro();
    };
    it.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(it.raf);
  }, [apply, endIntro]);

  // The tilt: a reading away from where the phone was held when it started
  // becomes a turn of the camera, eased toward so sensor noise never shows.
  // Portrait only: on its side the same axis means something else.
  useEffect(() => {
    if (!tiltOn) return;
    const tr = tiltRef.current;
    const frame = () => {
      tr.cur += (tr.target - tr.cur) * 0.12;
      if (Math.abs(tr.target - tr.cur) < 0.01) tr.cur = tr.target;
      if (!introRef.current.on && sceneRef.current) sceneRef.current.style.transform = camTransform(restCam(), sRef.current);
      tr.raf = tr.cur === tr.target ? 0 : requestAnimationFrame(frame);
    };
    const onOrient = (e) => {
      if (e.gamma == null) return;
      // Never while a finger is on the stack: a hand shifting as it swipes
      // turned the camera under it, and the whole stack wobbled on its axis.
      if (dragRef.current) return;
      tiltAskRef.current = false;
      const angle = window.screen?.orientation?.angle ?? 0;
      if (angle % 180 !== 0) { tr.base = null; tr.target = 0; }
      else {
        const g = angle === 180 ? -e.gamma : e.gamma;
        if (tr.base === null) tr.base = g;
        tr.target = tiltOffset(g - tr.base);
      }
      if (!tr.raf) tr.raf = requestAnimationFrame(frame);
    };
    // Coming back to the page re-levels to however the phone is held now.
    const onVis = () => { if (!document.hidden) tr.base = null; };
    window.addEventListener('deviceorientation', onOrient);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(tr.raf); tr.raf = 0;
    };
  }, [tiltOn]);

  // Readings follow on their own once granted; a refusal leaves the camera still.
  const askTilt = () => {
    if (!tiltAskRef.current) return;
    tiltAskRef.current = false;
    try { window.DeviceOrientationEvent.requestPermission().catch(() => {}); } catch { /* unsupported */ }
  };

  // A resize re-renders the scene's resting transform; put the tilt back on it.
  useEffect(() => {
    if (iso && !introRef.current.on && sceneRef.current) sceneRef.current.style.transform = camTransform(restCam(), S);
  }, [S, iso]);

  // Live: the parent moves the index (its arrows, dots, keys, a filter that
  // starts the list again). Only a change WE did not report is a move to make,
  // or the parent echoing each record a flick passes would stop the flick there.
  useEffect(() => {
    if (index == null || index === reportedRef.current) return;
    reportedRef.current = index;
    // A long way (the dots, or a filter starting the list again) is a cut,
    // not a blur of fifty records sliding past.
    if (Math.abs(index - posRef.current) > 12) {
      const i = Math.max(0, Math.min(n - 1, index));
      posRef.current = targetRef.current = i;
      baseRef.current = i;
      setBase(i);
      apply();
    }
    goTo(index, true);
  }, [index, goTo, n, apply]);

  // A new list (sort, filter, search) is not somewhere to animate across from
  // the old one: land on the index outright.
  const listRef = useRef(sorted);
  useEffect(() => {
    if (listRef.current === sorted) return;
    listRef.current = sorted;
    if (!live) return;
    const i = Math.max(0, Math.min(n - 1, index ?? 0));
    posRef.current = targetRef.current = i;
    baseRef.current = i; reportedRef.current = i;
    setBase(i);
    apply();
  }, [sorted, live, n, index, apply]);

  // Re-apply after the window remounts or the sleeve resizes.
  useEffect(() => { apply(); }, [apply, base, S]);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // Rest on a record and the disc comes out of the sleeve. In the collection
  // carousel only for a moment, and then, still untouched, the record slots
  // back into the row; the next touch pulls the one in view out again.
  useEffect(() => {
    if (!settled || introOn) return;
    const timers = [setTimeout(() => setDiscOut(true), SETTLE_MS)];
    if (slotBack) {
      timers.push(setTimeout(() => setDiscOut(false), SETTLE_MS + DISC_SHOW_MS));
      timers.push(setTimeout(() => animatePull(0), SLOT_BACK_MS));
    }
    return () => timers.forEach(clearTimeout);
  }, [settled, base, introOn, slotBack, animatePull]);

  // Preload the covers just past the window, so a flick never lands on a blank.
  useEffect(() => {
    const ahead = flow ? FLOW_SIDE : AHEAD;
    for (let i = base + ahead + 1; i <= base + ahead + PRELOAD && i < n; i++) {
      const url = sorted[i]?.coverUrl;
      if (url && !url.startsWith('data:')) { const im = new Image(); im.decoding = 'async'; im.src = url; }
    }
  }, [base, sorted, n]);


  // ---- input ---------------------------------------------------------------
  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    endIntro();
    // Which record is under the finger has to be read NOW: once the stage
    // captures the pointer, the lift-off is reported against the stage, not
    // the sleeve, and a tap could not tell which record it landed on.
    const hit = e.target.closest?.('[data-dig-i]');
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      x: e.clientX, y: e.clientY, pos: posRef.current, moved: false,
      hit: hit ? Number(hit.getAttribute('data-dig-i')) : null,
      samples: [{ t: performance.now(), p: posRef.current, x: e.clientX, y: e.clientY }],
      // A flip counts from where the stack is HEADING, not where it is: a
      // second swipe while the first is still settling must add one more,
      // not re-flip to the record already on its way.
      from: Math.round(targetRef.current),
    };
    velRef.current = 0;
    kick();
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    // Live: a mostly vertical start is the page scrolling, not a dig. The
    // browser takes it (touch-action pan-y) and cancels this pointer.
    if (!d.moved && (live || flow) && Math.abs(dy) > Math.abs(dx)) { dragRef.current = null; goTo(baseRef.current); return; }
    d.moved = true;
    if (iso) {
      // The flip: the front record follows the finger, at most half a record.
      // Live takes sideways swipes only (a vertical one is the page scrolling);
      // the Lab takes either axis.
      const along = live || Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      let p = d.pos - Math.max(-1, Math.min(1, along / FLIP_FOLLOW)) * 0.5;
      if (p < 0) p = -rubber(-p);
      else if (p > n - 1) p = n - 1 + rubber(p - (n - 1));
      posRef.current = targetRef.current = p;
      d.samples.push({ t: performance.now(), x: e.clientX, y: e.clientY });
      if (d.samples.length > 8) d.samples.shift();
      return;
    }
    // Swipe left, or pull down toward you, to dig forward. The finger moves a
    // RAW position; what is shown goes through the detent, slow over each
    // record and quick between them, measured from where the drag began so
    // picking up a record that is still moving never makes it jump.
    // Cover flow packs its records tight, so a record is less travel there.
    const raw = d.pos + (live || flow ? -dx : dy - dx) / (sRef.current * (flow ? FLOW_DRAG : DRAG_PER_RECORD));
    let p = d.pos + detent(raw) - detent(d.pos);
    // Past either end the stack stretches, with growing resistance.
    if (p < 0) p = -rubber(-p);
    else if (p > n - 1) p = n - 1 + rubber(p - (n - 1));
    posRef.current = p;
    targetRef.current = posRef.current;
    // Velocity is read off the raw position: the detent's own speed-up
    // between records is not the finger flicking.
    d.samples.push({ t: performance.now(), p: raw });
    if (d.samples.length > 6) d.samples.shift();
  };
  const onPointerUp = () => {
    askTilt();
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (!d.moved) {
      const i = d.hit;
      if (i !== null && i === baseRef.current) tapInView(i);
      else if (i !== null) goTo(i);
      else goTo(baseRef.current);
      return;
    }
    if (iso) {
      // One swipe, one record; a deliberately fast flick two or three. The
      // speed is read over the last 80ms, so a slow start does not count.
      const b = d.samples[d.samples.length - 1];
      const a = d.samples.find(sm => b.t - sm.t <= 80) || d.samples[0];
      const dt = Math.max(1, b.t - a.t);
      const horiz = live || Math.abs(b.x - d.x) >= Math.abs(b.y - d.y);
      const along = horiz ? b.x - d.x : b.y - d.y;
      const speed = Math.abs(horiz ? (b.x - a.x) / dt : (b.y - a.y) / dt);
      const from = d.from;
      velRef.current = 0;
      if (Math.abs(along) < FLIP_MIN && speed < 0.3) { goTo(from); return; }
      const steps = speed > FLIP_3 ? 3 : speed > FLIP_2 ? 2 : 1;
      goTo(from + (along < 0 ? steps : -steps));
      return;
    }
    // Velocity over the last ~80ms of the drag only: the start of a slow drag
    // that ends in a flick should not water the flick down.
    const b = d.samples[d.samples.length - 1];
    const a = d.samples.find(sm => b.t - sm.t <= 80) || d.samples[0];
    const v = (b.p - a.p) / Math.max(1, b.t - a.t);
    // The spring carries on at the finger's own speed (in displayed records),
    // so a flick hands over to the settle without a hitch.
    const inRange = posRef.current >= 0 && posRef.current <= n - 1;
    velRef.current = inRange ? Math.max(-12, Math.min(12, v * 1000)) : 0;
    goTo(flickTarget(Math.max(0, Math.min(n - 1, posRef.current)), v, n));
  };

  // Everything that puts record i's cover where it is on screen, for the
  // flight into the record detail (src/lib/coverFlight.js) to rebuild.
  const launchOrigin = (i) => {
    const c = cards.current.get(i), stage = stageRef.current, scene = sceneRef.current;
    const r = sorted[i];
    if (!c || !stage || !scene || !r?.coverUrl) return null;
    const ss = getComputedStyle(stage), sc = getComputedStyle(scene), cs = getComputedStyle(c.el);
    const [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat);
    return {
      src: r.coverUrl,
      stageRect: stage.getBoundingClientRect(),
      stagePerspective: ss.perspective, stagePerspectiveOrigin: ss.perspectiveOrigin,
      sceneTransform: scene.style.transform || 'none', sceneStyle: sc.transformStyle,
      scenePerspective: sc.perspective, scenePerspectiveOrigin: sc.perspectiveOrigin,
      cardTransform: c.el.style.transform, transformOrigin: cs.transformOrigin, originPx: [ox, oy],
      box: { left: c.el.offsetLeft, top: c.el.offsetTop, size: c.el.offsetWidth },
      sourceEl: c.el.lastElementChild,
    };
  };

  // A cancelled pointer (the page took the gesture to scroll, a call came in)
  // is never a tap: it settles on the nearest record and opens nothing.
  const onPointerCancel = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    goTo(flickTarget(Math.max(0, Math.min(n - 1, posRef.current)), 0, n));
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    // One record per notch, never a continuous scroll. A mouse wheel's notch
    // arrives as one big delta and moves exactly one record; a trackpad sends
    // many small ones, which add up to TRACKPAD_STEP a record. Steps are also
    // spaced, so a trackpad's momentum tail cannot spin the stack on its own.
    let acc = 0, last = 0, stepped = 0;
    const onWheel = (e) => {
      // Live: the vertical wheel belongs to the page; only a sideways swipe
      // on a trackpad moves the records.
      if ((live || flow) && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      endIntro();
      const now = performance.now();
      if (now - last > 220) acc = 0;           // a new gesture starts from nothing
      last = now;
      const delta = (live || flow ? e.deltaX : e.deltaY + e.deltaX) * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1);
      acc += Math.abs(delta) >= NOTCH ? Math.sign(delta) * TRACKPAD_STEP : delta;
      if (Math.abs(acc) < TRACKPAD_STEP || now - stepped < WHEEL_GAP_MS) return;
      const dir = Math.sign(acc);
      acc = 0; stepped = now;
      goTo(Math.round(targetRef.current) + dir);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [goTo, endIntro, live]);

  const onKeyDown = (e) => {
    endIntro();
    if (live) {                                     // the parent owns the arrows
      if (e.key === 'Enter' && sorted[baseRef.current]) onSelect?.(sorted[baseRef.current], launchOrigin(baseRef.current));
      else if (e.key === ' ' && flow && sorted[baseRef.current]) { e.preventDefault(); tapInView(baseRef.current); }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goTo(Math.round(targetRef.current) + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goTo(Math.round(targetRef.current) - 1); }
    else if (e.key === 'Enter' && sorted[baseRef.current]) onSelect?.(sorted[baseRef.current]);
  };

  // Moving on turns a turned record back.
  useEffect(() => {
    if (turnedRef.current !== null && turnedRef.current !== base) { turnedRef.current = null; setTurned(null); }
  }, [base]);
  // Spine colours for the records in the window, each read once (spineTone.js).
  useEffect(() => {
    if (!flow) return undefined;
    let alive = true;
    const lo = Math.max(0, base - FLOW_SIDE), hi = Math.min(n - 1, base + FLOW_SIDE);
    const known = {};
    for (let i = lo; i <= hi; i++) {
      const u = sorted[i]?.coverUrl;
      if (!u || tones[u] !== undefined || known[u] !== undefined) continue;
      const k = knownTone(u);
      if (k !== null) { known[u] = k; continue; }
      readTone(u).then((tone) => { if (alive) setTones((prev) => ({ ...prev, [u]: tone })); });
    }
    if (Object.keys(known).length) setTones((prev) => ({ ...prev, ...known }));
    return () => { alive = false; };
  }, [flow, base, sorted]);
  // A tap on the record in view: turn it over, or, on its back, turn it face
  // up and open it. The flight starts from the front, once it is back round.
  const tapInView = (i) => {
    if (!flow) { onSelect?.(sorted[i], launchOrigin(i)); return; }
    if (turnedRef.current === i) {
      turnedRef.current = null; setTurned(null);
      setTimeout(() => onSelect?.(sorted[i], launchOrigin(i)), reducedMotion() ? 0 : 340);
    } else { turnedRef.current = i; setTurned(i); }
  };

  if (!n) return null;
  const current = sorted[base];
  const lipH = S * 0.2;
  const stageH = fill ? '100%' : Math.round(flow ? S * 1.45 : iso ? S * (1.72 + (live ? ISO_FLOOR : 0)) : S * 1.9);
  const first = Math.max(0, base - (flow ? FLOW_SIDE : iso ? ISO_BEHIND : BEHIND + 1));
  const last = Math.min(n - 1, base + (flow ? FLOW_SIDE : iso ? ISO_AHEAD : AHEAD));
  const slots = [];
  for (let i = first; i <= last; i++) slots.push(i);
  const currentLetter = [...tabs].reverse().find(tk => tk.index <= base)?.letter;

  return (
    <div className="select-none" style={fill ? { height: '100%' } : undefined}>
      <style>{'@keyframes crateDigSpin { to { transform: rotate(360deg); } }'}</style>

      {/* A to Z: every letter present, the one you are in lit */}
      {!live && <div className="flex gap-1 overflow-x-auto pb-2 mb-1" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label={t('dig.jump')}>
        {tabs.map(tk => {
          const on = tk.letter === currentLetter;
          return (
            <button key={tk.letter} role="tab" aria-selected={on} onClick={() => goTo(tk.index)}
              className="font-mono text-[11px] font-bold flex-shrink-0 rounded-md"
              style={{ width: 24, height: 24, background: on ? ACID : 'rgba(255,255,255,0.06)', color: on ? INK : 'rgba(255,255,255,0.55)' }}>
              {tk.letter}
            </button>
          );
        })}
      </div>}

      <div ref={stageRef} tabIndex={0} onKeyDown={onKeyDown} data-intro={introOn ? 'on' : 'off'}
        aria-label={t('dig.aria', { kind: flow ? t('dig.flow') : iso ? t('dig.stack') : t('dig.dig') })}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        className={`relative outline-none overflow-hidden${fill ? '' : ' rounded-2xl'}`}
        style={{
          height: stageH, touchAction: fill ? 'none' : live || flow ? 'pan-y' : 'none', cursor: 'grab',
          // Live: the bottom of the stage is empty (the records stand above
          // it), so what follows comes up into it. 0.12 of a sleeve still
          // clears the lowest a record goes, at the extreme of the tilt.
          marginBottom: live && iso ? -Math.round(S * 0.12) : 0,
          perspective: flow ? 'none' : iso ? 2400 : 680, perspectiveOrigin: iso ? '50% 35%' : '50% -70%',
          // The cover flow stands on the page's own ground: an acid glow there
          // stopped dead at the stage's edge and showed as a seam.
          background: flow || live ? 'transparent' : 'radial-gradient(120% 80% at 50% 100%, rgba(202,254,4,0.06), transparent 60%)',
        }}>
        {/* In the angled stack every record lives inside one rotated scene;
            in the crate the stage itself is the camera. */}
        {/* The scene is itself a plane in 3D, so part of a record turned toward
            the camera ends up BEHIND it: without pointer-events none it swallowed
            taps on the middle of the pulled record. Only the records take them. */}
        {(flow || (iso && live)) && <div aria-hidden="true" data-dig-floor="" style={{
          position: 'absolute', left: 0, right: 0, pointerEvents: 'none',
          ...(flow ? { top: `calc(50% + ${Math.round(S * 0.44)}px)`, height: Math.round(S * 0.4) }
                   : { bottom: 0, height: Math.round(S * (0.3 + ISO_FLOOR + 0.1)) }),
          // The angled stack stands on glass: a pool of light, BRIGHTER than
          // the page in light mode (--glass), never a darker tint.
          background: flow
            ? 'radial-gradient(ellipse 55% 70% at 50% 0%, rgba(var(--fg),0.06), rgba(var(--fg),0.02) 55%, transparent 80%)'
            : 'radial-gradient(ellipse 58% 60% at 52% 10%, var(--glass), transparent 72%)',
        }}>
          {flow && <div style={{ position: 'absolute', left: '8%', right: '8%', top: 0, height: 1,
            background: 'linear-gradient(90deg, transparent, rgba(var(--fg),0.22), transparent)' }} />}
        </div>}
        <div ref={sceneRef} data-dig-scene="" style={iso ? {
          position: 'absolute', inset: 0, transformStyle: 'preserve-3d', pointerEvents: 'none',
          // Turned less than a true isometric so the covers sit more face-on:
          // legibility comes from the camera, not from turning one record.
          // While the intro runs it owns this transform, frame by frame.
          transform: camTransform(introOn ? CAM_START : CAM_REST, S),
        } : flow ? {
          // Cover flow: the scene is the camera, but FLAT, so each record is
          // projected on its own and painted in zIndex order (see flowPose).
          position: 'absolute', inset: 0, pointerEvents: 'none',
          perspective: Math.round(S * FLOW_PERSPECTIVE), perspectiveOrigin: '50% 50%',
        } : { position: 'absolute', inset: 0 }}>
        {slots.map(i => {
          const r = sorted[i];
          const letter = live ? null : tabAt.get(i);
          const near = Math.abs(i - base) <= 2;
          return (
            <div key={r.id || i} data-dig-i={i}
              ref={el => { if (el) cards.current.set(i, { el, shade: el.querySelector('[data-shade]'), cover: el.querySelector('[data-cover]'), gap: 0 }); else cards.current.delete(i); }}
              style={{
                position: 'absolute', left: '50%', width: S, height: S, marginLeft: -S / 2,
                ...(flow ? { top: '50%', marginTop: -S * 0.56 } : { bottom: iso ? S * (0.3 + (live ? ISO_FLOOR : 0)) : S * 0.06 }),
                transformOrigin: flow ? '50% 50%' : '50% 100%',
                // will-change: opacity is a grouping property: it flattens the
                // sleeve's own 3D faces (spines, back), so the cover flow asks for
                // transform only.
                willChange: flow ? 'transform' : 'transform, opacity', backfaceVisibility: 'hidden',
                transform: 'translate3d(0,0,0)', transformStyle: iso || flow ? 'preserve-3d' : undefined, pointerEvents: 'auto',
              }}>
              {i === base && !flow && <Disc record={r} size={S} out={discOut} />}
              {iso && (
                // the sleeve's top edge, so the row reads as solid records
                <div aria-hidden="true" style={{
                  position: 'absolute', left: 0, top: 0, width: '100%', height: S * ISO_THICK,
                  transformOrigin: '50% 0', transform: 'rotateX(-90deg)',
                  background: 'linear-gradient(90deg, #3a3a40, #1c1c20)', borderTop: '1px solid rgba(255,255,255,0.25)',
                }} />
              )}
              {letter && (
                <div aria-hidden="true" style={{
                  position: 'absolute', zIndex: 0, top: -S * 0.085, height: S * 0.12, width: S * 0.16,
                  left: `calc(${(tabOffset(letter) * 84).toFixed(1)}% )`,
                  background: ACID, color: INK, borderRadius: '6px 6px 0 0',
                  display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
                  fontFamily: 'ui-monospace, monospace', fontWeight: 800, fontSize: Math.max(10, S * 0.055), paddingTop: 2,
                }}>{letter}</div>
              )}
              {flow && r.coverUrl && (
                <div aria-hidden="true" style={{
                  position: 'absolute', left: 0, top: '100%', marginTop: 2, width: '100%', height: S * REFLECT_FLOW,
                  overflow: 'hidden', borderRadius: 5, pointerEvents: 'none',
                  opacity: turned === i ? 0 : 'var(--reflect, 0.3)', transition: 'opacity 0.3s',
                  WebkitMaskImage: REFLECT_MASK, maskImage: REFLECT_MASK,
                }}>
                  <img src={r.coverUrl} alt="" draggable={false} decoding="async" loading={near ? 'eager' : 'lazy'}
                    style={{ position: 'absolute', left: 0, top: 0, width: S, height: S, objectFit: 'cover', display: 'block', transform: 'scaleY(-1)' }} />
                </div>
              )}
              <SleeveWrap flow={flow} S={S} turnedNow={turned === i}>
              <div data-cover="" style={{
                position: 'absolute', inset: 0, zIndex: 1, borderRadius: 5, overflow: 'hidden', background: '#16161a',
                ...(flow ? { transform: `translateZ(${Math.max(6, Math.round(S * FLOW_THICK)) / 2}px)`, backfaceVisibility: 'hidden' } : {}),
                // No outline on the record in view: being pulled out of the
                // row and lit, while the rest dim, is what marks it.
                // The angled stack carries no drop shadow at all in light
                // mode (--iso-shadow 0): on the pale page it read as grey.
                boxShadow: iso
                  ? 'inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 30px -12px rgba(0,0,0,var(--iso-shadow, 0.6))'
                  : 'inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 30px -12px rgba(0,0,0,var(--sleeve-shadow, 0.8))',
                // The angled stack's reflection is the browser's own, drawn
                // with the cover in one pass: a second masked copy of every
                // cover in the 3D scene made records flicker on phones. Only
                // the strip nearest the glass shows (--refl in index.css).
                // The gap is set per frame in apply(), for the lifted record.
                ...(iso ? { WebkitBoxReflect: 'below 0px linear-gradient(transparent 72%, var(--refl))' } : {}),
              }}>
                {r.coverUrl
                  ? <img src={r.coverUrl} alt={r.title || ''} draggable={false} decoding="async"
                      loading={near ? 'eager' : 'lazy'} fetchpriority={i === base ? 'high' : 'low'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }} />
                  : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14, textAlign: 'center', color: 'rgba(255,255,255,0.55)', fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>
                      {r.artist} · {r.title}
                    </div>}
                {/* Records down the row recede into the page's own colour: a
                    black haze on dark, a pale one on light, never grey. */}
                <div data-shade style={{ position: 'absolute', inset: 0, background: iso ? 'rgb(var(--bg))' : '#000', opacity: 0, pointerEvents: 'none' }} />
              </div>
              {flow && <SleeveFaces r={r} S={S} tone={tones[r.coverUrl] || null} turned={turned === i} />}
              </SleeveWrap>
            </div>
          );
        })}
        </div>

        {/* No wash over the bottom of the stage. One used to fade it to the
            page colour, and it sat OVER the records: on the dark page it read
            as shadow, on the light page as a cream blur across the foot of
            every sleeve. The reflections now fade to nothing inside their own
            box, and that box ends inside the stage, so there is no edge left
            for a wash to hide. What the floor gets instead is a sheen: a
            faint pool of light under the records, behind them in the paint
            order, which is what makes the surface read as gloss rather than
            as nothing. */}

        {/* The back of the crate recedes into the page rather than being cut
            off by the stage edge mid-cover. */}
        {dig && <div aria-hidden="true" style={{
          position: 'absolute', zIndex: 650, left: 0, right: 0, top: 0, height: S * 0.42, pointerEvents: 'none',
          background: 'linear-gradient(to bottom, rgb(var(--bg)) 0%, rgba(var(--bg), 0.85) 30%, rgba(var(--bg), 0) 100%)',
        }} />}

        {/* The crate's front panel. Records behind sit inside it; the one you
            are looking at rises clear of it; flicked ones fall forward over it. */}
        {dig && <div aria-hidden="true" style={{
          position: 'absolute', zIndex: 600, bottom: 0, left: '50%', width: S * 1.18, marginLeft: -S * 0.59, height: lipH,
          background: 'linear-gradient(180deg, #1c1c18, #0b0b09)', borderTop: `2px solid ${ACID}`,
          borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 12px', fontFamily: 'ui-monospace, monospace', fontSize: 11, letterSpacing: '0.14em',
          color: 'rgba(255,255,255,0.55)', pointerEvents: 'none',
        }}>
          <span>{currentLetter || ''}</span>
          <span>{base + 1} / {n}</span>
        </div>}
      </div>

      {/* What you are looking at, large: the legibility the 3D must not cost */}
      {current && !live && (
        <div className="text-center mt-4" aria-live="polite">
          <div className="text-[11px] tracking-[0.22em] uppercase text-white/40 font-mono mb-1">
            {[iso ? `${base + 1} / ${n}` : null, current.year, current.format, current.country].filter(Boolean).join(' · ')}
          </div>
          <div className="text-xl leading-tight text-white"><span className="italic">{current.artist}</span></div>
          <div className="text-base text-white/55 leading-snug">{current.title}</div>
        </div>
      )}
    </div>
  );
}
