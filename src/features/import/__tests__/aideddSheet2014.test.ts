import { buildSheetPages, scalePages, sheetAsSyntheticPages } from '../../../test-utils/aideddSheetFixture';
import { buildSyntheticPdf } from '../../../test-utils/syntheticPdf';
import { deduceSkill, looksLikeAideddSheet, parseAideddSheet2014 } from '../aideddSheet2014';
import { measureSheetScale } from '../pageScale';
import { extractPdfText } from '../pdfText';
import { effectiveSpellSlots } from '../../../rules/spellcasting';
import { ImportError } from '../types';

const codes = (draft: ReturnType<typeof parseAideddSheet2014>) => draft.warnings.map((w) => w.code);

describe('parseAideddSheet2014 (synthetic sheet)', () => {
  const draft = parseAideddSheet2014(buildSheetPages());
  const c = draft.character;

  it('reads the identity, from the value above each label', () => {
    expect(c.name).toBe('Aldric Voss');
    expect(c.species).toBe('Humain');
    expect(c.background).toBe('Érudit');
    expect(c.alignment).toBe('lawful-good');
    expect(c.xp).toBe(250);
    expect(c.edition).toBe('2014');
    expect(c.classes).toHaveLength(1);
    expect(c.classes?.[0]).toMatchObject({ classId: 'wizard', subclass: 'évocation', level: 5 });
  });

  it('reads the six ability scores from their blocks, not from the reading order', () => {
    expect(c.abilities).toEqual({ strength: 8, dexterity: 14, constitution: 14, intelligence: 18, wisdom: 12, charisma: 10 });
  });

  it('reads combat values and keeps the printed totals as manual totals', () => {
    expect(c.hpMax).toBe(28);
    expect(c.armorClassOverride).toBe(12);
    expect(c.speedFt).toBe(30); // 9 m
    expect(c.initiativeBonus).toBe(0); // +2 printed = Dex +2
    expect(c.passivePerceptionOverride).toBe(13); // rules: 10 + 1
    expect(c.inspiration).toBe(false);
  });

  it('reads saving throw proficiency from the ticked boxes', () => {
    expect(c.savingThrows?.intelligence).toEqual({ proficient: true, override: null });
    expect(c.savingThrows?.wisdom).toEqual({ proficient: true, override: null });
    expect(c.savingThrows?.strength).toEqual({ proficient: false, override: null });
  });

  it('deduces skill ranks from the totals and keeps the odd ones as manual totals', () => {
    expect(c.skills?.arcana).toEqual({ rank: 1, override: null });
    expect(c.skills?.investigation).toEqual({ rank: 2, override: null }); // +10 = Int 4 + 2 x 3
    expect(c.skills?.acrobatics).toEqual({ rank: 0, override: null });
    expect(c.skills?.nature).toEqual({ rank: 0, override: 6 }); // fits no rank
    expect(draft.warnings).toContainEqual({ code: 'skillExpertise', params: { skill: 'investigation' } });
    expect(draft.warnings).toContainEqual({ code: 'skillOverride', params: { skill: 'nature', total: 6, computed: 4 } });
  });

  it('reads attacks with their notes, coins, equipment and proficiencies', () => {
    expect(c.attacks).toEqual([
      { name: 'Bâton', attackBonus: 2, damage: '1d6', damageType: 'contondant', notes: 'Corps à corps : +2 (1d6 contondant ; polyvalente)' },
      {
        name: 'Dague',
        attackBonus: 4,
        damage: '1d4+2',
        damageType: 'perforant',
        notes: 'Corps à corps : +4 (1d4+2 perforant ; finesse, légère, lancer (portée 6 m/18 m))',
      },
    ]);
    expect(c.coins).toEqual({ cp: 12, sp: 0, ep: 0, gp: 45, pp: 1 });
    expect(c.equipment).toBe('Bâton, dague, grimoire, sacoche de composantes, rations (5)');
    expect(c.proficiencies).toEqual({
      weapon: ['dagues', 'bâtons', 'arbalètes légères', 'fléchettes'],
      armor: ['aucune'],
      tool: [],
      language: ['commun', 'elfique'],
    });
  });

  it('joins wrapped feature lines and keeps one feature per paragraph', () => {
    expect(c.features?.map((f) => f.name)).toEqual([
      'Incantation (Int)',
      'Restauration arcanique (récupère des emplacements de sort sur un repos court)',
      'Sculpture de sorts',
    ]);
  });

  it('reads the four personality boxes, the appearance and the story from pages 1 and 2', () => {
    expect(c.personality).toBe(
      [
        'Traits de personnalité : Je lis tout, même les étiquettes.',
        'Idéaux : Le savoir avant tout.',
        'Liens : Je dois à ma maîtresse une dette.',
        'Défauts : Je ne sais pas me taire.',
      ].join('\n'),
    );
    expect(c.appearance).toBe('Âge : 38\nTaille : 1,75 m (M)\nCheveux gris.');
    expect(c.backstory).toBe('Né dans une bibliothèque.\nIl a tout lu deux fois.');
    expect(c.notes).toBe('Alliés et organisations : La guilde des copistes.');
  });

  it('reads the spell save DC, the slots and the spells of page 3 by column', () => {
    // The rules give 8 + 3 + 4 = 15, the sheet says 16.
    expect(c.classes?.[0]).toMatchObject({ spellSaveDcOverride: 16 });
    expect(c.classes?.[0].spellAttackOverride).toBeUndefined(); // +7 = 3 + 4
    expect(c.slotOverrides?.slots).toEqual([null, null, 3, null, null, null, null, null, null]);
    expect(draft.warnings).toContainEqual({ code: 'slotOverride', params: { level: 3, sheet: 3, computed: 2 } });
    expect(draft.spells.map((s) => [s.level, s.name, s.status])).toEqual([
      [0, 'prestidigitation', 'known'],
      [0, 'rayon de givre', 'known'],
      [1, 'projectile magique', 'prepared'],
      [1, 'bouclier', 'prepared'],
      [2, 'pas brumeux', 'prepared'],
      [3, 'boule de feu', 'always_prepared'], // listed twice: domain-like duplicate
      [3, 'sort inconnu du srd', 'prepared'],
    ]);
    expect(draft.spells.every((s) => s.sourceClass === 'wizard')).toBe(true);
    expect(codes(draft)).toContain('spellDuplicate');
  });

  it('produces no missing-field warning on a complete sheet', () => {
    expect(codes(draft)).not.toContain('fieldMissing');
  });

  it('gives the same draft when the sheet goes through a real PDF', () => {
    const pages = extractPdfText(buildSyntheticPdf(sheetAsSyntheticPages(buildSheetPages())));
    const viaPdf = parseAideddSheet2014(pages);
    expect(viaPdf.character).toEqual(draft.character);
    expect(viaPdf.spells).toEqual(draft.spells);
  });
});

