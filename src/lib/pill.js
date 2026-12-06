// The app's crate pill: a glass lozenge in the crate's own colour. One copy,
// shared by the crate chips (under the carousel, on a record) and the crate
// tower on the Crates tab, so the two can never drift into different pills.
export function pillGlassStyle(col, extraStyle = {}) {
  return {
    background: `linear-gradient(135deg, ${col}d8 0%, ${col}88 100%)`,
    border: `1px solid ${col}90`,
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow: `inset 0 1.5px 0 rgba(255,255,255,0.38), inset 0 -1px 0 rgba(0,0,0,0.10), 0 4px 16px ${col}45`,
    color: 'rgba(var(--fg),0.95)',
    ...extraStyle,
  };
}

// The same pill for a crate with no colour of its own.
export function pillNeutralStyle(extraStyle = {}) {
  return {
    // A frosted backing in the page colour: the bare 7% wash vanished over a
    // pale record sleeve (the tower stands its pills in front of covers).
    background: 'linear-gradient(rgba(var(--fg),0.07), rgba(var(--fg),0.07)), rgba(var(--bg),0.62)',
    border: '1px solid rgba(var(--fg),0.18)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.12)',
    color: 'rgba(var(--fg),0.95)',
    ...extraStyle,
  };
}
