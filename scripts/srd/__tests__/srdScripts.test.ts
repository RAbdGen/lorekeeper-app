import { SPELL_SCHOOLS } from '../../../src/db/spells';
import { assign, matchSpells, signature } from '../match';
import { EN, FR, parseChapter, type ParseNotes, type ParsedSpell } from '../parseChapter';
import { refineParagraphs } from '../paragraphs';
import { buildLines, parseXml, type PdfFont, type PdfItem } from '../pdfLayout';
import { foldKey, joinHyphenated, Vocabulary } from '../textUtils';

const notes = (): ParseNotes => ({ guessedHyphens: [], warnings: [] });

describe('subtitles', () => {
  it('reads English leveled spells and cantrips', () => {
    expect(EN.parseSubtitle('Level 2 Evocation (Wizard)')).toEqual({ level: 2, school: 'evocation', classes: ['wizard'] });
    expect(EN.parseSubtitle('Evocation Cantrip (Sorcerer, Wizard)')).toEqual({
      level: 0,
      school: 'evocation',
      classes: ['sorcerer', 'wizard'],
    });
    expect(EN.parseSubtitle('Level 2 Evocation (Pirate)')).toBeNull();
  });

  it('reads French spells; Invocation is the conjuration school', () => {
    expect(FR.parseSubtitle('Invocation du 1er niveau (Occultiste, Rôdeur)')).toEqual({
      level: 1,
      school: 'conjuration',
      classes: ['warlock', 'ranger'],
    });
    expect(FR.parseSubtitle('Enchantement mineur (Barde)')).toEqual({ level: 0, school: 'enchantment', classes: ['bard'] });
    expect(FR.parseSubtitle('Évocation mineure (Ensorceleur, Magicien)')?.classes).toEqual(['sorcerer', 'wizard']);
  });

  it('only produces schools the app knows', () => {
    for (const subtitle of [
      'Abjuration du 1er niveau (Clerc)',
      'Invocation du 2e niveau (Clerc)',
      'Divination du 2e niveau (Clerc)',
      'Enchantement du 2e niveau (Clerc)',
      'Évocation du 2e niveau (Clerc)',
      'Illusion du 2e niveau (Clerc)',
      'Nécromancie du 2e niveau (Clerc)',
      'Transmutation du 2e niveau (Clerc)',
    ]) {
      expect(SPELL_SCHOOLS).toContain(FR.parseSubtitle(subtitle)?.school);
    }
  });
});

describe('line-end hyphens', () => {
  const vocab = new Vocabulary();
  vocab.add('lorsqu’elle au-delà sous-bois the target');

  it('removes soft hyphens and keeps real ones', () => {
    expect(joinHyphenated('si ce JS lors-', 'qu’elle pénètre', vocab)).toEqual({ text: 'si ce JS lorsqu’elle pénètre', certain: true });
    expect(joinHyphenated('du 5e niveau au-', 'delà', vocab)).toEqual({ text: 'du 5e niveau au-delà', certain: true });
    expect(joinHyphenated('a 10-foot-', 'radius Sphere', vocab).text).toBe('a 10-foot-radius Sphere');
    expect(joinHyphenated('a long-', 'dead sage', vocab).text).toBe('a long-dead sage');
  });

  it('flags a guess when the vocabulary knows neither form', () => {
    expect(joinHyphenated('the prefer-', 'ence', vocab)).toEqual({ text: 'the preference', certain: false });
  });

  it('folds names for comparison', () => {
    expect(foldKey('Fléau d’insectes')).toBe('fleau dinsectes');
  });
});