describe('parseAideddSheet2014 (robustness)', () => {
  it('refuses a PDF that is not an AideDD sheet', () => {
    const pages = extractPdfText(buildSyntheticPdf([{ texts: [{ str: 'Facture', x: 50, y: 50, size: 12 }] }]));
    expect(looksLikeAideddSheet(pages)).toBe(false);
    expect(() => parseAideddSheet2014(pages)).toThrow(ImportError);
    try {
      parseAideddSheet2014(pages);
    } catch (e) {
      expect((e as ImportError).code).toBe('notASheet');
    }
  });

  it('does not fail when fields are missing: it warns and keeps going', () => {
    const draft = parseAideddSheet2014(buildSheetPages({ drop: ['Maximum de points de vie', '28', 'CA', '12', 'Dague'] }));
    const missing = draft.warnings.filter((w) => w.code === 'fieldMissing').map((w) => w.params?.field);
    expect(missing).toEqual(expect.arrayContaining(['hpMax', 'armorClass']));
    // Hit Points fall back to the fixed-value suggestion for Wizard 5 with Con +2: 6+2 + 4 x (4+2).
    expect(draft.character.hpMax).toBe(32);
    expect(draft.character.armorClassOverride).toBeNull();
  });

  it('survives a sheet reduced to page 1', () => {
    const draft = parseAideddSheet2014(buildSheetPages().slice(0, 1));
    expect(draft.spells).toEqual([]);
    expect(draft.character.name).toBe('Aldric Voss');
    expect(draft.character.backstory).toBe('');
  });

  it('warns about an unknown class and an unknown alignment instead of failing', () => {
    const draft = parseAideddSheet2014(
      buildSheetPages({ drop: ['Magicien (évocation) 5', 'Loyal bon'], page1: [['Chronomancien 5', 273, 77, 6.6], ['Chaos pur', 398, 98, 6.6]] }),
    );
    expect(codes(draft)).toEqual(expect.arrayContaining(['classUnknown', 'alignmentUnknown']));
    expect(draft.character.classes).toEqual([]);
    expect(draft.character.alignment).toBeNull();
  });

  it('reads several classes', () => {
    const draft = parseAideddSheet2014(
      buildSheetPages({ drop: ['Magicien (évocation) 5'], page1: [['Guerrier (champion) 3 / Magicien 2', 273, 77, 6.6]] }),
    );
    expect(draft.character.classes).toHaveLength(2);
    expect(draft.character.classes?.[0]).toMatchObject({ classId: 'fighter', subclass: 'champion', level: 3 });
    expect(draft.character.classes?.[1]).toMatchObject({ classId: 'wizard', subclass: null, level: 2 });
  });
});

