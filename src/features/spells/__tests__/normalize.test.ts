import { normalizeText, searchTokens } from '../normalize';

describe('normalizeText', () => {
  it('ignores case and accents', () => {
    expect(normalizeText('Éclair de Foudre')).toBe('eclair de foudre');
    expect(normalizeText('NÉCROMANCIE')).toBe('necromancie');
    expect(normalizeText('Rôdeur')).toBe('rodeur');
  });

  it('gives the same key to every kind of apostrophe', () => {
    const keys = ["Otto's", 'Otto’s', 'Otto‘s', 'Ottoʼs', 'Otto`s', 'Otto´s', 'Ottos'].map(normalizeText);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe('ottos');
    expect(normalizeText('Main d’arcane')).toBe(normalizeText("main d'arcane"));
  });

  it('expands ligatures', () => {
    expect(normalizeText('Cœur')).toBe('coeur');
    expect(normalizeText('Cæsar')).toBe('caesar');
  });

  it('treats hyphens as spaces and collapses blanks', () => {
    expect(normalizeText('Arc-en-ciel')).toBe('arc en ciel');
    expect(normalizeText('  a   b \t c ')).toBe('a b c');
  });

  it('still strips French accents when String.prototype.normalize is missing', () => {
    const spy = jest.spyOn(String.prototype, 'normalize').mockImplementation(() => {
      throw new RangeError('no ICU');
    });
    try {
      expect(normalizeText('Éclair de Foudre, Rôdeur, Boule d’Énergie çà')).toBe(
        'eclair de foudre, rodeur, boule denergie ca',
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('survives decomposed input and an empty string', () => {
    expect(normalizeText('é')).toBe('e');
    expect(normalizeText('')).toBe('');
  });
});

describe('searchTokens', () => {
  it('splits a query into normalised words', () => {
    expect(searchTokens('  Boule  de FEU ')).toEqual(['boule', 'de', 'feu']);
  });

  it('gives no token for a blank query', () => {
    expect(searchTokens('')).toEqual([]);
    expect(searchTokens('  ’ ')).toEqual([]);
  });
});