describe('matching French and English spells', () => {
  function spell(lang: 'en' | 'fr', title: string, over: Partial<ParsedSpell> = {}): ParsedSpell {
    return {
      lang,
      page: 1,
      title,
      level: 1,
      school: 'evocation',
      classes: ['wizard'],
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: true, material: false },
      material: null,
      castingTime: 'Action',
      range: lang === 'en' ? '60 feet' : '18 m',
      duration: 'Instantaneous',
      description: lang === 'en' ? 'Deals 3d6 damage within 20 feet.' : 'Inflige 3d6 dégâts dans un rayon de 6 m.',
      higherLevels: null,
      ...over,
    };
  }

  it('solves a small assignment problem', () => {
    expect(assign([[0.1, 0.9], [0.8, 0.2]])).toEqual([0, 1]);
    expect(assign([[0.9, 0.1], [0.2, 0.8]])).toEqual([1, 0]);
  });

  it('puts the signature in the group key', () => {
    expect(signature(spell('en', 'A'))).toBe('1|evocation|wizard|VS||');
    expect(signature(spell('en', 'A', { ritual: true, concentration: true }))).toBe('1|evocation|wizard|VS|R|C');
  });

  it('matches by unique signature, then by numbers, and requires a manual entry for a tie', () => {
    const enA = spell('en', 'Bolt', { description: 'Deals 3d6 damage within 20 feet.' });
    const enB = spell('en', 'Wave', { description: 'Deals 8d8 damage within 30 feet.', range: '90 feet' });
    const frA = spell('fr', 'Éclair', { description: 'Inflige 3d6 dégâts dans un rayon de 6 m.' });
    const frB = spell('fr', 'Vague', { description: 'Inflige 8d8 dégâts dans un rayon de 9 m.', range: '27 m' });
    const entries = [
      { slug: 'bolt', name: 'Bolt', parsed: enA },
      { slug: 'wave', name: 'Wave', parsed: enB },
    ];
    const result = matchSpells([frB, frA], entries, {});
    expect(result.errors).toEqual([]);
    expect(Object.fromEntries(result.rows.map((r) => [r.fr.title, r.en.slug]))).toEqual({ Éclair: 'bolt', Vague: 'wave' });
    expect(result.unresolved).toEqual([]);

    const twin = spell('fr', 'Jumeau', { description: frA.description });
    const tie = matchSpells([frA, twin], [entries[0], { slug: 'twin', name: 'Twin', parsed: spell('en', 'Twin', { description: enA.description }) }], {});
    expect(tie.unresolved.length).toBeGreaterThan(0);
    const settled = matchSpells([frA, twin], [entries[0], { slug: 'twin', name: 'Twin', parsed: spell('en', 'Twin', { description: enA.description }) }], { Jumeau: 'twin', Éclair: 'bolt' });
    expect(settled.unresolved).toEqual([]);
    expect(settled.rows.map((r) => r.how)).toEqual(['manual', 'manual']);
  });

  it('fails when the groups of the two languages differ', () => {
    const result = matchSpells([spell('fr', 'A', { ritual: true })], [{ slug: 'a', name: 'A', parsed: spell('en', 'A') }], {});
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('English paragraph breaks from 5e-database', () => {
  it('adds a break where a database paragraph starts inside a line, in order, and ignores broken sentences', () => {
    const ours = 'First idea ends here. Second idea starts here and goes on. Third idea closes the spell.';
    const json = 'First idea ends here.\n  Second idea starts here and goes on.\n  Third idea closes the spell.';
    const refined = refineParagraphs(ours, json);
    expect(refined.text).toBe('First idea ends here.\nSecond idea starts here and goes on.\nThird idea closes the spell.');
    expect(refined.added).toBe(2);

    const broken = refineParagraphs('You can do it as a Magic action on your turns.', 'You can do it\n  as a Magic action on your turns.');
    expect(broken.text).toBe('You can do it as a Magic action on your turns.');
  });

  it('never splits table rows, bullets or stat block lines', () => {
    const ours = '• Second idea starts here and goes on.\n| a | Second idea starts here and goes on.';
    expect(refineParagraphs(ours, 'Intro text here.\n  Second idea starts here and goes on.').text).toBe(ours);
  });
});

describe('PDF layout', () => {
  const xml = `<fontspec id="0" size="15" family="ABC+Cambria" color="#231f20"/>
<fontspec id="1" size="8" family="ABC+Cambria" color="#231f20"/>
<page number="3" position="absolute" top="0" left="0" height="1174" width="891">
<text top="1118" left="95" width="290" height="19" font="0">Footer</text>
<text top="100" left="470" width="100" height="19" font="0">second column</text>
<text top="100" left="95" width="60" height="19" font="0">du 5</text>
<text top="101" left="155" width="4" height="11" font="1">e</text>
<text top="100" left="159" width="30" height="19" font="0"> niveau</text>
<text top="140" left="95" width="150" height="19" font="0"><i><b>Emplacement.</b></i> Les dégâts &amp; plus</text>
</page>`;

  it('keeps columns apart, drops footers, glues superscripts, reads run-in headings and entities', () => {
    const items = parseXml(xml);
    expect(items).toHaveLength(6);
    const lines = buildLines(items);
    expect(lines.map((l) => [l.column, l.text])).toEqual([
      [1, 'du 5e niveau'],
      [1, 'Emplacement. Les dégâts & plus'],
      [2, 'second column'],
    ]);
    expect(lines[1].items[0].boldLead).toBe('Emplacement.');
    expect(lines[0].items[0].boldLead).toBeNull();
  });
});

describe('chapter parser', () => {
  const font = (size: number, family: string, color = '#231f20'): PdfFont => ({ size, family, color });
  let top = 60;
  function line(text: string, f: PdfFont, opts: { bold?: boolean; italic?: boolean; left?: number; lead?: string } = {}) {
    top += 20;
    const left = opts.left ?? 95;
    const item: PdfItem = {
      page: 1,
      top,
      left,
      width: 300,
      height: 19,
      font: f,
      bold: opts.bold ?? false,
      boldLead: opts.lead ?? (opts.bold ? text : null),
      italic: opts.italic ?? false,
      text,
    };
    return {
      page: 1,
      column: 1 as const,
      top,
      left,
      right: left + 300,
      items: [item],
      text,
      font: f,
      bold: item.bold,
      italic: item.italic,
    };
  }

  it('parses a French ritual concentration spell with a table and a higher-level paragraph', () => {
    const body = font(14, 'Cambria');
    const label = font(14, 'GillSans-SemiBold');
    const lines = [
      { ...line('Description des sorts', font(27, 'GillSans-SemiBold', '#88191f')), page: 1 },
      line('Spell Fictif', font(18, 'GillSans-SemiBold', '#88191f'), { bold: true }),
      line('Divination du 3e niveau (Magicien, Rôdeur)', font(15, 'Cambria'), { italic: true }),
      line('Temps d’incantation : 1 minute ou rituel', label, { bold: true, lead: 'Temps d’incantation :' }),
      line('Portée : 9 m', label, { bold: true, lead: 'Portée :' }),
      line('Composantes : V, S, M (une plume (rare))', label, { bold: true, lead: 'Composantes :' }),
      line('Durée : Concentration, jusqu’à 1 heure', label, { bold: true, lead: 'Durée :' }),
      line('Le sort lance 3d6 dégâts sur 6 m, lors-', body),
      line('qu’il le faut.', body),
      line('Emplacement de niveau supérieur. Plus 1d6.', body, { bold: true, lead: 'Emplacement de niveau supérieur.' }),
      line('Conclusion', font(27, 'GillSans-SemiBold', '#88191f')),
    ];
    const vocab = new Vocabulary();
    vocab.add('lorsqu’il');
    const [spell] = parseChapter(lines, FR, vocab, notes());
    expect(spell).toMatchObject({
      title: 'Spell Fictif',
      level: 3,
      school: 'divination',
      classes: ['wizard', 'ranger'],
      ritual: true,
      concentration: true,
      components: { verbal: true, somatic: true, material: true },
      material: 'une plume (rare)',
      castingTime: '1 minute',
      range: '9 m',
      duration: 'Jusqu’à 1 heure',
      description: 'Le sort lance 3d6 dégâts sur 6 m, lorsqu’il le faut.',
      higherLevels: 'Plus 1d6.',
    });
  });
});
