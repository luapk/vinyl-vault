import { LANGS, getLang, setLang, t, useLang } from '../lib/i18n.js';

// The language switch. A native select, because on a phone it opens the
// system picker, the one control everybody already knows. Each language is
// named in itself, so somebody who cannot read the current one can still find
// theirs. Shown on the screens a new visitor meets (pricing, sign-in) as well
// as in the account panel: the language is picked from the browser on the
// first visit, and the person it guessed wrong for has no account yet.
export default function LanguageSelect({ style, ink = 'var(--fg)' }) {
  useLang();
  const rgb = ink.startsWith('var') ? `rgba(${ink},` : null;
  const c = (a) => (rgb ? `${rgb}${a})` : `rgba(8,8,12,${a})`);
  return (
    <select aria-label={t('acct.language')} value={getLang()} onChange={e => setLang(e.target.value)}
      style={{ fontSize: 13, fontFamily: 'monospace', color: c(0.85), background: c(0.06), border: `1px solid ${c(0.18)}`, borderRadius: 999, padding: '5px 12px', cursor: 'pointer', ...style }}>
      {LANGS.map(l => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
    </select>
  );
}