describe('print scale', () => {
  const reference = parseAideddSheet2014(buildSheetPages());

  it.each([0.9, 1.1, 0.75, 1.3])('gives the same draft when the sheet is printed at %s', (scale) => {
    const draft = parseAideddSheet2014(scalePages(buildSheetPages(), scale));
    expect(draft.character).toEqual(reference.character);
    expect(draft.spells).toEqual(reference.spells);
    expect(draft.warnings).toEqual(reference.warnings);
  });

  it('gives the same draft when a scaled sheet goes through a real PDF', () => {
    const scaled = scalePages(buildSheetPages(), 0.9);
    const draft = parseAideddSheet2014(extractPdfText(buildSyntheticPdf(sheetAsSyntheticPages(scaled))));
    expect(draft.character).toEqual(reference.character);
    expect(draft.spells).toEqual(reference.spells);
  });

  it('measures the scale from the labels', () => {
    expect(measureSheetScale(buildSheetPages())).toBeCloseTo(1, 5);
    expect(measureSheetScale(scalePages(buildSheetPages(), 0.9))).toBeCloseTo(0.9, 5);
    expect(measureSheetScale([])).toBeNull();
  });

  it.each([0.5, 1.7])('refuses a sheet printed at %s with a clear error', (scale) => {
    const act = () => parseAideddSheet2014(scalePages(buildSheetPages(), scale));
    expect(act).toThrow(ImportError);
    expect(act).toThrow(expect.objectContaining({ code: 'badScale' }));
  });
});

describe('empty fields', () => {
  it('does not take the label of the row above for the value of an empty field', () => {
    const draft = parseAideddSheet2014(buildSheetPages({ drop: ['Humain (h)'] }));
    expect(draft.character.species).toBe('');
    expect(draft.warnings).toContainEqual({ code: 'fieldMissing', params: { field: 'species' } });
    // The neighbours are untouched.
    expect(draft.character.background).toBe('Érudit');
    expect(draft.character.classes?.[0]).toMatchObject({ classId: 'wizard', level: 5 });
  });

  it('does the same for every field printed under another label', () => {
    const draft = parseAideddSheet2014(buildSheetPages({ drop: ['Loyal bon', 'Érudit'] }));
    expect(draft.character.alignment).toBeNull();
    expect(draft.character.background).toBe('');
    const missing = draft.warnings.filter((w) => w.code === 'fieldMissing').map((w) => w.params?.field);
    expect(missing).toEqual(expect.arrayContaining(['alignment', 'background']));
  });
});

