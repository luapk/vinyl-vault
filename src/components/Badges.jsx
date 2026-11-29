// Milestone badges: the full-screen unlock card, and the grid in the account
// panel. Tier data and all the earned/celebrated logic live in lib/badges.js.
import { useEffect, useRef } from 'react';
import {
  Alien, Planet, Rocket, RocketLaunch, FlyingSaucer, MoonStars,
  Meteor, Star, Sun, LockSimple, X,
  ClockCounterClockwise, Hourglass, Spiral, Aperture,
  Faders, Ear, Waves, Shuffle, Infinity as InfinityIcon,
  Suitcase, Stamp, AirplaneTilt, GlobeHemisphereWest, Globe,
} from '@phosphor-icons/react';
import {
  SUITES, suiteUnlocked, suiteNext, suiteProgress, highestEarned, suiteLedger,
} from '../lib/badges.js';
import { t, fmtNum, dateLocale } from '../lib/i18n.js';

const suiteCelebrated = (ledger, id) => suiteLedger(ledger, id).celebrated;

const ICONS = {
  Alien, Planet, Rocket, RocketLaunch, FlyingSaucer, MoonStars, Meteor, Star, Sun,
  ClockCounterClockwise, Hourglass, Spiral, Aperture,
  Faders, Ear, Waves, Shuffle, Infinity: InfinityIcon,
  Suitcase, Stamp, AirplaneTilt, GlobeHemisphereWest, Globe,
};
const iconFor = (name) => ICONS[name] || Star;

const ACID = '#cafe04';
const INK = '#08080c';

const fmt = (n) => fmtNum(n);

// Tier names, lines and units come from the language files, keyed on the
// suite and the threshold, so badges.js stays free of React and of copy.
const SUITE_OF = (id) => SUITES.find(s => s.id === id) || SUITES[0];
const nameOf = (suite, tier) => t(`badge.${suite.id}.${tier.count}.name`);
const lineOf = (suite, tier) => t(`badge.${suite.id}.${tier.count}.line`);
const titleOf = (suite) => t(`badge.suite.${suite.id}`);
const unitOf = (suite, n) => t(`badge.unit.${suite.id}`, { count: n });

const fmtDate = (ts) => {
  if (!ts) return null;
  try {
    return new Date(ts).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return null;
  }
};

// "12 more to Escape Velocity" was enough when records were the only unit;
// with four ladders the unit has to be said.
function nextLine(suite, value, next) {
  if (!next) return suite.id === 'records' ? t('badge.allVault') : t('badge.allSuite', { suite: titleOf(suite) });
  const gap = Math.max(0, next.count - value);
  return t('badge.more', { n: fmt(gap), unit: unitOf(suite, gap), name: nameOf(suite, next) });
}

const reducedMotion = () =>
  typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ----- fanfare ---------------------------------------------------------------
// A rising major arpeggio over a soft held chord: triumphant, about a second
// and a half, and quiet enough to land on a phone speaker without startling
// anyone. Same Web Audio approach as the save chime, one octave brighter.
function playFanfare() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    ctx.resume?.().catch(() => {});

    const master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);

    const voice = (freq, start, dur, peak, type = 'triangle') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(master);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    };

    const tk = ctx.currentTime + 0.05;
    // C major arpeggio climbing to the octave, the last note held long.
    voice(523.25, tk,        0.42, 0.20);
    voice(659.25, tk + 0.10, 0.42, 0.20);
    voice(783.99, tk + 0.20, 0.48, 0.21);
    voice(1046.50, tk + 0.32, 1.30, 0.24);
    // Sine octave above the final note for shine, and a low fifth for weight.
    voice(2093.00, tk + 0.34, 0.90, 0.055, 'sine');
    voice(261.63, tk + 0.30, 1.30, 0.10, 'sine');
    voice(392.00, tk + 0.30, 1.30, 0.07, 'sine');

    setTimeout(() => ctx.close().catch(() => {}), 2600);
  } catch { /* audio unavailable: the card is the reward, the sound is a bonus */ }
}

