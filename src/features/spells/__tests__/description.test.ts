import { parsePlainText, parseDescription } from '../description';
import { srdSpell } from '../../../test-utils/srd';

describe('parseDescription', () => {
  it('returns nothing for an empty description', () => {
    expect(parseDescription('')).toEqual([]);
    expect(parseDescription(null)).toEqual([]);
    expect(parseDescription(undefined)).toEqual([]);
  });

  it('keeps one paragraph per line and skips blank lines', () => {
    expect(parseDescription('One.\n\nTwo.')).toEqual([
      { type: 'paragraph', text: 'One.' },
      { type: 'paragraph', text: 'Two.' },
    ]);
  });

  describe.each(['en', 'fr'] as const)('Confusion (%s): a table between paragraphs', (locale) => {
    const blocks = parseDescription(srdSpell('confusion').translations?.[locale]?.description);

    it('is made of paragraph, table, paragraph', () => {
      expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'table', 'paragraph']);
    });

    it('has a two-column header and four rows', () => {
      const table = blocks[1];
      if (table.type !== 'table') throw new Error('not a table');
      expect(table.header).toHaveLength(2);
      expect(table.header[0]).toBe('1d10');
      expect(table.rows.map((r) => r[0])).toEqual(['1', '2–6', '7–8', '9–10']);
      for (const row of table.rows) expect(row).toHaveLength(2);
    });
  });

  describe.each(['en', 'fr'] as const)('Magic Circle (%s): a bulleted list', (locale) => {
    const blocks = parseDescription(srdSpell('magic-circle').translations?.[locale]?.description);

    it('groups the three bullets in one list, between paragraphs', () => {
      expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'paragraph', 'list', 'paragraph']);
      const list = blocks[2];
      if (list.type !== 'list') throw new Error('not a list');
      expect(list.items).toHaveLength(3);
      for (const item of list.items) expect(item.startsWith('•')).toBe(false);
    });
  });

  describe('Animate Objects: a creature stat block', () => {
    it('parses the English block', () => {
      const blocks = parseDescription(srdSpell('animate-objects').translations?.en?.description);
      expect(blocks.map((b) => b.type)).toEqual(['paragraph', 'paragraph', 'paragraph', 'statblock']);
      const block = blocks[3];
      if (block.type !== 'statblock') throw new Error('not a stat block');
      expect(block.name).toBe('Animated Object');
      expect(block.subtitle).toBe('Huge or Smaller Construct, Unaligned');
      const properties = block.lines.filter((l) => l.kind === 'property');
      expect(properties.map((p) => p.label)).toEqual([
        'AC',
        'HP',
        'Speed',
        'Immunities',
        'Senses',
        'Languages',
        'CR',
      ]);
      const abilities = block.lines.filter((l) => l.kind === 'abilities');
      expect(abilities).toHaveLength(2);
      expect(abilities[0].abilities).toEqual([
        { label: 'Str', score: 16, mod: '+3', save: '+3' },
        { label: 'Dex', score: 10, mod: '+0', save: '+0' },
        { label: 'Con', score: 10, mod: '+0', save: '+0' },
      ]);
      expect(abilities[1].abilities[0]).toEqual({ label: 'Int', score: 3, mod: '-4', save: '-4' });
      expect(block.lines.find((l) => l.kind === 'section')).toEqual({ kind: 'section', title: 'Actions' });
      const entry = block.lines.find((l) => l.kind === 'entry');
      expect(entry).toMatchObject({ kind: 'entry', name: 'Slam' });
    });

    it('parses the French block the same way', () => {
      const blocks = parseDescription(srdSpell('animate-objects').translations?.fr?.description);
      const block = blocks[blocks.length - 1];
      if (block.type !== 'statblock') throw new Error('not a stat block');
      expect(block.name).toBe('Objet animé');
      const abilities = block.lines.filter((l) => l.kind === 'abilities');
      expect(abilities.map((a) => a.abilities.length)).toEqual([3, 3]);
      expect(abilities[0].abilities[0]).toEqual({ label: 'For', score: 16, mod: '+3', save: '+3' });
      expect(block.lines.filter((l) => l.kind === 'property').map((p) => p.label)).toContain('FP');
      expect(block.lines.find((l) => l.kind === 'section')).toEqual({ kind: 'section', title: 'Actions' });
    });
  });

  it('finds the sections of every SRD stat block, in both languages', () => {
    for (const slug of ['animate-objects', 'find-steed', 'giant-insect', 'summon-dragon']) {
      for (const locale of ['en', 'fr'] as const) {
        const blocks = parseDescription(srdSpell(slug).translations?.[locale]?.description);
        const block = blocks.find((b) => b.type === 'statblock');
        if (block?.type !== 'statblock') throw new Error(`${slug}/${locale}: no stat block`);
        const sections = block.lines.filter((l) => l.kind === 'section');
        expect(sections.length).toBeGreaterThanOrEqual(1);
        expect(sections[0].title.toLowerCase()).toMatch(/^(traits|actions)$/);
        // Every entry sits after a section title, and every named entry has a name.
        const firstSection = block.lines.findIndex((l) => l.kind === 'section');
        expect(block.lines.slice(0, firstSection).every((l) => l.kind !== 'entry')).toBe(true);
        expect(block.lines.filter((l) => l.kind === 'abilities').length).toBe(2);
      }
    }
  });

  it('never loses a line of any SRD spell (both languages)', () => {
    for (const spell of (require('../../../data/srd-spells.json') as { spells: { slug: string; translations: Record<string, { description: string }> }[] }).spells) {
      for (const locale of ['en', 'fr']) {
        const text = spell.translations[locale].description;
        const expected = text.split('\n').filter((l) => l.trim() !== '').length;
        const blocks = parseDescription(text);
        let produced = 0;
        for (const b of blocks) {
          if (b.type === 'paragraph') produced += 1;
          else if (b.type === 'list') produced += b.items.length;
          else if (b.type === 'table') produced += 1 + b.rows.length;
          else produced += 2 + b.lines.length;
        }
        // Stat block: abilities lines hold three scores per source line, still one line each.
        expect({ slug: spell.slug, locale, produced }).toEqual({ slug: spell.slug, locale, produced: expected });
      }
    }
  });
});

describe('parsePlainText', () => {
  it('keeps the lists and nothing else: a line of the user is never a table or a stat block', () => {
    expect(parsePlainText('Intro\n• A\n• B\n\n| a | b\n> Note\n>\n|')).toEqual([
      { type: 'paragraph', text: 'Intro' },
      { type: 'list', items: ['A', 'B'] },
      { type: 'paragraph', text: '| a | b' },
      { type: 'paragraph', text: '> Note' },
      { type: 'paragraph', text: '>' },
      { type: 'paragraph', text: '|' },
    ]);
    expect(parsePlainText('')).toEqual([]);
    expect(parsePlainText(null)).toEqual([]);
  });
});