describe('classes line', () => {
  const classesOf = (line: string) =>
    parseAideddSheet2014(buildSheetPages({ drop: ['Magicien (évocation) 5'], page1: [[line, 273, 77, 6.6]] }));

  it('warns, with the printed text, about a line it cannot read instead of silently giving no class', () => {
    for (const line of ['Cls (évocation) 5 niveaux', 'Cls 5 (évocation)', 'Quelque chose', 'Magicien niveau cinq']) {
      const draft = classesOf(line);
      expect(draft.character.classes).toEqual([]);
      const unknown = draft.warnings.filter((w) => w.code === 'classUnknown');
      expect(unknown).toHaveLength(1);
      expect(unknown[0].params?.name).toBe(line);
    }
  });

  it('reads the level before or after the subclass, and a trailing "niveaux"', () => {
    expect(classesOf('Magicien 5 (évocation)').character.classes?.[0]).toMatchObject({ classId: 'wizard', subclass: 'évocation', level: 5 });
    expect(classesOf('Magicien (évocation) 5 niveaux').character.classes?.[0]).toMatchObject({ classId: 'wizard', subclass: 'évocation', level: 5 });
  });

  it('ignores a class at level 0 with a warning, without failing on the slots', () => {
    const draft = classesOf('Guerrier 0 / Magicien 5');
    expect(draft.character.classes).toEqual([expect.objectContaining({ classId: 'wizard', level: 5 })]);
    expect(draft.warnings).toContainEqual({ code: 'classLevelInvalid', params: { name: 'Guerrier', level: 0 } });
    const alone = classesOf('Magicien 0');
    expect(alone.character.classes).toEqual([]);
    expect(codes(alone)).toContain('classLevelInvalid');
  });

  it('lowers a level above 20 and says so', () => {
    const draft = classesOf('Magicien 25');
    expect(draft.character.classes?.[0].level).toBe(20);
    expect(draft.warnings).toContainEqual({ code: 'classLevelClamped', params: { name: 'Magicien', level: 25, max: 20 } });
  });

  it('keeps a comma inside a subclass in parentheses', () => {
    const draft = classesOf('Clerc (domaine de la vie, de la guerre) 3 + Magicien 2');
    expect(draft.character.classes).toHaveLength(2);
    expect(draft.character.classes?.[0]).toMatchObject({ classId: 'cleric', subclass: 'domaine de la vie, de la guerre', level: 3 });
  });
});

describe('experience and coins', () => {
  it('reads thousands separators', () => {
    const draft = parseAideddSheet2014(
      buildSheetPages({ drop: ['250', '45'], page1: [['6 500', 476, 98, 6.6], ['1,250', 262, 683, 7.2]] }),
    );
    expect(draft.character.xp).toBe(6500);
    expect(draft.character.coins?.gp).toBe(1250);
    expect(codes(draft)).not.toContain('xpUnreadable');
    expect(codes(draft)).not.toContain('coinUnreadable');
  });

  it('warns about a value that is there but not a number, instead of silently using 0', () => {
    const draft = parseAideddSheet2014(buildSheetPages({ drop: ['250', '45'], page1: [['beaucoup', 476, 98, 6.6], ['plein', 262, 683, 7.2]] }));
    expect(draft.character.xp).toBe(0);
    expect(draft.warnings).toContainEqual({ code: 'xpUnreadable', params: { value: 'beaucoup' } });
    expect(draft.warnings).toContainEqual({ code: 'coinUnreadable', params: { coin: 'PO', value: 'plein' } });
  });
});

describe('deduceSkill', () => {
  it.each([
    [0, false, 3, { rank: 0, override: false }],
    [3, true, 3, { rank: 1, override: false }],
    [6, true, 3, { rank: 2, override: false }],
    [1, false, 3, { rank: 0, override: true }], // Jack of All Trades
    [2, true, 3, { rank: 1, override: true }],
    [0, true, 3, { rank: 1, override: true }],
  ])('diff %i, ticked %s, PB %i', (diff, ticked, pb, expected) => {
    expect(deduceSkill(diff, ticked, pb)).toEqual(expected);
  });
});

describe('parseAideddSheet2014: slot overrides use the 2014 tables', () => {
  const paladin = (level: number) =>
    parseAideddSheet2014(
      buildSheetPages({ page1: [[`Paladin (dévotion) ${level}`, 273, 77, 6.6]], drop: ['Magicien (évocation) 5'] }),
    );

  it.each([1, 2, 5])('a level %i Paladin shows the printed slots, overridden only where they differ', (level) => {
    const { character, warnings } = paladin(level);
    const classes = (character.classes ?? []).map((c) => ({ classId: c.classId, level: c.level }));
    const overrides = { slots: character.slotOverrides?.slots ?? [], pact: null };
    expect([...effectiveSpellSlots(classes, '2014', overrides).slots].slice(0, 3)).toEqual([4, 3, 3]);
    // The sheet prints 4 level 1 slots: the 2014 table gives 0 (level 1), 2 (level 2) and 4 (level 5).
    const level1Warnings = warnings.filter((w) => w.code === 'slotOverride' && w.params?.level === 1);
    expect(level1Warnings).toHaveLength(level === 5 ? 0 : 1);
  });
});
