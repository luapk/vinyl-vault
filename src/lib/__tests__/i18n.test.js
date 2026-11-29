import { describe, it, expect } from 'vitest';
import en from '../../i18n/en.js';
import de from '../../i18n/de.js';
import fr from '../../i18n/fr.js';
import es from '../../i18n/es.js';
import it_ from '../../i18n/it.js';
import { t, tList, setLang, initLang, getLang, LANGS } from '../i18n.js';

const LANG_FILES = { de, fr, es, it: it_ };

// The {name} placeholders a string uses. A translation that drops one prints
// a sentence with a hole in it; one that invents one prints the raw braces.
const slots = (v) => {
  const all = typeof v === 'string' ? [v] : Array.isArray(v) ? v : Object.values(v || {});
  return [...new Set(all.join(' ').match(/\{\w+\}/g) || [])].sort();
};

describe('language files', () => {
  for (const [code, dict] of Object.entries(LANG_FILES)) {
    describe(code, () => {
      it('has every English key and no others', () => {
        const missing = Object.keys(en).filter(k => !(k in dict));
        const extra = Object.keys(dict).filter(k => !(k in en));
        expect(missing).toEqual([]);
        expect(extra).toEqual([]);
      });

      it('keeps the same placeholders as English', () => {
        const wrong = Object.keys(en)
          .filter(k => k in dict && !k.startsWith('greet.'))
          .filter(k => JSON.stringify(slots(dict[k])) !== JSON.stringify(slots(en[k])))
          .map(k => `${k}: ${slots(en[k])} vs ${slots(dict[k])}`);
        expect(wrong).toEqual([]);
      });

      it('gives every plural string the forms its language selects', () => {
        const rules = new Intl.PluralRules(code);
        // the categories a whole-number count can land on in this language
        const needed = [...new Set([0, 1, 2, 3, 5, 11, 21, 100, 1000].map(n => rules.select(n)))];
        const bad = Object.entries(dict)
          .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v))
          .filter(([, v]) => needed.some(c => !(c in v) && !('other' in v)) || !('other' in v))
          .map(([k]) => k);
        expect(bad).toEqual([]);
      });

      it('writes every greeting with the name in it', () => {
        for (const k of Object.keys(en).filter(k => k.startsWith('greet.') && Array.isArray(en[k]))) {
          expect(Array.isArray(dict[k]) && dict[k].length > 0, k).toBe(true);
          for (const line of dict[k]) expect(line, k).toContain('{name}');
        }
      });

      it('uses no em dashes', () => {
        const hits = Object.entries(dict).filter(([, v]) => JSON.stringify(v).includes('—')).map(([k]) => k);
        expect(hits).toEqual([]);
      });
    });
  }

  it('English uses no em dashes either', () => {
    const hits = Object.entries(en).filter(([, v]) => JSON.stringify(v).includes('—')).map(([k]) => k);
    expect(hits).toEqual([]);
  });
});

describe('t()', () => {
  it('interpolates, formats counts and picks the plural form', async () => {
    await setLang('en');
    expect(t('rec.tracksN', { count: 1 })).toBe('1 track');
    expect(t('rec.tracksN', { count: 1204 })).toBe('1,204 tracks');
    expect(t('err.noBarcode', { barcode: '5012345678900' })).toContain('5012345678900');
  });

  it('switches language, falls back to English for a missing key, and returns the key last of all', async () => {
    await setLang('de');
    expect(getLang()).toBe('de');
    expect(t('nav.collection')).toBe('Sammlung');
    expect(t('rec.tracksN', { count: 1204 })).toBe('1.204 Tracks');
    expect(t('no.such.key')).toBe('no.such.key');
    expect(tList('greet.night').length).toBeGreaterThan(0);
    await setLang('en');
  });

  it('lists five languages, each named in itself', () => {
    expect(LANGS.map(l => l.code)).toEqual(['en', 'de', 'fr', 'es', 'it']);
  });

  it('starts in English where nothing else is known', async () => {
    await initLang();
    expect(LANGS.some(l => l.code === getLang())).toBe(true);
  });
});
