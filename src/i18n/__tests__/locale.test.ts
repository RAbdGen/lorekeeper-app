import { LOCALE_PREFERENCES, parseLocalePreference, resolveLocale } from '../locale';

describe('resolveLocale', () => {
  it('follows a French phone', () => {
    expect(resolveLocale('system', ['fr'])).toBe('fr');
  });

  it('follows an English phone', () => {
    expect(resolveLocale('system', ['en'])).toBe('en');
  });

  it('falls back to English for other languages', () => {
    expect(resolveLocale('system', ['de'])).toBe('en');
    expect(resolveLocale('system', [])).toBe('en');
    expect(resolveLocale('system', [null])).toBe('en');
  });

  it('takes the first supported language of the phone list', () => {
    expect(resolveLocale('system', ['de', 'fr'])).toBe('fr');
  });

  it('lets a forced preference win over the phone', () => {
    expect(resolveLocale('en', ['fr'])).toBe('en');
    expect(resolveLocale('fr', ['de'])).toBe('fr');
  });
});

describe('parseLocalePreference', () => {
  it('accepts the three known values', () => {
    for (const value of LOCALE_PREFERENCES) expect(parseLocalePreference(value)).toBe(value);
  });

  it('treats missing or unknown values as system', () => {
    expect(parseLocalePreference(null)).toBe('system');
    expect(parseLocalePreference(undefined)).toBe('system');
    expect(parseLocalePreference('de')).toBe('system');
  });
});
