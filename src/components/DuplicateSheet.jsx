// "You already have this one": the sheet that rises when Save is tapped on a
// release already in the collection.
//
// Record identity is the Discogs release id, so saving one already owned used
// to merge into it silently and leave it where it was first filed. A user saved
// a record he had owned since September several times, could not find it, and
// in the end re-identified a different record onto the same release to make it
// stick. The sheet puts his copy beside this scan, so the answer is visible
// before the question is: add a second copy, or don't add it. Tapping outside
// or Escape is "don't add it"; nothing is saved without a yes.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { t, locale } from '../lib/i18n.js';
import { countryLabel } from '../lib/countryFlag.js';

function Sleeve({ src, label, meta }) {
  return (
    <div style={{ flex: '0 1 150px', minWidth: 0, textAlign: 'center' }}>
      <div style={{ aspectRatio: '1', borderRadius: 6, overflow: 'hidden', background: 'rgba(var(--fg),0.08)' }}>
        {src && <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
      </div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', marginTop: 10 }}>{label}</div>
      {meta && <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: 'rgba(var(--fg),0.6)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{meta}</div>}
    </div>
  );
}

export function addedOn(savedAt, now = new Date()) {
  if (!savedAt) return null;
  const d = new Date(savedAt);
  const opts = { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) };
  return d.toLocaleDateString(locale(), opts);
}

export default function DuplicateSheet({ owned, scanCover, scan, onAdd, onCancel }) {
  const firstRef = useRef(null);
  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const date = addedOn(owned.savedAt);
  const scanMeta = [scan.catalogNumber, scan.country && countryLabel(scan.country)].filter(Boolean).join(' · ');
  const btn = { width: '100%', padding: '14px 10px', borderRadius: 12, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', cursor: 'pointer' };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 80 }}>
      <div onClick={onCancel} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', animation: 'dupFade 0.2s ease-out' }} />
      <div data-already-owned role="dialog" aria-modal="true" aria-labelledby="dup-title"
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, margin: '0 auto', maxWidth: 480,
          background: 'rgb(var(--bg))', color: 'rgb(var(--fg))', borderRadius: '22px 22px 0 0',
          boxShadow: '0 -1px 0 rgba(var(--fg),0.16), 0 -20px 60px -20px rgba(0,0,0,0.5)',
          padding: '14px 24px calc(28px + env(safe-area-inset-bottom, 0px))',
          animation: 'dupSheetIn 0.35s cubic-bezier(.2,.8,.3,1)',
        }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: 'rgba(var(--fg),0.18)', margin: '0 auto 18px' }} />
        <h2 id="dup-title" style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontWeight: 400, fontSize: 30, lineHeight: 1.05, textAlign: 'center', margin: 0 }}>
          {t('dup.title')}
        </h2>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, alignItems: 'flex-start', margin: '20px 0 18px' }}>
          <Sleeve src={owned.coverUrl} label={t('dup.yours')} meta={date ? t('dup.added', { date }) : null} />
          <div aria-hidden="true" style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontSize: 28, alignSelf: 'center', color: 'rgba(var(--fg),0.5)', marginTop: -24 }}>=</div>
          <Sleeve src={scanCover} label={t('dup.thisScan')} meta={scanMeta} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button ref={firstRef} onClick={onAdd} className="dup-primary" style={btn}>{t('dup.addCopy')}</button>
          <button onClick={onCancel} style={{ ...btn, background: 'transparent', color: 'rgb(var(--fg))', border: '1px solid rgba(var(--fg),0.18)' }}>{t('dup.dontAdd')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