// ----- full-screen unlock card ----------------------------------------------

// `suite` decides the colour, the unit and the ladder the card ends on. It
// defaults to the records ladder, which is what every card was before the
// other suites existed.
export function BadgeCelebration({ badge, suite = SUITES[0], count, celebrated = [], onClose, onViewBadges }) {
  const Icon = iconFor(badge.icon);
  const ACID = suite.colour;
  const next = suiteNext(suite, count, celebrated);
  const unlocked = suiteUnlocked(suite, count, celebrated);
  const still = reducedMotion();
  const playedRef = useRef(false);

  useEffect(() => {
    if (playedRef.current) return;
    playedRef.current = true;
    playFanfare();
    if (navigator.vibrate) { try { navigator.vibrate([18, 60, 28]); } catch { /* unsupported */ } }
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rise = (delay) => (still ? {} : { animation: `fadeUp 0.5s cubic-bezier(0.22,1,0.36,1) ${delay}s both` });

  return (
    <div role="dialog" aria-modal="true" aria-label={t('badge.unlockedAria', { name: nameOf(suite, badge) })}
      style={{
        position: 'fixed', inset: 0, zIndex: 600,
        background: ACID, color: INK,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '32px 24px', textAlign: 'center', overflow: 'hidden',
        animation: still ? undefined : 'badgeFlash 0.42s ease-out both',
      }}>

      {/* Rings pushing out from behind the seal */}
      {!still && [0, 0.55, 1.1].map((d, i) => (
        <span key={i} aria-hidden="true" style={{
          position: 'absolute', top: '50%', left: '50%', width: 220, height: 220,
          marginTop: -110, marginLeft: -110, borderRadius: '50%',
          border: `1.5px solid ${INK}`, pointerEvents: 'none', opacity: 0,
          animation: `badgeRing 2.4s ease-out ${0.25 + d}s infinite`,
        }} />
      ))}

      <div style={{ position: 'relative', zIndex: 1, maxWidth: 400, width: '100%' }}>

        <div style={{ fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.28em', textTransform: 'uppercase', color: 'rgba(8,8,12,0.75)', marginBottom: 22, ...rise(0.05) }}>
          {suite.id === 'records' ? t('badge.unlocked') : t('badge.suiteUnlocked', { suite: titleOf(suite) })}
        </div>

        {/* The seal */}
        <div style={{
          width: 132, height: 132, borderRadius: '50%', margin: '0 auto 26px',
          background: INK, color: ACID,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 22px 50px -18px rgba(8,8,12,0.6)',
          animation: still ? undefined : 'badgeSeal 0.72s cubic-bezier(0.34,1.5,0.5,1) 0.12s both',
        }}>
          <Icon size={62} weight="fill" />
        </div>

        <h2 style={{ fontSize: 40, lineHeight: 1.04, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 10px', ...rise(0.30) }}>
          {nameOf(suite, badge)}
        </h2>

        <div style={{ fontSize: 12, fontFamily: 'monospace', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(8,8,12,0.75)', marginBottom: 16, ...rise(0.36) }}>
          {fmt(badge.count)} {unitOf(suite, badge.count)}
        </div>

        <p style={{ fontSize: 16, lineHeight: 1.5, color: 'rgba(8,8,12,0.78)', margin: '0 auto 26px', maxWidth: 320, ...rise(0.42) }}>
          {lineOf(suite, badge)}
        </p>

        {/* Where this sits on the ladder, so the card ends on a next step */}
        <div style={{ maxWidth: 300, margin: '0 auto 30px', ...rise(0.50) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(8,8,12,0.75)', marginBottom: 8 }}>
            <span>{unlocked.size} of {suite.tiers.length} unlocked</span>
            {next && <span>{t('badge.nextAt', { n: fmt(next.count) })}</span>}
          </div>
          <div style={{ height: 5, borderRadius: 3, background: 'rgba(8,8,12,0.16)', overflow: 'hidden' }}>
            <div style={{
              width: `${Math.round(suiteProgress(suite, count, next) * 100)}%`, height: '100%',
              background: INK, borderRadius: 3,
              transition: still ? 'none' : 'width 0.8s cubic-bezier(0.22,1,0.36,1)',
            }} />
          </div>
          <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(8,8,12,0.75)', marginTop: 9 }}>
            {nextLine(suite, count, next)}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', ...rise(0.58) }}>
          <button onClick={onViewBadges}
            style={{
              padding: '12px 22px', borderRadius: 40, cursor: 'pointer',
              background: INK, color: ACID, border: `1px solid ${INK}`,
              fontSize: 13, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.08em',
            }}>
            {t('badge.view')}
          </button>
          <button onClick={onClose}
            style={{
              padding: '12px 22px', borderRadius: 40, cursor: 'pointer',
              background: 'transparent', color: 'rgba(8,8,12,0.75)',
              border: '1px solid rgba(8,8,12,0.28)',
              fontSize: 13, fontFamily: 'monospace', letterSpacing: '0.08em',
            }}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ----- profile chip ----------------------------------------------------------

// The rank a collection has reached, small enough to sit inline beside the
// record count on a profile. Derived from the count alone, so it works on
// anyone's profile: the badge ledger is local to its owner's device, but the
// number of records they have is public.
//
// Renders nothing below the first milestone. A collector with 12 records does
// not need a "no badge yet" marker on their profile.
export function BadgeChip({ count = 0, size = 'md' }) {
  const tier = highestEarned(count);
  if (!tier) return null;
  const Icon = iconFor(tier.icon);
  const small = size === 'sm';

  return (
    <span
      title={`${nameOf(SUITE_OF('records'), tier)}: ${fmt(tier.count)} ${unitOf(SUITE_OF('records'), tier.count)}`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: small ? 4 : 5,
        padding: small ? '2px 7px 2px 5px' : '3px 9px 3px 6px',
        borderRadius: 20, background: ACID, color: INK,
        fontSize: small ? 10 : 11, fontFamily: 'monospace', fontWeight: 700,
        letterSpacing: '0.06em', whiteSpace: 'nowrap', verticalAlign: 'middle',
      }}>
      <Icon size={small ? 11 : 13} weight="fill" />
      {nameOf(SUITE_OF('records'), tier)}
    </span>
  );
}

// ----- account panel grid ----------------------------------------------------

export function BadgeGrid({ suite = SUITES[0], count = 0, celebrated = [], dates = {} }) {
  const ACID = suite.colour;
  const unlocked = suiteUnlocked(suite, count, celebrated);
  const next = suiteNext(suite, count, celebrated);
  const pct = Math.round(suiteProgress(suite, count, next) * 100);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 7 }}>
        <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.6)' }}>
          {fmt(count)} {unitOf(suite, count)}
        </span>
        <span style={{ fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.1em', color: 'rgba(var(--fg),0.35)' }}>
          {unlocked.size}/{suite.tiers.length} unlocked
        </span>
      </div>

      <div style={{ height: 4, borderRadius: 3, background: 'rgba(var(--fg),0.09)', overflow: 'hidden', marginBottom: 8 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: ACID, borderRadius: 3, transition: 'width 0.6s ease' }} />
      </div>

      <p style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', margin: '0 0 14px' }}>
        {nextLine(suite, count, next)}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {suite.tiers.map(tier => {
          const Icon = iconFor(tier.icon);
          const got = unlocked.has(tier.count);
          const isNext = next?.count === tier.count;
          const on = got ? fmtDate(dates[tier.count]) : null;
          return (
            <div key={tier.count}
              title={got ? `${nameOf(suite, tier)}: ${lineOf(suite, tier)}${on ? ` (${t('badge.unlockedOn', { date: on })})` : ''}` : t('badge.locked', { n: fmt(tier.count), unit: unitOf(suite, tier.count) })}
              style={{
                borderRadius: 12, padding: '13px 6px 10px', textAlign: 'center',
                minHeight: 96, display: 'flex', flexDirection: 'column', justifyContent: 'center',
                background: got ? ACID : 'rgba(var(--fg),0.03)',
                border: got
                  ? '1px solid rgba(8,8,12,0.18)'
                  : `1px ${isNext ? 'solid' : 'dashed'} rgba(var(--fg),${isNext ? 0.22 : 0.12})`,
                color: got ? INK : 'rgba(var(--fg),0.42)',
                opacity: got ? 1 : 0.7,
              }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 7, position: 'relative' }}>
                <Icon size={26} weight={got ? 'fill' : 'regular'} />
                {!got && (
                  <LockSimple size={10} weight="fill"
                    style={{ position: 'absolute', right: 'calc(50% - 20px)', bottom: -1, opacity: 0.55 }} />
                )}
              </div>
              {/* The one being worked towards is named, so there is something
                  to aim at. The ones beyond it stay a surprise. */}
              <div style={{ fontSize: 11, fontWeight: got ? 700 : 500, lineHeight: 1.2, marginBottom: 3 }}>
                {got || isNext ? nameOf(suite, tier) : '???'}
              </div>
              <div style={{ fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.06em', opacity: got ? 0.6 : 0.85 }}>
                {fmt(tier.count)}
              </div>
              {on && (
                <div style={{ fontSize: 9, fontFamily: 'monospace', letterSpacing: '0.02em', opacity: 0.5, marginTop: 3 }}>
                  {on}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ----- standalone panel ------------------------------------------------------
// Its own screen rather than an accordion drawer: four ladders of tiles need
// more room than a menu row gives them.

// values: { records, decades, range, passport }. ledger: the whole badge
// ledger. dates: allUnlockDates' output, keyed by suite id.
export function BadgesPanel({ values = {}, ledger = {}, dates = {}, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog" aria-modal="true" aria-label={t('acct.badges')}
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6"
        style={{
          background: 'rgba(var(--bg),0.97)', border: '1px solid rgba(var(--fg),0.10)',
          backdropFilter: 'blur(32px)', WebkitBackdropFilter: 'blur(32px)',
          boxShadow: '0 32px 64px rgba(0,0,0,0.5)', maxHeight: '92vh', overflowY: 'auto',
        }}
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between mb-5">
          <h2 style={{ fontSize: 20, fontWeight: 600, color: 'rgba(var(--fg),0.9)' }}>{t('acct.badges')}</h2>
          <button onClick={onClose} aria-label={t('badge.close')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'rgba(var(--fg),0.45)', display: 'flex' }}>
            <X size={16} />
          </button>
        </div>

        {SUITES.map((suite, i) => (
          <section key={suite.id} aria-label={t('badge.suiteAria', { suite: titleOf(suite) })} style={{ marginTop: i ? 26 : 0 }}>
            {/* Every suite is headed, records included: with four ladders an
                unlabelled first grid reads as "the badges" and the rest as
                something else. The swatch ties the heading to its colour. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: suite.note ? 3 : 10 }}>
              <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', background: suite.colour, flexShrink: 0 }} />
              <h3 style={{ fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 700, color: 'rgba(var(--fg),0.75)', margin: 0 }}>
                {titleOf(suite)}
              </h3>
            </div>
            {suite.note && (
              <p style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(var(--fg),0.4)', margin: '0 0 10px 17px' }}>{suite.note}</p>
            )}
            <BadgeGrid suite={suite} count={values[suite.id] || 0}
              celebrated={suiteCelebrated(ledger, suite.id)} dates={dates[suite.id] || {}} />
          </section>
        ))}
      </div>
    </div>
  );
}
