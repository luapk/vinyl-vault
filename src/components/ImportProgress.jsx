// The import loader: where the records are coming from, where they are going,
// how far it has got and how long is left. Shared by the Discogs collection
// import and the file / pasted-list import (both routes, home and account).
//
// The transfer line is deliberately minimal: one hairline and one light that
// glides from the source to the Found Sound mark and lands with a soft ring.
// Everything that is information sits under it, said once each: the count in
// the headline serif, a two-tone bar (matched, and rows still to check), and
// the time left.
//
// The time left is MEASURED, not assumed. A Discogs collection arrives 100
// records a request and finishes in seconds; a file is one lookup a row, paced
// under the shared rate limit, so 1,000 rows is twenty minutes or more. One
// formula would be wrong for one of them, so the estimate comes from the run's
// own pace once it has a few rows to go on, and from the known pace before.
import { useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n.js';
import { SCRIPT } from '../lib/brand.js';
import { IMPORT_RATE_CAP } from '../lib/importBudget.js';

// Seconds a row (or a record) is expected to take before the run has shown
// its own pace: a file row is a lookup under IMPORT_RATE_CAP a minute; a
// Discogs page of 100 takes a second or two.
const PRIOR_SECONDS = { file: 60 / IMPORT_RATE_CAP, discogs: 0.02 };

export function etaSeconds({ kind, done, total, sample }) {
  const left = Math.max(0, total - done);
  if (!left) return 0;
  if (sample && done - sample.done >= 3) {
    const elapsed = (Date.now() - sample.at) / 1000;
    if (elapsed > 2) return left * (elapsed / (done - sample.done));
  }
  return left * (PRIOR_SECONDS[kind] ?? 1);
}

export function etaLabel(seconds) {
  if (seconds < 60) return t('importProg.underMinute');
  return t('importProg.minutes', { count: Math.round(seconds / 60) });
}

export default function ImportProgress({ kind, done, total, matched, background = false, onStop, stopLabel, children }) {
  // The pace is measured from the first progress the run reports, so a run
  // rejoined half way (a background job) is timed from where it was found.
  const sample = useRef(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (total > 0 && !sample.current) sample.current = { done, at: Date.now() };
  }, [done, total]);
  // Re-render every few seconds so the estimate keeps counting down between
  // rows on a slow run.
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const known = total > 0;
  const toCheck = Math.max(0, done - (matched ?? done));
  const pct = (n) => (known ? Math.min(100, (n / total) * 100) : 0);
  const fmt = (n) => Number(n).toLocaleString();
  const mono = { fontFamily: "'JetBrains Mono', monospace" };

  return (
    <div className="fs-import" data-import-progress={kind}>
      <div style={{ ...mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.28em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.55)' }}>
        {kind === 'discogs' ? t('importProg.fromDiscogs') : t('importProg.fromFile')}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', height: 64, margin: '22px 0 26px' }} aria-hidden="true">
        {kind === 'discogs'
          ? <img src="/discogs-logo-white.png" alt="" className="fs-discogs" style={{ height: 30, display: 'block' }} />
          : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 20, height: 26, border: '1.5px solid rgb(var(--fg))', borderRadius: '3px 8px 3px 3px', boxSizing: 'border-box' }} />
              <span style={{ ...mono, fontSize: 12, fontWeight: 700, letterSpacing: '0.14em' }}>CSV</span>
            </div>
          )}
        <div className="fs-lane">
          <div className="fs-glide" />
          <div className="fs-land" />
        </div>
        <img src={SCRIPT.white} alt="" className="fs-logo-dark" style={{ height: 60 }} />
        <img src={SCRIPT.black} alt="" className="fs-logo-light" style={{ height: 60 }} />
      </div>

      {known ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span data-import-count style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontSize: 64, lineHeight: 0.9 }}>{fmt(done)}</span>
          <span style={{ ...mono, fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.55)' }}>
            {t('importProg.of', { total: fmt(total) })}
          </span>
        </div>
      ) : (
        <div style={{ ...mono, fontSize: 13, color: 'rgba(var(--fg),0.55)' }}>{t('common.starting')}</div>
      )}

      <div role="progressbar" aria-valuemin={0} aria-valuemax={total || 0} aria-valuenow={done}
        style={{ display: 'flex', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', background: 'rgba(var(--fg),0.10)', marginTop: 14 }}>
        <div style={{ width: `${pct(done - toCheck)}%`, background: 'var(--mark)', transition: 'width 0.4s' }} />
        {toCheck > 0 && <div style={{ width: `${pct(toCheck)}%`, background: 'repeating-linear-gradient(-45deg, rgba(var(--fg),0.55) 0 2px, transparent 2px 6px)', transition: 'width 0.4s' }} />}
      </div>

      {matched != null && known && (
        <div style={{ display: 'flex', gap: 16, marginTop: 10, ...mono, fontSize: 11, letterSpacing: '0.06em', color: 'rgba(var(--fg),0.6)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mark)' }} />{t('import.matched', { count: matched })}
          </span>
          {toCheck > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i style={{ width: 10, height: 10, borderRadius: 2, background: 'repeating-linear-gradient(-45deg, rgba(var(--fg),0.6) 0 2px, transparent 2px 6px)' }} />{t('importProg.toCheck', { count: toCheck })}
            </span>
          )}
        </div>
      )}

      {known && (
        <div data-import-eta style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(var(--fg),0.14)', ...mono, fontSize: 12, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
          {etaLabel(etaSeconds({ kind, done, total, sample: sample.current }))}
        </div>
      )}

      {background && (
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, ...mono, fontSize: 11, color: 'rgba(var(--fg),0.6)' }}>
          <span className="fs-pulse" style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--mark)' }} />
          {t('importProg.background')}
        </div>
      )}

      {children && <div style={{ marginTop: 14 }}>{children}</div>}

      {onStop && (
        <button onClick={onStop}
          style={{ marginTop: 12, ...mono, fontSize: 12, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.6)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline', textUnderlineOffset: 4 }}>
          {stopLabel}
        </button>
      )}
    </div>
  );
}
