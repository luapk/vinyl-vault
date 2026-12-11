// The free-tier limit card: what a Digger account sees when /api/scan refuses
// a scan (FREE_SCANS a month, photo and barcode alike) or a record past
// FREE_RECORDS. Picked in an audition over a bottom sheet with a meter and a
// full acid takeover: the crate with its arms folded says "limit" before a
// word is read, and the card is the About walkthrough card's shape, an object
// people have already met.
//
// It is the walkthrough card's construction, and keeps its two rules: the
// disc's ring in the page colour knocks the keyline out where the disc
// crosses it, and in light mode the keyline and eyebrow go to ink, since acid
// on a light ground is 1.11:1. The disc stays acid in both; it is a fill
// behind black-and-white artwork, not text.
//
// Upgrade opens the plans rather than going straight to checkout: the choice
// of plan (and the founding price) lives there. Not now, a tap outside or
// Escape closes it. Both states say that what is already in the collection
// stays, because a limit message is otherwise read as a threat to it.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight } from '@phosphor-icons/react';
import { t, locale } from '../lib/i18n.js';
import { ReelPill } from './DemoReel.jsx';
import { FREE_SCANS, FREE_RECORDS, PRICE_SELECTOR_YEAR } from '../lib/pricing.js';

const ACID = '#cafe04';
const INK = '#0d0c0a';

// When the free scans come back: the period end the server keeps, or, if that
// has already passed (the server resets it on the next scan), the first of
// next month, which is where the server will set it.
export function scansBackOn(periodEnd, now = new Date()) {
  let d = periodEnd ? new Date(periodEnd) : null;
  if (!d || isNaN(d) || d <= now) d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  // non-breaking, so the day never wraps away from its month
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long' }).replace(/ /g, '\u00a0');
}

export default function LimitCard({ reason, periodEnd, onUpgrade, onClose }) {
  const upRef = useRef(null);
  useEffect(() => {
    upRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const light = document.documentElement.getAttribute('data-theme') === 'light';
  const accent = light ? INK : ACID;
  const full = reason === 'collection';
  const n = full ? FREE_RECORDS : FREE_SCANS;

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 85, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '96px 16px 24px' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', animation: 'dupFade 0.2s ease-out' }} />
      <div data-limit-card={reason} role="dialog" aria-modal="true" aria-labelledby="limit-title"
        style={{
          position: 'relative', width: '100%', maxWidth: 360, textAlign: 'center',
          background: 'rgb(var(--bg))', color: 'rgb(var(--fg))', border: `1px solid ${accent}`, borderRadius: 24,
          padding: '92px 20px 20px', animation: 'dupSheetIn 0.35s cubic-bezier(.2,.8,.3,1)',
        }}>
        <div aria-hidden="true" style={{
          position: 'absolute', left: '50%', top: -78, transform: 'translateX(-50%)', width: 150, height: 150, borderRadius: '50%',
          background: ACID, boxShadow: '0 0 0 6px rgb(var(--bg))', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', overflow: 'hidden',
        }}>
          <img src="/limit-arms.webp" alt="" width="118" style={{ display: 'block', marginBottom: 4 }} />
        </div>
        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: accent }}>
          {t(full ? 'limit.card.recordsCount' : 'limit.card.scansCount', { n })}
        </div>
        <h2 id="limit-title" style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontWeight: 400, fontSize: 34, lineHeight: 1.02, margin: '8px 0 10px', textWrap: 'balance' }}>
          {t(full ? 'limit.card.recordsTitle' : 'limit.card.scansTitle', { n })}
        </h2>
        <p style={{ fontSize: 15, lineHeight: 1.45, color: 'rgba(var(--fg),0.78)', margin: '0 0 18px' }}>
          {full ? t('limit.card.recordsBody', { n }) : t('limit.card.scansBody', { date: scansBackOn(periodEnd) })}
        </p>
        <ReelPill ref={upRef} data-limit-upgrade onClick={onUpgrade} label={t('limit.card.upgrade')} icon={ArrowRight} iconSide="right"
          style={{ boxShadow: 'none' }} />
        <button onClick={onClose} style={{ display: 'block', margin: '12px auto 0', background: 'none', border: 0, padding: '8px 16px', fontSize: 15, color: 'rgb(var(--fg))', cursor: 'pointer' }}>
          {t('limit.card.notNow')}
        </button>
        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.55)', marginTop: 6 }}>
          {t('limit.card.from', { price: `£${PRICE_SELECTOR_YEAR}` })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
