// The app's five languages, and the one function every screen calls: t().
//
// Deliberately no library. What the app needs is a lookup, interpolation and
// plurals, and the platform already does the hard part of plurals
// (Intl.PluralRules), so i18next would be 15KB solving problems we do not
// have. English is bundled and is the fallback for any key a language lacks;
// the other four are separate chunks, so an English reader downloads none of
// them.
//
// A string is either plain text with {name} placeholders, or a plural object
// keyed by Intl.PluralRules category ({ one, other }, and whatever else a
// language needs). Pass { count } to pick the form.
//
// The choice is stored device-wide (vv_lang), not per user: the splash, the
// reel, the pricing screen and sign-in all render before there is a user, and
// they are the screens a new visitor reads first.

import { useSyncExternalStore } from 'react';
import en from '../i18n/en.js';

export const LANGS = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
];

const LOADERS = {
  de: () => import('../i18n/de.js'),
  fr: () => import('../i18n/fr.js'),
  es: () => import('../i18n/es.js'),
  it: () => import('../i18n/it.js'),
};

const KEY = 'vv_lang';

let lang = 'en';
let dict = en;
let plural = new Intl.PluralRules('en');
const subs = new Set();

export const getLang = () => lang;

// The BCP 47 tag for Intl formatters. en-GB, because the product is British:
// dates read 29 Nov, not Nov 29.
export const locale = () => (lang === 'en' ? 'en-GB' : lang);

function pick(entry, vars) {
  if (entry && typeof entry === 'object') {
    const n = Number(vars?.count);
    return entry[plural.select(Number.isFinite(n) ? n : 0)] ?? entry.other;
  }
  return entry;
}

export function t(key, vars) {
  let s = pick(dict[key], vars);
  if (s == null) s = pick(en[key], vars);
  if (s == null) return key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    if (vars[k] == null) return m;
    // counts are formatted for the language: 1,204 / 1.204 / 1 204
    return typeof vars[k] === 'number' ? fmtNum(vars[k]) : String(vars[k]);
  });
}

// A list of strings (the greeting pools), with the same English fallback.
export function tList(key) {
  const v = Array.isArray(dict[key]) ? dict[key] : en[key];
  return Array.isArray(v) ? v : [];
}

// For dates: in English, the reader's own system locale, which is what every
// date in the app used before there were languages (en-US readers keep Nov
// 29). In any other language, that language.
export const dateLocale = () => (lang === 'en' ? undefined : lang);

export const fmtNum = (n) => Number(n).toLocaleString(locale());

function readStored() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

// The stored choice, else the first of the browser's languages we have, else
// English. Only the primary subtag matters: de-AT and de-CH read German.
export function detectLang() {
  const stored = readStored();
  if (stored && LANGS.some(l => l.code === stored)) return stored;
  const prefs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  for (const p of prefs) {
    const code = String(p || '').toLowerCase().split('-')[0];
    if (LANGS.some(l => l.code === code)) return code;
  }
  return 'en';
}

async function load(code) {
  if (code === 'en' || !LOADERS[code]) return en;
  const mod = await LOADERS[code]();
  return mod.default;
}

function apply(code, d) {
  lang = code;
  dict = d;
  plural = new Intl.PluralRules(code);
  if (typeof document !== 'undefined') document.documentElement.lang = code;
  subs.forEach(fn => fn());
}

// Called once before the first render, so a German visitor never sees a flash
// of English. A language that fails to load (offline on a first visit) falls
// back to English rather than holding the app up.
export async function initLang() {
  const code = detectLang();
  try { apply(code, await load(code)); } catch { apply('en', en); }
}

export async function setLang(code) {
  if (!LANGS.some(l => l.code === code) || code === lang) return;
  const d = await load(code);
  try { localStorage.setItem(KEY, code); } catch { /* the choice lasts this visit */ }
  apply(code, d);
}

const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

// Re-renders the caller when the language changes. The app root calls it, and
// nothing below the root is memoised, so the whole tree follows.
export function useLang() {
  return useSyncExternalStore(subscribe, getLang, getLang);
}
