// The Crates tab: every crate as a glass crate with its front records standing
// in it, named by the app's own crate pill, in a staggered wall that turns as
// it scrolls. Picked in a hands-on audition (tower, glass, staggered, "same
// way") over a list of rows with an icon per action.
//
// What holds it together:
// - STAGGERED COLUMNS, as many as the width holds (about one per 230px): two
//   on a phone, up to four on a desktop, every other column dropped by half a
//   crate. No two crates share a row, so each turns at its own moment.
// - THE TURN IS THE SAME WAY for every crate: each starts a little turned
//   away, passes face-on through the middle of the screen and turns on past
//   it, so a scroll rolls one wave down the whole wall. (Mirrored columns were
//   tried and read as fussy.) Driven by scroll, written straight to the
//   elements in one rAF, never through React state. Still under reduced motion.
// - A TAP OPENS the crate in the collection. Editing sits behind ONE discreet
//   icon per crate (three dots): Rename, Colour, Delete, the chosen one opening
//   under that crate. A long press opens the same menu, and the tap that ends
//   it does not open the crate. Delete asks first and says the records stay.
// - The covers are the crate's own first four records; a crate whose records
//   have no art shows plain sleeves.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { t } from '../lib/i18n.js';
import { pillGlassStyle, pillNeutralStyle } from '../lib/pill.js';

const COL_W = 230;            // px of width per column
const TURN_TAU = 0.11;        // s: how quickly a crate catches up with the scroll
const MAX_COLS = 4;         // four across at most, even on a wide desktop
const LONG_PRESS_MS = 480;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const mono = "'JetBrains Mono', ui-monospace, monospace";

function Crate({ crate, W, frost }) {
  const D = W * 0.62, H = W * 0.42;
  const tint = crate.color || 'rgb(150,150,160)';
  const glass = `linear-gradient(180deg, color-mix(in srgb, ${tint} 30%, transparent), color-mix(in srgb, ${tint} 14%, transparent))`;
  const edge = `1px solid color-mix(in srgb, ${tint} 55%, transparent)`;
  const side = `color-mix(in srgb, ${tint} 18%, transparent)`;
  const covers = crate.covers.length ? crate.covers : [null];
  const n = Math.min(4, Math.max(1, crate.count, covers.length));
  const pill = crate.color ? pillGlassStyle(crate.color) : pillNeutralStyle();
  return (
    <div style={{ position: 'relative', width: W, height: W, transformStyle: 'preserve-3d' }}>
      <div style={{ position: 'absolute', bottom: 0, width: D, height: H, transformOrigin: '0 100%', transform: `translateZ(${-D}px) rotateY(-90deg)`, background: side, border: edge, borderRadius: 4 }} />
      <div style={{ position: 'absolute', bottom: 0, width: W, height: H, transformOrigin: '0 100%', transform: `translateZ(${-D}px)`, background: side, border: edge, borderRadius: 4 }} />
      {Array.from({ length: n }, (_, k) => {
        const z = -D * 0.86 + k * (D * 0.74 / Math.max(1, n - 1));
        const src = covers[(n - 1 - k) % covers.length];
        return (
          <div key={k} style={{
            position: 'absolute', left: '6%', width: '88%', aspectRatio: '1', bottom: 0, borderRadius: 3, overflow: 'hidden',
            transformOrigin: '50% 100%', transform: `translateZ(${z.toFixed(1)}px) translateY(${(-H * 0.18).toFixed(1)}px) rotateX(${(-7 + k * 1.5).toFixed(1)}deg)`,
            background: '#1b1b20', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)',
          }}>
            {src && <img src={src} alt="" loading="lazy" decoding="async" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
          </div>
        );
      })}
      <div style={{
        position: 'absolute', left: 0, bottom: 0, width: '100%', height: H, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 8%',
        background: glass, border: edge, ...(frost ? { WebkitBackdropFilter: 'blur(3px)', backdropFilter: 'blur(3px)' } : {}), boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
      }}>
        {/* The crate pill, as it appears everywhere else in the app. A long
            name runs to a second line: with fully rounded ends it is still
            the same pill. */}
        <span data-crate-pill style={{
          ...pill, display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '92%', borderRadius: 999, padding: '6px 12px',
          fontFamily: mono, fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', lineHeight: 1.3,
        }}>
          <span style={{ overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', textAlign: 'center' }}>{crate.name}</span>
          <span style={{ minWidth: 15, height: 15, padding: '0 3px', borderRadius: 999, background: 'rgba(var(--fg),0.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, letterSpacing: 0, flex: 'none' }}>{crate.count}</span>
        </span>
      </div>
    </div>
  );
}

const ctlStyle = (danger) => ({
  fontFamily: mono, fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', lineHeight: 1,
  padding: '10px 12px', borderRadius: 999, border: '1px solid rgba(var(--fg),0.18)', background: 'rgba(var(--fg),0.07)',
  color: danger ? '#e5484d' : 'rgba(var(--fg),0.92)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.12)', cursor: 'pointer',
});

function CrateCell({ crate, W, H, frost, palette, onOpen, onRename, onSetColor, onDelete, menuOpen, setMenu, register }) {
  const [action, setAction] = useState(null);        // null | 'rename' | 'colour' | 'delete'
  const [draft, setDraft] = useState(crate.name);
  const press = useRef({ timer: 0, fired: false });
  useEffect(() => () => clearTimeout(press.current.timer), []);
  const startPress = () => {
    press.current.fired = false;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      setMenu(crate.name);
      try { navigator.vibrate?.(8); } catch { /* not supported */ }
    }, LONG_PRESS_MS);
  };
  const endPress = () => clearTimeout(press.current.timer);
  const choose = (a) => { setMenu(null); setDraft(crate.name); setAction(a); };
  const saveName = () => {
    const v = draft.trim();
    if (v && v !== crate.name) onRename(crate.name, v);
    setAction(null);
  };
  return (
    <div data-crate={crate.name} style={{ position: 'relative' }}>
      <button type="button" aria-label={t('crates.open', { name: crate.name })}
        onPointerDown={startPress} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (press.current.fired) { press.current.fired = false; return; } onOpen(crate.name); }}
        style={{ position: 'relative', display: 'block', width: '100%', height: H, border: 0, background: 'none', padding: 0, cursor: 'pointer', perspective: 900, WebkitTouchCallout: 'none', userSelect: 'none' }}>
        <div ref={register} style={{ position: 'absolute', left: '50%', top: 14, transformStyle: 'preserve-3d', willChange: 'transform', transform: 'translateX(-50%) rotateX(-12deg) rotateY(-14deg)' }}>
          <Crate crate={crate} W={W} frost={frost} />
        </div>
      </button>
      {/* The one discreet edit control: three dots, top right of the crate. */}
      <button type="button" data-crate-more aria-label={t('crates.more', { name: crate.name })} aria-haspopup="menu" aria-expanded={menuOpen}
        onClick={(e) => { e.stopPropagation(); setMenu(menuOpen ? null : crate.name); }}
        style={{ position: 'absolute', top: 2, right: 4, width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(var(--fg),0.18)', background: 'rgba(var(--fg),0.07)', color: 'rgba(var(--fg),0.6)', WebkitBackdropFilter: 'blur(12px)', backdropFilter: 'blur(12px)', cursor: 'pointer', zIndex: 3 }}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="3" cy="7" r="1.4" fill="currentColor" /><circle cx="7" cy="7" r="1.4" fill="currentColor" /><circle cx="11" cy="7" r="1.4" fill="currentColor" /></svg>
      </button>
      {menuOpen && (
        <div role="menu" data-crate-menu onClick={(e) => e.stopPropagation()}
          style={{ position: 'absolute', top: 38, right: 4, zIndex: 4, display: 'flex', flexDirection: 'column', minWidth: 150, padding: 6, borderRadius: 16, border: '1px solid rgba(var(--fg),0.16)', background: 'color-mix(in srgb, rgb(var(--bg)) 74%, transparent)', WebkitBackdropFilter: 'blur(16px)', backdropFilter: 'blur(16px)', boxShadow: '0 12px 40px -12px rgba(0,0,0,0.55)' }}>
          {['rename', 'colour', 'delete'].map((a) => (
            <button key={a} type="button" role="menuitem" onClick={() => choose(a)}
              style={{ textAlign: 'left', fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', padding: 12, border: 0, borderRadius: 10, background: 'transparent', color: a === 'delete' ? '#e5484d' : 'rgba(var(--fg),0.92)', cursor: 'pointer' }}>
              {t(`crates.${a}`)}
            </button>
          ))}
        </div>
      )}
      {action && (
        <div data-crate-action={action} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '-4px 0 18px' }}>
          {action === 'rename' && (
            <>
              <input autoFocus value={draft} aria-label={t('crates.rename')} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setAction(null); }}
                style={{ flex: '1 1 140px', fontSize: 16, padding: '8px 14px', borderRadius: 999, border: '1px solid rgba(var(--fg),0.18)', background: 'rgba(var(--fg),0.07)', color: 'rgb(var(--fg))', outline: 'none' }} />
              <button type="button" onClick={saveName} style={ctlStyle()}>{t('crates.save')}</button>
            </>
          )}
          {action === 'colour' && (
            <>
              {[...palette.map(p => p.hex), null].map((hex) => {
                const on = (crate.color || null) === hex;
                return (
                  <button key={hex || 'none'} type="button" aria-label={hex ? hex : t('crates.noColour')} aria-pressed={on}
                    onClick={() => { onSetColor(crate.name, hex); setAction(null); }}
                    style={{ width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', padding: 0, outline: on ? '2px solid rgb(var(--fg))' : 'none', outlineOffset: 2,
                      ...(hex ? { background: `linear-gradient(135deg, ${hex}d8, ${hex}88)`, border: `1px solid ${hex}90`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,0.38), 0 4px 12px ${hex}45` } : { background: 'rgba(var(--fg),0.07)', border: '1px dashed rgba(var(--fg),0.3)' }) }} />
                );
              })}
              <button type="button" onClick={() => setAction(null)} style={ctlStyle()}>{t('common.cancel')}</button>
            </>
          )}
          {action === 'delete' && (
            <>
              <span style={{ flex: '1 1 100%', textAlign: 'center', fontSize: 14, color: 'rgba(var(--fg),0.6)' }}>{t('crates.deleteAsk', { name: crate.name, count: crate.count })}</span>
              <button type="button" onClick={() => { setAction(null); onDelete(crate.name); }} style={ctlStyle(true)}>{t('crates.deleteYes')}</button>
              <button type="button" onClick={() => setAction(null)} style={ctlStyle()}>{t('crates.keep')}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function CrateTower({ collection, crateNames, crateColors = {}, palette = [], onOpen, onRename, onSetColor, onDelete }) {
  const wrapRef = useRef(null);
  const [cols, setCols] = useState(2);
  const [menu, setMenu] = useState(null);
  const els = useRef(new Map());

  const crates = useMemo(() => crateNames.map((name) => {
    const inIt = collection.filter((r) => (r.crates || []).includes(name));
    return { name, count: inIt.length, color: crateColors[name] || null, covers: inIt.map((r) => r.coverUrl).filter((u) => u && !u.startsWith('data:')).slice(0, 4) };
  }), [collection, crateNames, crateColors]);

  // As many columns as the width holds.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCols(Math.max(2, Math.min(MAX_COLS, Math.floor(e.contentRect.width / COL_W)))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = cols > 2 ? 170 : 150, H = cols > 2 ? 210 : 186;

  // The turn, written straight to each crate, never through React state.
  // Each crate EASES toward the angle its place on screen asks for rather
  // than jumping to it: a mouse wheel scrolls in 100px notches, and mapping
  // position straight to angle turned the wall in visible steps on desktop.
  // The ease is timed in real seconds, so it feels the same at 60Hz and
  // 120Hz, and the loop stops once every crate has caught up. Position is
  // read off the cell, not the crate: the crate's own box changes with its
  // turn, which fed back into the angle.
  useEffect(() => {
    if (reducedMotion()) return;
    let raf = 0, last = 0;
    const cur = new Map();
    const pose = (el, d) => {
      el.style.transform = `translateX(-50%) rotateX(${(-10 - d * 6).toFixed(2)}deg) rotateY(${(-14 + d * 30).toFixed(2)}deg) scale(${(1 - Math.abs(d) * 0.1).toFixed(3)})`;
    };
    const tick = (now) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; // the first frame of a move is one frame, not a snap
      last = now;
      const k = 1 - Math.exp(-dt / TURN_TAU);
      const vh = window.innerHeight, mid = vh / 2;
      let moving = false;
      for (const el of els.current.values()) {
        const r = (el.parentElement || el).getBoundingClientRect();
        const target = Math.max(-1, Math.min(1, (r.top + r.height / 2 - mid) / mid));
        if (r.bottom < -200 || r.top > vh + 200) { cur.set(el, target); continue; }
        const was = cur.has(el) ? cur.get(el) : target;
        const d = Math.abs(target - was) < 0.002 ? target : was + (target - was) * k;
        if (d !== target) moving = true;
        if (d !== was || !cur.has(el)) pose(el, d);
        cur.set(el, d);
      }
      if (moving) raf = requestAnimationFrame(tick);
      else last = 0;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    tick(performance.now());
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, [cols, crates]);

  // A tap anywhere else closes the menu.
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (!e.target.closest?.('[data-crate-menu],[data-crate-more]')) setMenu(null); };
    const esc = (e) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [menu]);

  const columns = Array.from({ length: cols }, (_, ci) => crates.filter((_, k) => k % cols === ci));
  return (
    <div ref={wrapRef} data-crate-tower style={{ width: '100%' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `0 ${cols > 2 ? 18 : 6}px`, alignItems: 'start', maxWidth: cols * 240, margin: '0 auto' }}>
        {columns.map((list, ci) => (
          <div key={ci} style={{ paddingTop: ci % 2 ? Math.round(H / 2) : 0 }}>
            {list.map((c) => (
              <CrateCell key={c.name} crate={c} W={W} H={H} frost={cols <= 2} palette={palette}
                onOpen={onOpen} onRename={onRename} onSetColor={onSetColor} onDelete={onDelete}
                menuOpen={menu === c.name} setMenu={setMenu}
                register={(el) => { if (el) els.current.set(c.name, el); else els.current.delete(c.name); }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
